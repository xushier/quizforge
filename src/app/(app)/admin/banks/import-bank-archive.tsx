"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArchiveRestore, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export function ImportBankArchiveButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [uploading, setUploading] = useState(false);

  async function submit() {
    if (!file) {
      toast.error("请选择归档文件");
      return;
    }
    setUploading(true);
    const form = new FormData();
    form.append("file", file);
    if (name.trim()) form.append("name", name.trim());
    const response = await fetch("/api/admin/banks/import-archive", { method: "POST", body: form });
    const data = await response.json().catch(() => ({}));
    setUploading(false);
    if (!response.ok) {
      toast.error(data.error || "导入失败");
      return;
    }
    toast.success(
      `已导入「${data.bankName}」：题目 ${data.created} 道，重复 ${data.duplicated}，文档 ${data.documents} 个`
    );
    setOpen(false);
    setFile(null);
    setName("");
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <ArchiveRestore /> 导入题库
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>导入题库归档</DialogTitle>
          <DialogDescription>
            支持本系统导出的 .zip 或 .json 归档，将连同样题与知识文档一起恢复为新题库。
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <p className="mb-1.5 text-sm font-medium">归档文件</p>
            <Input
              type="file"
              accept=".zip,.json"
              onChange={(event) => setFile(event.target.files?.[0] || null)}
            />
          </div>
          <div>
            <p className="mb-1.5 text-sm font-medium">题库名称（可选）</p>
            <Input
              placeholder="留空则使用归档中的名称"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={uploading}>
            取消
          </Button>
          <Button onClick={() => void submit()} disabled={uploading || !file}>
            {uploading ? <Loader2 className="animate-spin" /> : <ArchiveRestore />}
            {uploading ? "导入中…" : "开始导入"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
