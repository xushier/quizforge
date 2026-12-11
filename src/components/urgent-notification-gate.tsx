"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AlertTriangle } from "lucide-react";
import { apiRequest } from "@/lib/client";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface UrgentNotificationItem {
  id: string;
  title: string;
  content: string;
  link: string | null;
  createdAt: string;
}

/** 紧急通知确认前的强制阅读倒计时（秒）。 */
export const URGENT_NOTIFICATION_COUNTDOWN = 10;

export function UrgentNotificationGate({ items }: { items: UrgentNotificationItem[] }) {
  const router = useRouter();
  const [queue, setQueue] = useState(items);
  const [secondsLeft, setSecondsLeft] = useState(URGENT_NOTIFICATION_COUNTDOWN);
  const [saving, setSaving] = useState(false);
  const dismissed = useRef(new Set<string>());

  const current = queue[0] ?? null;
  const currentId = current?.id ?? null;

  // 服务端刷新后把新出现的紧急通知追加到队列
  useEffect(() => {
    setQueue((prev) => {
      const known = new Set([...prev.map((item) => item.id), ...dismissed.current]);
      const additions = items.filter((item) => !known.has(item.id));
      return additions.length > 0 ? [...prev, ...additions] : prev;
    });
  }, [items]);

  // 每条紧急通知单独倒计时，用时间戳计算避免后台标签页计时器节流
  useEffect(() => {
    if (!currentId) return;
    setSecondsLeft(URGENT_NOTIFICATION_COUNTDOWN);
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      const remaining = Math.max(
        0,
        URGENT_NOTIFICATION_COUNTDOWN - Math.floor((Date.now() - startedAt) / 1000)
      );
      setSecondsLeft(remaining);
      if (remaining <= 0) window.clearInterval(timer);
    }, 250);
    return () => window.clearInterval(timer);
  }, [currentId]);

  async function confirm(link?: string | null) {
    if (!current) return;
    dismissed.current.add(current.id);
    setQueue((prev) => prev.slice(1));
    setSaving(true);
    const result = await apiRequest(`/api/notifications/${current.id}`, { method: "PATCH" });
    setSaving(false);
    if (!result.ok) toast.error(result.error);
    if (link) router.push(link);
    else router.refresh();
  }

  const locked = secondsLeft > 0 || saving;

  return (
    <Dialog open={Boolean(current)} onOpenChange={() => {}}>
      {current && (
        <DialogContent
          hideClose
          className="border-destructive/40"
          onEscapeKeyDown={(event) => event.preventDefault()}
          onPointerDownOutside={(event) => event.preventDefault()}
          onInteractOutside={(event) => event.preventDefault()}
        >
          <DialogHeader>
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-destructive/10">
                <AlertTriangle className="h-5 w-5 text-destructive" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold tracking-wide text-destructive">
                  紧急通知{queue.length > 1 ? `（1/${queue.length}）` : ""}
                </p>
                <DialogTitle className="mt-1">{current.title}</DialogTitle>
              </div>
            </div>
            <DialogDescription>
              请仔细阅读以下内容，倒计时结束后才能确认或关闭。
            </DialogDescription>
          </DialogHeader>

          {current.content && (
            <p className="max-h-[50vh] overflow-y-auto whitespace-pre-wrap rounded-lg bg-muted/60 p-3 text-sm leading-relaxed">
              {current.content}
            </p>
          )}

          <DialogFooter className="items-center gap-3 sm:justify-between">
            <p className="text-xs text-muted-foreground" aria-live="polite">
              {secondsLeft > 0 ? `${secondsLeft} 秒后可确认` : "已可确认"}
            </p>
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              {current.link && (
                <Button variant="outline" disabled={locked} onClick={() => void confirm(current.link)}>
                  查看详情
                </Button>
              )}
              <Button disabled={locked} onClick={() => void confirm()}>
                {saving ? "处理中…" : "我知道了"}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  );
}
