function Bar({ className }: { className?: string }) {
  return <div className={`rounded-full bg-muted motion-safe:animate-pulse ${className ?? ""}`} />;
}

export default function AdminExamsLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="正在加载考试管理">
      <div className="space-y-3">
        <Bar className="h-8 w-40 max-w-[70%] rounded-lg" />
        <Bar className="h-3.5 w-full max-w-xl" />
      </div>
      <div className="overflow-hidden rounded-xl border bg-card shadow-1">
        <div className="divide-y divide-border">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="flex items-center gap-3 px-4 py-4 sm:px-5">
              <Bar className="h-4 w-40 max-w-[40%]" />
              <Bar className="ml-auto h-6 w-16 rounded-full" />
              <Bar className="hidden h-4 w-24 sm:block" />
              <Bar className="hidden h-4 w-28 sm:block" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
