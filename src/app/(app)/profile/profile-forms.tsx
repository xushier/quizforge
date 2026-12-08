"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { BellRing, KeyRound, UserRound } from "lucide-react";
import { apiRequest } from "@/lib/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/form";
import { Badge } from "@/components/ui/misc";

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  const output = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i++) output[i] = rawData.charCodeAt(i);
  return output;
}

export function ProfileForms({
  initialDisplayName,
  initialEmail,
  pushEnabled,
}: {
  initialDisplayName: string;
  initialEmail: string;
  pushEnabled: boolean;
}) {
  const [displayName, setDisplayName] = useState(initialDisplayName);
  const [email, setEmail] = useState(initialEmail);
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [pushState, setPushState] = useState<"unknown" | "on" | "off" | "unsupported">("unknown");

  useEffect(() => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      setPushState("unsupported");
      return;
    }
    navigator.serviceWorker.getRegistration().then(async (registration) => {
      const subscription = await registration?.pushManager.getSubscription();
      setPushState(subscription ? "on" : "off");
    });
  }, []);

  async function saveProfile() {
    setSavingProfile(true);
    const result = await apiRequest("/api/profile", {
      method: "PATCH",
      body: JSON.stringify({ displayName, email }),
    });
    setSavingProfile(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("资料已更新");
  }

  async function changePassword() {
    if (newPassword !== confirmPassword) {
      toast.error("两次输入的新密码不一致");
      return;
    }
    setSavingPassword(true);
    const result = await apiRequest("/api/profile/password", {
      method: "POST",
      body: JSON.stringify({ oldPassword, newPassword }),
    });
    setSavingPassword(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("密码已修改，请重新登录");
    window.location.href = "/login";
  }

  async function enablePush() {
    try {
      const response = await fetch("/api/push/public-key");
      const data = await response.json();
      if (!data.enabled) {
        toast.error("管理员尚未启用 WebPush（未配置 VAPID 密钥）");
        return;
      }
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        toast.error("浏览器未授予通知权限");
        return;
      }
      const registration = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(data.publicKey) as unknown as BufferSource,
      });
      const result = await apiRequest("/api/push/subscribe", {
        method: "POST",
        body: JSON.stringify(subscription.toJSON()),
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setPushState("on");
      toast.success("已开启浏览器推送");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "开启推送失败");
    }
  }

  async function disablePush() {
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        await apiRequest("/api/push/subscribe", {
          method: "DELETE",
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        });
        await subscription.unsubscribe();
      }
      setPushState("off");
      toast.success("已关闭浏览器推送");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "关闭推送失败");
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserRound className="h-4 w-4" /> 基本资料
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label className="mb-1 block">昵称</Label>
            <Input value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
          </div>
          <div>
            <Label className="mb-1 block">邮箱</Label>
            <Input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="用于接收通知（可选）"
            />
          </div>
          <Button onClick={() => void saveProfile()} disabled={savingProfile}>
            {savingProfile ? "保存中…" : "保存资料"}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="h-4 w-4" /> 修改密码
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label className="mb-1 block">原密码</Label>
            <Input
              type="password"
              value={oldPassword}
              onChange={(event) => setOldPassword(event.target.value)}
              autoComplete="current-password"
            />
          </div>
          <div>
            <Label className="mb-1 block">新密码</Label>
            <Input
              type="password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              autoComplete="new-password"
            />
          </div>
          <div>
            <Label className="mb-1 block">确认新密码</Label>
            <Input
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              autoComplete="new-password"
            />
          </div>
          <Button variant="outline" onClick={() => void changePassword()} disabled={savingPassword}>
            {savingPassword ? "修改中…" : "修改密码"}
          </Button>
        </CardContent>
      </Card>

      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BellRing className="h-4 w-4" /> 浏览器推送
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium">WebPush 通知</p>
              <p className="mt-1 text-pretty text-xs text-muted-foreground">
                {pushEnabled
                  ? "开启后，考试安排、交卷提醒等通知可直接推送到你的浏览器"
                  : "管理员尚未配置 VAPID 密钥，暂不可用"}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {pushState === "unsupported" && <Badge variant="secondary">当前浏览器不支持</Badge>}
              {pushState === "on" ? (
                <Button variant="outline" onClick={() => void disablePush()}>
                  关闭推送
                </Button>
              ) : (
                <Button onClick={() => void enablePush()} disabled={!pushEnabled || pushState === "unsupported"}>
                  开启推送
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
