import Link from "next/link";
import { FileWarning } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePageUser } from "@/lib/page";
import { getSettings } from "@/lib/settings";
import { formatDateTime } from "@/lib/utils";
import { Badge, PageHeader } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ProfileForms } from "./profile-forms";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const user = await requirePageUser();
  const [detail, settings] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id }, include: { group: true } }),
    getSettings(),
  ]);

  return (
    <div>
      <PageHeader
        title="个人设置"
        description="管理你的资料、密码与通知方式"
        actions={
          <Button variant="outline" asChild>
            <Link href="/reports">
              <FileWarning /> 我的纠错反馈
            </Link>
          </Button>
        }
      />

      <Card className="mb-6">
        <CardContent className="flex flex-wrap items-center gap-x-8 gap-y-2 p-5 text-sm">
          <span>
            账号：<span className="font-medium">{detail?.username}</span>
          </span>
          <span>
            角色：<Badge variant={detail?.role === "admin" ? "default" : "soft"}>{detail?.role === "admin" ? "管理员" : "普通用户"}</Badge>
          </span>
          <span>
            分组：<span className="font-medium">{detail?.group?.name || "未分组"}</span>
          </span>
          <span className="text-muted-foreground">注册时间：{detail ? formatDateTime(detail.createdAt) : "-"}</span>
          <span className="text-muted-foreground">最近登录：{detail?.lastLoginAt ? formatDateTime(detail.lastLoginAt) : "-"}</span>
        </CardContent>
      </Card>

      <ProfileForms
        initialDisplayName={detail?.displayName || ""}
        initialEmail={detail?.email || ""}
        pushEnabled={Boolean(settings["webpush.publicKey"] && settings["webpush.privateKey"])}
      />
    </div>
  );
}
