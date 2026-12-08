import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiStaff } from "@/lib/api";
import { canManageBank } from "@/lib/access";
import { writeAudit } from "@/lib/audit";
import { parseImportFile } from "@/lib/import-parse";
import { questionFingerprint } from "@/lib/fingerprint";
import { answersEqual, serializeAnswer, validateQuestionInput } from "@/lib/question";
import type { ImportDraft } from "@/lib/types";
import { normalizeOptions } from "@/lib/question";

const MAX_SIZE = 30 * 1024 * 1024;

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiStaff();
  if (auth.response) return auth.response;
  const { id } = await params;
  const bank = await prisma.questionBank.findUnique({ where: { id } });
  if (!bank) return fail("题库不存在", 404);
  if (!(await canManageBank(auth.user, id))) return fail("没有该题库的管理权限", 403);

  let form: FormData;
  try {
    form = await request.formData();
  } catch (error) {
    console.error("[bank-import] formData failed", error);
    return fail("文件上传失败，请重试或拆分文件后再导入");
  }
  const file = form.get("file");
  if (!(file instanceof File)) return fail("请上传题库文件");
  if (file.size > MAX_SIZE) return fail("文件不能超过 30MB");

  let drafts: ImportDraft[] = [];
  try {
    drafts = await parseImportFile(Buffer.from(await file.arrayBuffer()), file.name);
  } catch (error) {
    return fail(error instanceof Error ? error.message : "文件解析失败");
  }
  if (drafts.length === 0) return fail("未解析到题目，请检查文件格式");

  let existing: { id: string; type: string; answer: string; fingerprint: string }[];
  try {
    existing = await prisma.question.findMany({
      where: { bankId: id },
      select: { id: true, type: true, answer: true, fingerprint: true },
    });
  } catch (error) {
    console.error("[bank-import] existing query failed", error);
    return fail("读取题库失败，请稍后重试", 500);
  }
  const existingMap = new Map(existing.map((item) => [item.fingerprint, item]));
  const seen = new Set<string>();

  const preview = drafts.map((draft) => {
    if (draft.error) {
      return { draft, fingerprint: "", status: "invalid" as const };
    }
    const fingerprint = questionFingerprint(draft.type, draft.content, normalizeOptions(draft.options));
    const newAnswer = serializeAnswer(draft.type, draft.answer);
    const match = existingMap.get(fingerprint);
    if (match) {
      const duplicate = answersEqual(draft.type, newAnswer, match.answer);
      return {
        draft,
        fingerprint,
        status: duplicate ? ("duplicate" as const) : ("conflict" as const),
        existingId: match.id,
        existingAnswer: match.answer,
      };
    }
    if (seen.has(fingerprint)) {
      return { draft, fingerprint, status: "duplicate" as const, batchDuplicate: true };
    }
    seen.add(fingerprint);
    return { draft, fingerprint, status: "new" as const };
  });

  const summary = {
    total: drafts.length,
    new: preview.filter((item) => item.status === "new").length,
    duplicate: preview.filter((item) => item.status === "duplicate").length,
    conflict: preview.filter((item) => item.status === "conflict").length,
    invalid: preview.filter((item) => item.status === "invalid").length,
  };

  return ok({ preview, summary });
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiStaff();
  if (auth.response) return auth.response;
  const { id } = await params;
  const bank = await prisma.questionBank.findUnique({ where: { id } });
  if (!bank) return fail("题库不存在", 404);
  if (!(await canManageBank(auth.user, id))) return fail("没有该题库的管理权限", 403);

  const body = await readJson<{
    drafts?: ImportDraft[];
    conflictStrategy?: "new" | "old" | "manual";
    decisions?: Record<string, "new" | "old">;
  }>(request);

  const inputDrafts = Array.isArray(body.drafts) ? body.drafts : [];
  if (inputDrafts.length > 5000) {
    return fail(`单次最多导入 5000 道题，本次 ${inputDrafts.length} 道，请拆分文件后分批导入`);
  }
  const drafts = inputDrafts;
  if (drafts.length === 0) return fail("没有可导入的题目");
  const strategy = body.conflictStrategy || "old";
  const decisions = body.decisions || {};

  let existing: { id: string; type: string; answer: string; fingerprint: string }[];
  try {
    existing = await prisma.question.findMany({
      where: { bankId: id },
      select: { id: true, type: true, answer: true, fingerprint: true },
    });
  } catch (error) {
    console.error("[bank-import] existing query failed", error);
    return fail("读取题库失败，请稍后重试", 500);
  }
  const existingMap = new Map(existing.map((item) => [item.fingerprint, item]));

  let created = 0;
  let updated = 0;
  let merged = 0;
  let keptOld = 0;
  let invalid = 0;
  const seen = new Set<string>();
  const errors: string[] = [];

  for (let index = 0; index < drafts.length; index++) {
    const draft = drafts[index];
    const validated = validateQuestionInput(draft.type, draft.content, draft.options, draft.answer);
    if (validated.error || !validated.type || !validated.options || !validated.answer) {
      invalid++;
      continue;
    }
    const fingerprint = questionFingerprint(validated.type, validated.content!, validated.options);
    const match = existingMap.get(fingerprint);

    if (match) {
      if (answersEqual(validated.type, validated.answer, match.answer)) {
        merged++;
        continue;
      }
      const dedupeKey = draft.row !== undefined ? String(draft.row) : String(index);
      const decision = decisions[dedupeKey] || decisions[String(index)] || strategy;
      if (decision === "new") {
        try {
          await prisma.question.update({
            where: { id: match.id },
            data: {
              type: validated.type,
              content: validated.content!,
              options: JSON.stringify(validated.options),
              answer: validated.answer,
              analysis: (draft.analysis || "").trim(),
              difficulty: Math.min(3, Math.max(1, Number(draft.difficulty) || 1)),
              tags: JSON.stringify(Array.isArray(draft.tags) ? draft.tags : []),
              fingerprint,
            },
          });
          existingMap.set(fingerprint, { ...match, type: validated.type, answer: validated.answer });
          updated++;
        } catch (error) {
          errors.push(`第 ${draft.row ?? index + 1} 行更新失败：${error instanceof Error ? error.message : "未知错误"}`);
        }
      } else {
        keptOld++;
      }
      continue;
    }

    if (seen.has(fingerprint)) {
      merged++;
      continue;
    }
    seen.add(fingerprint);

    try {
      await prisma.question.create({
        data: {
          bankId: id,
          type: validated.type,
          content: validated.content!,
          options: JSON.stringify(validated.options),
          answer: validated.answer,
          analysis: (draft.analysis || "").trim(),
          difficulty: Math.min(3, Math.max(1, Number(draft.difficulty) || 1)),
          tags: JSON.stringify(Array.isArray(draft.tags) ? draft.tags : []),
          fingerprint,
        },
      });
      created++;
    } catch (error) {
      errors.push(`第 ${draft.row ?? index + 1} 行导入失败：${error instanceof Error ? error.message : "未知错误"}`);
    }
  }

  try {
    await writeAudit({
      user: auth.user,
      action: "bank.import",
      targetType: "bank",
      targetId: id,
      detail: `导入题目：新增 ${created}，覆盖 ${updated}，合并 ${merged}，无效 ${invalid}`,
      request,
    });
  } catch (error) {
    // 审计写入失败不影响已完成的导入结果
    console.error("[bank-import] audit failed", error);
  }

  return ok({ created, updated, merged, keptOld, invalid, errors });
}
