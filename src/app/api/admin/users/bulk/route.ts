import { randomBytes } from "crypto";
import { prisma } from "@/lib/db";
import { fail, ok, requireApiAdmin } from "@/lib/api";
import { hashPassword } from "@/lib/auth";
import { writeAudit } from "@/lib/audit";
import { extractTextFromFile } from "@/lib/file-text";

export const maxDuration = 300;

const ROLES = new Set(["admin", "bank_admin", "user"]);
const USERNAME_RE = /^[a-zA-Z0-9_.-]{3,32}$/;
const MAX_ROWS = 500;

interface ImportRow {
  username: string;
  displayName: string;
  password: string;
  role: string;
  email: string;
}

const ROLE_ALIASES: Record<string, string> = {
  admin: "admin",
  "超级管理员": "admin",
  bank_admin: "bank_admin",
  "题库管理员": "bank_admin",
  user: "user",
  "普通用户": "user",
  "用户": "user",
};

const HEADER_ALIASES: Record<string, keyof ImportRow> = {
  username: "username",
  user: "username",
  "用户名": "username",
  "账号": "username",
  "登录账号": "username",
  displayname: "displayName",
  name: "displayName",
  "姓名": "displayName",
  "昵称": "displayName",
  password: "password",
  pass: "password",
  pwd: "password",
  "密码": "password",
  role: "role",
  "角色": "role",
  email: "email",
  "邮箱": "email",
};

/** 解析一行，支持 Tab 或逗号分隔以及双引号包裹。 */
function splitLine(line: string): string[] {
  if (line.includes("\t")) return line.split("\t").map((cell) => cell.trim());
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (let index = 0; index < line.length; index++) {
    const char = line[index];
    if (char === '"') {
      if (quoted && line[index + 1] === '"') {
        current += '"';
        index++;
      } else {
        quoted = !quoted;
      }
    } else if (char === "," && !quoted) {
      cells.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  cells.push(current.trim());
  return cells;
}

function normalizeRole(value: string) {
  return ROLE_ALIASES[value.trim().toLowerCase()] || ROLE_ALIASES[value.trim()];
}

function parseRows(content: string, defaultRole: string) {
  const rows: ImportRow[] = [];
  const errors: string[] = [];
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  let mapping: Partial<Record<keyof ImportRow, number>> | null = null;

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index].trim();
    if (!line || line.startsWith("#")) continue;
    const cells = splitLine(line);

    if (!mapping) {
      const detected: Partial<Record<keyof ImportRow, number>> = {};
      cells.forEach((cell, cellIndex) => {
        const key = HEADER_ALIASES[cell.trim().toLowerCase()] || HEADER_ALIASES[cell.trim()];
        if (key && detected[key] === undefined) detected[key] = cellIndex;
      });
      if (detected.username !== undefined && Object.keys(detected).length >= 2) {
        mapping = detected;
        continue;
      }
      mapping = { username: 0, displayName: 1, password: 2, role: 3, email: 4 };
    }

    const pick = (key: keyof ImportRow) => {
      const cellIndex = mapping?.[key];
      return cellIndex === undefined ? "" : (cells[cellIndex] || "").trim();
    };

    const username = pick("username");
    if (!username) {
      errors.push(`第 ${index + 1} 行：缺少用户名`);
      continue;
    }
    if (!USERNAME_RE.test(username)) {
      errors.push(`第 ${index + 1} 行「${username}」：用户名需为 3-32 位字母、数字、下划线、点或短横线`);
      continue;
    }
    const rawRole = pick("role");
    const role = rawRole ? normalizeRole(rawRole) : defaultRole;
    if (!role || !ROLES.has(role)) {
      errors.push(`第 ${index + 1} 行「${username}」：角色「${rawRole}」无法识别`);
      continue;
    }
    rows.push({
      username,
      displayName: pick("displayName") || username,
      password: pick("password"),
      role,
      email: pick("email"),
    });
  }

  return { rows, errors };
}

export async function POST(request: Request) {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;

  const form = await request.formData();
  const file = form.get("file");
  const defaultPassword = String(form.get("defaultPassword") || "");
  const defaultRoleRaw = String(form.get("defaultRole") || "user");
  const defaultRole = ROLES.has(defaultRoleRaw) ? defaultRoleRaw : "user";
  const groupId = String(form.get("groupId") || "").trim() || null;

  if (defaultPassword && defaultPassword.length < 6) {
    return fail("默认密码至少 6 位");
  }

  if (groupId) {
    const group = await prisma.group.findUnique({ where: { id: groupId }, select: { id: true } });
    if (!group) return fail("所选分组不存在");
  }

  let content = String(form.get("text") || "");
  if (file && typeof file !== "string" && "arrayBuffer" in file) {
    if (file.size > 5 * 1024 * 1024) return fail("文件不能超过 5MB");
    try {
      const extracted = await extractTextFromFile(
        Buffer.from(await file.arrayBuffer()),
        file.name,
        file.type
      );
      content = extracted.text;
    } catch (error) {
      return fail(error instanceof Error ? error.message : "文件解析失败");
    }
  }

  if (!content.trim()) return fail("请上传表格文件或粘贴用户数据");

  const { rows, errors } = parseRows(content, defaultRole);
  if (rows.length === 0) {
    return fail(errors[0] || "没有解析到有效用户");
  }
  if (rows.length > MAX_ROWS) {
    return fail(`单次最多导入 ${MAX_ROWS} 个用户，请分批处理`);
  }

  const existing = await prisma.user.findMany({
    where: { username: { in: rows.map((row) => row.username) } },
    select: { username: true },
  });
  const existingNames = new Set(existing.map((user) => user.username));
  const seen = new Set<string>();
  const pending: ImportRow[] = [];
  let skipped = 0;

  for (const row of rows) {
    if (existingNames.has(row.username)) {
      skipped++;
      continue;
    }
    if (seen.has(row.username)) {
      errors.push(`用户名「${row.username}」在导入内容中重复`);
      skipped++;
      continue;
    }
    seen.add(row.username);
    pending.push(row);
  }

  const sharedPassword = defaultPassword || `Qf${randomBytes(4).toString("hex")}`;
  const sharedHash = await hashPassword(sharedPassword);
  const credentials: Array<{ username: string; password: string }> = [];
  let created = 0;

  for (const row of pending) {
    const password = row.password || sharedPassword;
    try {
      const passwordHash = row.password ? await hashPassword(row.password) : sharedHash;
      await prisma.user.create({
        data: {
          username: row.username,
          passwordHash,
          displayName: row.displayName,
          email: row.email || null,
          role: row.role,
          groupId,
        },
      });
      created++;
      credentials.push({ username: row.username, password });
    } catch {
      errors.push(`用户「${row.username}」创建失败，可能已被占用`);
    }
  }

  await writeAudit({
    user: auth.user,
    action: "user.bulk_create",
    targetType: "user",
    targetId: "bulk",
    detail: `批量创建用户：成功 ${created}，跳过 ${skipped}，失败 ${errors.length}`,
    request,
  });

  return ok({
    total: rows.length,
    created,
    skipped,
    failed: errors.length,
    errors: errors.slice(0, 50),
    credentials,
  });
}
