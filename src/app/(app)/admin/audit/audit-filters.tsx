"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";

export function AuditFilters({
  actions,
  action,
  keyword,
}: {
  actions: Array<{ action: string; count: number; label: string }>;
  action: string;
  keyword: string;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState(action);
  const [search, setSearch] = useState(keyword);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();
    const trimmed = search.trim();
    if (trimmed) params.set("keyword", trimmed);
    if (selected) params.set("action", selected);
    const query = params.toString();
    router.push(query ? `/admin/audit?${query}` : "/admin/audit");
  }

  return (
    <form onSubmit={submit} className="mb-4 flex flex-col gap-2 sm:flex-row">
      <div className="relative flex-1">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="pl-9"
          placeholder="搜索用户名、详情或对象 ID"
        />
      </div>
      <Select
        value={selected}
        onChange={(event) => setSelected(event.target.value)}
        className="sm:w-52"
      >
        <option value="">全部操作</option>
        {actions.map((item) => (
          <option key={item.action} value={item.action}>
            {item.label}（{item.count}）
          </option>
        ))}
      </Select>
      <Button type="submit" variant="outline">
        筛选
      </Button>
    </form>
  );
}
