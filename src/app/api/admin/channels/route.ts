import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiAdmin } from "@/lib/api";
import { safeJson } from "@/lib/utils";
import { CHANNEL_LABELS } from "@/lib/constants";

export async function GET() {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;
  const channels = await prisma.notificationChannel.findMany({ orderBy: { createdAt: "asc" } });
  return ok({
    items: channels.map((channel) => ({
      id: channel.id,
      name: channel.name,
      type: channel.type,
      typeLabel: CHANNEL_LABELS[channel.type] || channel.type,
      config: safeJson<Record<string, string>>(channel.config, {}),
      enabled: channel.enabled,
      createdAt: channel.createdAt,
    })),
  });
}

export async function POST(request: Request) {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;

  const body = await readJson<{
    name?: string;
    type?: string;
    config?: Record<string, string>;
    enabled?: boolean;
  }>(request);

  const name = (body.name || "").trim();
  const type = body.type || "";
  if (!name) return fail("渠道名称不能为空");
  if (!CHANNEL_LABELS[type]) return fail("不支持的渠道类型");

  const channel = await prisma.notificationChannel.create({
    data: {
      name,
      type,
      config: JSON.stringify(body.config || {}),
      enabled: body.enabled !== false,
    },
  });
  return ok({ id: channel.id });
}
