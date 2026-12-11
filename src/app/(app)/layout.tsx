import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getPublicSettings } from "@/lib/settings";
import { prisma } from "@/lib/db";
import { AppShell } from "@/components/app-shell";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [site, unreadCount, urgentNotifications] = await Promise.all([
    getPublicSettings(),
    prisma.notification.count({ where: { userId: user.id, readAt: null } }),
    prisma.notification.findMany({
      where: { userId: user.id, readAt: null, level: "urgent" },
      orderBy: { createdAt: "asc" },
      take: 10,
    }),
  ]);

  return (
    <AppShell
      user={user}
      site={site}
      unreadCount={unreadCount}
      urgentNotifications={urgentNotifications.map((item) => ({
        id: item.id,
        title: item.title,
        content: item.content,
        link: item.link,
        createdAt: item.createdAt.toISOString(),
      }))}
    >
      {children}
    </AppShell>
  );
}
