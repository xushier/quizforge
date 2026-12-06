"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { DatabaseBackup, Download, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function BackupPanel() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [restoring, setRestoring] = useState(false);

  async function restore(file: File) {
    if (!window.confirm("恢复会覆盖当前数据库与上传文件，且无法撤销。建议先下载一份备份，确定继续吗？")) {
      return;
    }
    setRestoring(true);
    try {
      const response = await fetch("/api/admin/backup/restore", {
        method: "POST",
        headers: { "content-type": "application/gzip" },
        body: file,
      });
      const data = await response.json();
      if (!response.ok) {
        toast.error(data.error || "恢复失败");
        return;
      }
      toast.success("恢复完成，正在刷新页面");
      setTimeout(() => window.location.reload(), 1200);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "恢复失败");
    } finally {
      setRestoring(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <Card className="mt-6">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <DatabaseBackup className="h-4 w-4" /> 数据备份
        </CardTitle>
        <CardDescription>
          备份包含 SQLite 数据库与全部上传文件；恢复会覆盖现有数据，请谨慎操作。
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center gap-3">
        <Button asChild variant="outline">
          <a href="/api/admin/backup">
            <Download /> 下载备份
          </a>
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept=".tar.gz,.tgz,application/gzip"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void restore(file);
          }}
        />
        <Button
          variant="outline"
          onClick={() => inputRef.current?.click()}
          disabled={restoring}
        >
          <Upload /> {restoring ? "恢复中…" : "从备份恢复"}
        </Button>
        <span className="text-xs text-muted-foreground">仅支持本系统导出的 .tar.gz 备份包</span>
      </CardContent>
    </Card>
  );
}
