function Bar({ className }: { className?: string }) {
  return <div className={`rounded-full bg-muted motion-safe:animate-pulse ${className ?? ""}`} />;
}

export default function AdminExamDetailLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="正在加载考试详情">
      <div className="space-y-3">
        <Bar className="h-8 w-64 max-w-[70%] rounded-lg" />
        <Bar className="h-3.5 w-full max-w-xl" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="rounded-xl border bg-card p-4 shadow-1">
            <Bar className="h-3 w-16" />
            <Bar className="mt-3 h-7 w-24 rounded-lg" />
          </div>
        ))}
      </div>
      <div className="overflow-hidden rounded-xl border bg-card shadow-1">
        <div className="border-b px-4 py-4 sm:px-5">
          <Bar className="h-4 w-24" />
        </div>
        <div className="divide-y divide-border">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="flex items-center gap-3 px-4 py-4 sm:px-5">
              <Bar className="h-4 w-8" />
              <Bar className="h-4 w-32 max-w-[30%]" />
              <Bar className="ml-auto hidden h-4 w-20 sm:block" />
              <Bar className="h-6 w-16 rounded-full" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
