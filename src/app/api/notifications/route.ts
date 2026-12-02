import { prisma } from "@/lib/db";
import { ok, requireApiUser } from "@/lib/api";

export async function GET(request: Request) {
  const auth = await requireApiUser();
  if (auth.response) return auth.response;

  const { searchParams } = new URL(request.url);
  const unreadOnly = searchParams.get("unread") === "1";

  const [items, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: { userId: auth.user.id, ...(unreadOnly ? { readAt: null } : {}) },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.notification.count({ where: { userId: auth.user.id, readAt: null } }),
  ]);

  return ok({ items, unreadCount });
}
