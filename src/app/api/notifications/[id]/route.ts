import { prisma } from "@/lib/db";
import { fail, ok, requireApiUser } from "@/lib/api";

export async function PATCH(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiUser();
  if (auth.response) return auth.response;
  const { id } = await params;

  const notification = await prisma.notification.findFirst({ where: { id, userId: auth.user.id } });
  if (!notification) return fail("通知不存在", 404);
  if (!notification.readAt) {
    await prisma.notification.update({ where: { id }, data: { readAt: new Date() } });
  }
  return ok({ ok: true });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiUser();
  if (auth.response) return auth.response;
  const { id } = await params;
  const result = await prisma.notification.deleteMany({ where: { id, userId: auth.user.id } });
  if (result.count === 0) return fail("通知不存在", 404);
  return ok({ ok: true });
}
