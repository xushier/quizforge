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

  function toggle(list: string[], id: string) {
    return list.includes(id) ? list.filter((item) => item !== id) : [...list, id];
  }

  async function save() {
    setSaving(true);
    const result = await apiRequest(`/api/admin/banks/${bankId}/grants`, {
      method: "PUT",
      body: JSON.stringify({ groupIds, userIds }),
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
                  onCheckedChange={() => setGroupIds((prev) => toggle(prev, group.id))}
                />
                <span className="flex-1 text-sm font-medium">{group.name}</span>
                <Badge variant="outline">{group.userCount} 人</Badge>
              </label>
            ))
          )}
          <p className="pt-2 text-xs text-muted-foreground">
            分组内的用户都能看到该题库。用户单独授权会在分组授权的基础上额外开放题库。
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
            {filteredUsers.map((user) => (
              <label
                key={user.id}
                className="flex cursor-pointer items-center gap-3 rounded-lg border p-2.5 transition-colors hover:bg-accent/50"
              >
                <Checkbox
                  checked={userIds.includes(user.id)}
                  onCheckedChange={() => setUserIds((prev) => toggle(prev, user.id))}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">
                    {user.displayName}
                    <span className="ml-1.5 text-xs font-normal text-muted-foreground">@{user.username}</span>
                  </span>
                  <span className="block text-xs text-muted-foreground">{user.groupName || "未分组"}</span>
                </span>
              </label>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            适用于补考、临时开放等场景。单独授权不受用户分组变动影响。
          </p>
        </CardContent>
      </Card>

      <div className="lg:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
          <div className="flex flex-wrap gap-2 text-sm">
            <Badge variant="soft">已选 {groupIds.length} 个分组</Badge>
            <Badge variant="soft">已选 {userIds.length} 名用户</Badge>
          </div>
          <Button onClick={() => void save()} disabled={saving}>
            <Save /> {saving ? "保存中…" : "保存授权"}
          </Button>
        </div>
      </div>
    </div>
  );
}
