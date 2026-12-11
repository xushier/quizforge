import { prisma } from "@/lib/db";
import { requirePageUser } from "@/lib/page";
import { PageHeader } from "@/components/ui/misc";
import { NotificationList } from "./notification-list";

export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const user = await requirePageUser();
  const items = await prisma.notification.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return (
    <div>
      <PageHeader
        title="通知中心" description="查看考试通知、交卷提醒、纠错处理结果与系统公告" />
      <NotificationList
        items={items.map((item) => ({
          id: item.id,
          title: item.title,
          content: item.content,
          type: item.type,
          level: item.level,
          link: item.link,
          readAt: item.readAt?.toISOString() ?? null,
          createdAt: item.createdAt.toISOString(),
        }))}
      />
    </div>
  );
}
