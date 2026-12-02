import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiAdmin } from "@/lib/api";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;
  const { id } = await params;

  const channel = await prisma.notificationChannel.findUnique({ where: { id } });
  if (!channel) return fail("渠道不存在", 404);

  const body = await readJson<{
    name?: string;
    config?: Record<string, string>;
    enabled?: boolean;
  }>(request);

  await prisma.notificationChannel.update({
    where: { id },
    data: {
      ...(typeof body.name === "string" && body.name.trim() ? { name: body.name.trim() } : {}),
      ...(body.config && typeof body.config === "object"
        ? { config: JSON.stringify(body.config) }
        : {}),
      ...(typeof body.enabled === "boolean" ? { enabled: body.enabled } : {}),
    },
  });
  return ok({ ok: true });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;
  const { id } = await params;

  const channel = await prisma.notificationChannel.findUnique({ where: { id } });
  if (!channel) return fail("渠道不存在", 404);
  await prisma.notificationChannel.delete({ where: { id } });

  const rules = await prisma.notificationRule.findMany();
  for (const rule of rules) {
    if (rule.channelIds.includes(id)) {
      const ids = JSON.parse(rule.channelIds || "[]") as string[];
      await prisma.notificationRule.update({
        where: { id: rule.id },
        data: { channelIds: JSON.stringify(ids.filter((item) => item !== id)) },
      });
    }
  }
  return ok({ ok: true });
}
