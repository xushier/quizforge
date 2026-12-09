"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Save, ShieldCheck, Users } from "lucide-react";
import { apiRequest } from "@/lib/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox, Input } from "@/components/ui/form";
import { Badge } from "@/components/ui/misc";

interface GroupItem {
  id: string;
  name: string;
  userCount: number;
}

interface UserItem {
  id: string;
  username: string;
  displayName: string;
  groupId: string | null;
  groupName: string | null;
}

export function AccessForm({
  bankId,
  groups,
  users,
  initialGroupIds,
  initialUserIds,
}: {
  bankId: string;
  groups: GroupItem[];
  users: UserItem[];
  initialGroupIds: string[];
  initialUserIds: string[];
}) {
  const router = useRouter();
  const [groupIds, setGroupIds] = useState<string[]>(initialGroupIds);
  const [userIds, setUserIds] = useState<string[]>(initialUserIds);
  const [keyword, setKeyword] = useState("");
  const [saving, setSaving] = useState(false);

  const filteredUsers = users.filter(
    (user) =>
      !keyword.trim() ||
      user.displayName.includes(keyword.trim()) ||
      user.username.includes(keyword.trim()) ||
      (user.groupName || "").includes(keyword.trim())
  );

  const coveredUserIds = new Set(
    users
      .filter((user) => user.groupId && groupIds.includes(user.groupId))
      .map((user) => user.id)
  );
  const directUserIds = userIds.filter((id) => !coveredUserIds.has(id));
  const totalUserCount = new Set([...directUserIds, ...coveredUserIds]).size;

  function toggle(list: string[], id: string) {
    return list.includes(id) ? list.filter((item) => item !== id) : [...list, id];
  }

  function toggleGroup(id: string) {
    const selecting = !groupIds.includes(id);
    setGroupIds((prev) => toggle(prev, id));
    if (selecting) {
      const memberIds = new Set(
        users.filter((user) => user.groupId === id).map((user) => user.id)
      );
      setUserIds((prev) => prev.filter((userId) => !memberIds.has(userId)));
    }
  }

  async function save() {
    setSaving(true);
    const result = await apiRequest(`/api/admin/banks/${bankId}/grants`, {
      method: "PUT",
      body: JSON.stringify({ groupIds, userIds: directUserIds }),
    });
    setSaving(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("题库授权已保存");
    router.refresh();
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-4 w-4" /> 按分组授权
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {groups.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              暂无分组，请先到「用户与分组」创建分组
            </p>
          ) : (
            groups.map((group) => (
              <label
                key={group.id}
                className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition-colors hover:bg-accent/50"
              >
                <Checkbox
                  checked={groupIds.includes(group.id)}
                  onCheckedChange={() => toggleGroup(group.id)}
                />
                <span className="flex-1 text-sm font-medium">{group.name}</span>
                <Badge variant="outline">{group.userCount} 人</Badge>
              </label>
            ))
          )}
          <p className="pt-2 text-xs text-muted-foreground">
            勾选分组即代表组内用户获得授权，用户列表中会自动包含并禁止重复勾选；覆盖人数按启用账号统计，与创建考试的统计口径一致。
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4" /> 单独指定用户
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Input
            placeholder="搜索姓名、账号或分组"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
          />
          <div className="max-h-[420px] space-y-1.5 overflow-y-auto pr-1">
            {filteredUsers.length === 0 && (
              <p className="py-6 text-center text-sm text-muted-foreground">没有匹配的用户</p>
            )}
            {filteredUsers.map((user) => {
              const covered = Boolean(user.groupId && groupIds.includes(user.groupId));
              return (
                <label
                  key={user.id}
                  className={
                    covered
                      ? "flex items-center gap-3 rounded-lg border p-2.5 text-muted-foreground"
                      : "flex cursor-pointer items-center gap-3 rounded-lg border p-2.5 transition-colors hover:bg-accent/50"
                  }
                >
                  <Checkbox
                    checked={covered || userIds.includes(user.id)}
                    disabled={covered}
                    onCheckedChange={() => setUserIds((prev) => toggle(prev, user.id))}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      {user.displayName}
                      <span className="ml-1.5 text-xs font-normal text-muted-foreground">@{user.username}</span>
                    </span>
                    <span className="block text-xs text-muted-foreground">{user.groupName || "未分组"}</span>
                  </span>
                  {covered && <span className="shrink-0 text-[11px]">分组已含</span>}
                </label>
              );
            })}
          </div>
          <p className="text-xs text-muted-foreground">
            适用于补考、临时开放等场景；已选分组内的用户无需重复授权。
          </p>
        </CardContent>
      </Card>

      <div className="lg:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
          <div className="flex flex-wrap gap-2 text-sm">
            <Badge variant="soft">已选 {groupIds.length} 个分组</Badge>
            <Badge variant="soft">单独授权 {directUserIds.length} 名用户</Badge>
            <Badge variant="outline">合计覆盖 {totalUserCount} 人</Badge>
          </div>
          <Button onClick={() => void save()} disabled={saving}>
            <Save /> {saving ? "保存中…" : "保存授权"}
          </Button>
        </div>
      </div>
    </div>
  );
}
