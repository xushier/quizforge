import { prisma } from "@/lib/db";
import { ok, requireApiUser } from "@/lib/api";

export async function POST() {
  const auth = await requireApiUser();
  if (auth.response) return auth.response;
  const result = await prisma.notification.updateMany({
    where: { userId: auth.user.id, readAt: null },
    data: { readAt: new Date() },
  });
  return ok({ updated: result.count });
}
