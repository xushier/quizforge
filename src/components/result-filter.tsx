"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

export interface ResultFilterItem {
  id: string;
  wrong: boolean;
  node: ReactNode;
}

/** 结果页题目列表：支持在全部题目与错题之间快速切换。 */
export function ResultFilter({
  items,
  wrongCount,
}: {
  items: ResultFilterItem[];
  wrongCount: number;
}) {
  const [onlyWrong, setOnlyWrong] = useState(false);
  const visible = onlyWrong ? items.filter((item) => item.wrong) : items;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button variant={onlyWrong ? "outline" : "default"} size="sm" onClick={() => setOnlyWrong(false)}>
          全部题目 {items.length}
        </Button>
        <Button variant={onlyWrong ? "default" : "outline"} size="sm" onClick={() => setOnlyWrong(true)}>
          只看错题 {wrongCount}
        </Button>
      </div>
      {visible.length === 0 ? (
        <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          本次没有错题
        </div>
      ) : (
        <div className="space-y-4">
          {visible.map((item) => (
            <div key={item.id}>{item.node}</div>
          ))}
        </div>
      )}
    </div>
  );
}
