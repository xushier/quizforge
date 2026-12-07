"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";

export function DiscriminationFilter({
  exams,
  examId,
  minAnswered,
}: {
  exams: Array<{ id: string; title: string }>;
  examId: string;
  minAnswered: number;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState(examId);
  const [min, setMin] = useState(String(minAnswered));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (selected) params.set("examId", selected);
    params.set("minAnswered", String(Math.max(1, Math.min(50, Number(min) || 3))));
    router.push(`/admin/analytics?${params.toString()}`);
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
      <Select
        value={selected}
        onChange={(event) => setSelected(event.target.value)}
        className="h-9 w-48"
      >
        <option value="">选择考试</option>
        {exams.map((exam) => (
          <option key={exam.id} value={exam.id}>
            {exam.title}
          </option>
        ))}
      </Select>
      <Input
        type="number"
        min={1}
        max={50}
        value={min}
        onChange={(event) => setMin(event.target.value)}
        className="h-9 w-20"
        title="最少作答数"
      />
      <Button type="submit" size="sm" variant="outline">
        查看
      </Button>
    </form>
  );
}
