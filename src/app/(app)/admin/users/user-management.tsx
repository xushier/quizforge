"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Pencil, Plus, Search, Trash2, UserPlus, Users } from "lucide-react";
import { apiRequest } from "@/lib/client";
import { Button } from "@/components/ui/button";
import { Checkbox, Input, Label, Select } from "@/components/ui/form";
import { Badge } from "@/components/ui/misc";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/ui/confirm";

interface GroupItem {
  id: string;
  name: string;
  description: string;
  userCount: number;
  bankCount: number;
}

interface UserItem {
  id: string;
  username: string;
  displayName: string;
  email: string | null;
  role: string;
  status: string;
  groupId: string | null;
  groupName: string | null;
  createdAt: string;
  lastLoginAt: string | null;
}

export function UserManagement({
  groups,
  users,
  currentUserId,
}: {
  groups: GroupItem[];
  users: UserItem[];
  currentUserId: string;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"users" | "groups">("users");
  const [keyword, setKeyword] = useState("");
  const [groupFilter, setGroupFilter] = useState("");
  const [userDialog, setUserDialog] = useState<{ open: boolean; user: UserItem | null }>({
    open: false,
    user: null,
  });
  const [groupDialog, setGroupDialog] = useState<{ open: boolean; group: GroupItem | null }>({
    open: false,
    group: null,
  });
  const [deleteUser, setDeleteUser] = useState<UserItem | null>(null);
  const [deleteGroup, setDeleteGroup] = useState<GroupItem | null>(null);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    username: "",
    password: "",
    displayName: "",
    email: "",
    role: "user",
    groupId: "",
    status: "active",
  });
  const [groupForm, setGroupForm] = useState({ name: "", description: "" });

  const filteredUsers = users.filter(
    (user) =>
      (!groupFilter ||
        (groupFilter === "none" ? !user.groupId : user.groupId === groupFilter)) &&
      (!keyword.trim() ||
        user.displayName.includes(keyword.trim()) ||
        user.username.includes(keyword.trim()))
  );

  function openCreateUser() {
    setForm({
      username: "",
      password: "",
      displayName: "",
      email: "",
      role: "user",
      groupId: groupFilter || "",
      status: "active",
    });
    setUserDialog({ open: true, user: null });
  }

  function openEditUser(user: UserItem) {
    setForm({
      username: user.username,
      password: "",
      displayName: user.displayName,
      email: user.email || "",
      role: user.role,
      groupId: user.groupId || "",
      status: user.status,
    });
    setUserDialog({ open: true, user });
  }

  async function saveUser() {
    setLoading(true);
    const payload = {
      displayName: form.displayName,
      email: form.email,
      role: form.role,
      status: form.status,
      groupId: form.groupId || null,
      ...(form.password ? { password: form.password } : {}),
    };
    const result = userDialog.user
      ? await apiRequest(`/api/admin/users/${userDialog.user.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        })
      : await apiRequest("/api/admin/users", {
          method: "POST",
          body: JSON.stringify({
            ...payload,
            username: form.username,
            password: form.password,
          }),
        });
    setLoading(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(userDialog.user ? "用户已更新" : "用户已创建");
    setUserDialog({ open: false, user: null });
    router.refresh();
  }

  async function removeUser() {
    if (!deleteUser) return;
    setLoading(true);
    const result = await apiRequest(`/api/admin/users/${deleteUser.id}`, { method: "DELETE" });
    setLoading(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("用户已删除");
    setDeleteUser(null);
    router.refresh();
  }

  function openCreateGroup() {
    setGroupForm({ name: "", description: "" });
    setGroupDialog({ open: true, group: null });
  }

  function openEditGroup(group: GroupItem) {
    setGroupForm({ name: group.name, description: group.description });
    setGroupDialog({ open: true, group });
  }

  async function saveGroup() {
    setLoading(true);
    const result = groupDialog.group
      ? await apiRequest(`/api/admin/groups/${groupDialog.group.id}`, {
          method: "PATCH",
          body: JSON.stringify(groupForm),
        })
      : await apiRequest("/api/admin/groups", { method: "POST", body: JSON.stringify(groupForm) });
    setLoading(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(groupDialog.group ? "分组已更新" : "分组已创建");
    setGroupDialog({ open: false, group: null });
    router.refresh();
  }

  async function removeGroup() {
    if (!deleteGroup) return;
    setLoading(true);
    const result = await apiRequest(`/api/admin/groups/${deleteGroup.id}`, { method: "DELETE" });
    setLoading(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("分组已删除，原组内用户变为未分组");
    setDeleteGroup(null);
    router.refresh();
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg border p-1">
          <Button variant={tab === "users" ? "default" : "ghost"} size="sm" onClick={() => setTab("users")}>
            <Users /> 用户管理
          </Button>
          <Button variant={tab === "groups" ? "default" : "ghost"} size="sm" onClick={() => setTab("groups")}>
            分组管理
          </Button>
        </div>
        {tab === "users" ? (
          <Button className="ml-auto" onClick={openCreateUser}>
            <UserPlus /> 新建用户
          </Button>
        ) : (
          <Button className="ml-auto" onClick={openCreateGroup}>
            <Plus /> 新建分组
          </Button>
        )}
      </div>

      {tab === "users" ? (
        <>
          <div className="mb-4 flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="搜索姓名或账号"
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
              />
            </div>
            <Select
              value={groupFilter}
              onChange={(event) => setGroupFilter(event.target.value)}
              className="sm:w-48"
            >
              <option value="">全部分组</option>
              <option value="none">未分组</option>
              {groups.map((group) => (
                <option key={group.id} value={group.id}>
                  {group.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="overflow-x-auto rounded-xl border bg-card">
            <table className="w-full min-w-[860px] text-sm">
              <thead className="bg-muted/60 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 text-left">用户</th>
                  <th className="px-4 py-3 text-left">分组</th>
                  <th className="px-4 py-3 text-left">角色</th>
                  <th className="px-4 py-3 text-left">状态</th>
                  <th className="px-4 py-3 text-left">最近登录</th>
                  <th className="px-4 py-3 text-right">操作</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-sm text-muted-foreground">
                      没有匹配的用户
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((user) => (
                    <tr key={user.id} className="border-t">
                      <td className="px-4 py-3">
                        <p className="font-medium">{user.displayName}</p>
                        <p className="text-xs text-muted-foreground">@{user.username}</p>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{user.groupName || "未分组"}</td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            user.role === "admin" ? "default" : user.role === "bank_admin" ? "soft" : "outline"
                          }
                        >
                          {user.role === "admin" ? "超级管理员" : user.role === "bank_admin" ? "题库管理员" : "用户"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={user.status === "active" ? "success" : "secondary"}>
                          {user.status === "active" ? "正常" : "已停用"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString("zh-CN") : "从未登录"}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="iconSm" onClick={() => openEditUser(user)} title="编辑">
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="iconSm"
                            onClick={() => setDeleteUser(user)}
                            disabled={user.id === currentUserId}
                            title="删除"
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {groups.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground md:col-span-2 xl:col-span-3">
              暂无分组，点击「新建分组」创建
            </p>
          ) : (
            groups.map((group) => (
              <div key={group.id} className="rounded-xl border bg-card p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold">{group.name}</h3>
                    <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                      {group.description || "暂无描述"}
                    </p>
                  </div>
                  <div className="flex">
                    <Button variant="ghost" size="iconSm" onClick={() => openEditGroup(group)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="iconSm" onClick={() => setDeleteGroup(group)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
                <div className="mt-3 flex gap-2">
                  <Badge variant="soft">{group.userCount} 名用户</Badge>
                  <Badge variant="outline">{group.bankCount} 个题库授权</Badge>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      <Dialog open={userDialog.open} onOpenChange={(open) => setUserDialog({ open, user: userDialog.user })}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{userDialog.user ? "编辑用户" : "新建用户"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            {!userDialog.user && (
              <div>
                <Label className="mb-1 block">用户名（登录账号）</Label>
                <Input
                  value={form.username}
                  onChange={(event) => setForm((prev) => ({ ...prev, username: event.target.value }))}
                  placeholder="3-32 位字母、数字、下划线"
                />
              </div>
            )}
            <div>
              <Label className="mb-1 block">昵称</Label>
              <Input
                value={form.displayName}
                onChange={(event) => setForm((prev) => ({ ...prev, displayName: event.target.value }))}
              />
            </div>
            <div>
              <Label className="mb-1 block">邮箱（可选）</Label>
              <Input
                type="email"
                value={form.email}
                onChange={(event) => setForm((prev) => ({ ...prev, email: event.target.value }))}
              />
            </div>
            <div>
              <Label className="mb-1 block">{userDialog.user ? "重置密码（留空不修改）" : "密码"}</Label>
              <Input
                type="password"
                value={form.password}
                onChange={(event) => setForm((prev) => ({ ...prev, password: event.target.value }))}
                placeholder="至少 6 位"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="mb-1 block">角色</Label>
                <Select
                  value={form.role}
                  onChange={(event) => setForm((prev) => ({ ...prev, role: event.target.value }))}
                >
                  <option value="user">普通用户</option>
                  <option value="bank_admin">题库管理员</option>
                  <option value="admin">超级管理员</option>
                </Select>
              </div>
              <div>
                <Label className="mb-1 block">状态</Label>
                <Select
                  value={form.status}
                  onChange={(event) => setForm((prev) => ({ ...prev, status: event.target.value }))}
                >
                  <option value="active">正常</option>
                  <option value="disabled">停用</option>
                </Select>
              </div>
            </div>
            <div>
              <Label className="mb-1 block">所属分组</Label>
              <Select
                value={form.groupId}
                onChange={(event) => setForm((prev) => ({ ...prev, groupId: event.target.value }))}
              >
                <option value="">未分组</option>
                {groups.map((group) => (
                  <option key={group.id} value={group.id}>
                    {group.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setUserDialog({ open: false, user: null })}>
              取消
            </Button>
            <Button onClick={() => void saveUser()} disabled={loading}>
              保存
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={groupDialog.open} onOpenChange={(open) => setGroupDialog({ open, group: groupDialog.group })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{groupDialog.group ? "编辑分组" : "新建分组"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="mb-1 block">分组名称</Label>
              <Input
                value={groupForm.name}
                onChange={(event) => setGroupForm((prev) => ({ ...prev, name: event.target.value }))}
                placeholder="例如：财务部"
              />
            </div>
            <div>
              <Label className="mb-1 block">分组描述</Label>
              <Input
                value={groupForm.description}
                onChange={(event) => setGroupForm((prev) => ({ ...prev, description: event.target.value }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setGroupDialog({ open: false, group: null })}>
              取消
            </Button>
            <Button onClick={() => void saveGroup()} disabled={loading}>
              保存
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteUser}
        onOpenChange={(open) => !open && setDeleteUser(null)}
        title={`删除用户「${deleteUser?.displayName}」？`}
        description="用户的学习记录、错题本、收藏等数据将一并删除，且不可恢复。"
        destructive
        confirmText="删除用户"
        loading={loading}
        onConfirm={removeUser}
      />
      <ConfirmDialog
        open={!!deleteGroup}
        onOpenChange={(open) => !open && setDeleteGroup(null)}
        title={`删除分组「${deleteGroup?.name}」？`}
        description="组内用户将变为未分组状态，分组授权也会一并移除。"
        destructive
        confirmText="删除分组"
        loading={loading}
        onConfirm={removeGroup}
      />
    </div>
  );
}
