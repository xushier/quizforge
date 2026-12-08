import { ChevronRight } from "lucide-react";

/** 考试详情入口使用原生导航，确保点击必定响应。 */
export function ExamDetailLink({ href }: { href: string }) {
  return (
    <a
      href={href}
      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
    >
      查看详情
      <ChevronRight className="h-3.5 w-3.5" aria-hidden />
    </a>
  );
}
