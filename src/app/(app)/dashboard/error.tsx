"use client";

import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center rounded-xl border border-dashed bg-card px-6 py-16 text-center">
      <AlertTriangle className="h-8 w-8 text-warning" />
      <h1 className="mt-3 text-lg font-semibold">工作台加载失败</h1>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">
        请稍后重试；如果问题持续，请联系管理员。
      </p>
      {error.digest && <p className="mt-2 text-xs text-muted-foreground">错误编号：{error.digest}</p>}
      <Button className="mt-5" onClick={reset}>
        重试
      </Button>
    </div>
  );
}
