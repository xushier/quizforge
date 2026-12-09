"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Lock, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/form";

export function LoginForm() {
  const router = useRouter();
  // 输入框保持非受控：避免每次按键触发 React 重渲染，导致移动端输入法键盘收起
  const usernameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const username = usernameRef.current?.value.trim() || "";
    const password = passwordRef.current?.value || "";
    setLoading(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast.error(data.error || "登录失败");
        return;
      }
      toast.success("登录成功");
      router.replace("/dashboard");
      router.refresh();
    } catch {
      toast.error("网络异常，请稍后重试");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-8 space-y-5">
      <div className="space-y-2">
        <Label htmlFor="username">用户名</Label>
        <div className="relative">
          <UserRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={usernameRef}
            id="username"
            defaultValue=""
            className="pl-9"
            placeholder="请输入用户名"
            autoComplete="username"
            required
          />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">密码</Label>
        <div className="relative">
          <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={passwordRef}
            id="password"
            type="password"
            defaultValue=""
            className="pl-9"
            placeholder="请输入密码"
            autoComplete="current-password"
            required
          />
        </div>
      </div>
      <Button type="submit" className="w-full" size="lg" disabled={loading}>
        {loading && <Loader2 className="h-4 w-4 animate-spin" />}
        登录
      </Button>
    </form>
  );
}
