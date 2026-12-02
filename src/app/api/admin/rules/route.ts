import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiAdmin } from "@/lib/api";
import { safeJson } from "@/lib/utils";
import { EXAM_EVENT_LABELS } from "@/lib/constants";

export async function GET() {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;

  const rules = await prisma.notificationRule.findMany();
  const map = new Map(rules.map((rule) => [rule.event, rule]));
  return ok({
    items: ["exam_created", "exam_submitted", "exam_finished"].map((event) => {
      const rule = map.get(event);
      return {
        event,
        label: EXAM_EVENT_LABELS[event] || event,
        enabled: rule?.enabled ?? false,
        channelIds: safeJson<string[]>(rule?.channelIds, []),
      };
    }),
  });
}

export async function PUT(request: Request) {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;

  const body = await readJson<{ event?: string; enabled?: boolean; channelIds?: string[] }>(request);
  const event = body.event || "";
  if (!EXAM_EVENT_LABELS[event]) return fail("不支持的通知事件");

  const channelIds = (body.channelIds || []).filter((id) => typeof id === "string");
  const rule = await prisma.notificationRule.upsert({
    where: { event },
    update: { enabled: body.enabled === true, channelIds: JSON.stringify(channelIds) },
    create: { event, enabled: body.enabled === true, channelIds: JSON.stringify(channelIds) },
  });
  return ok({ ok: true, id: rule.id });
}
