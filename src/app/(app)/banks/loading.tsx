function Bar({ className }: { className?: string }) {
  return <div className={`rounded-full bg-muted motion-safe:animate-pulse ${className ?? ""}`} />;
}

export default function BanksLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="题库列表加载中">
      <div className="space-y-3">
        <Bar className="h-8 w-64 max-w-[75%] rounded-lg" />
        <Bar className="h-3.5 w-full max-w-xl" />
      </div>

      <div className="flex flex-wrap items-center gap-x-8 gap-y-3 rounded-xl border bg-card px-4 py-4 sm:px-5">
        {Array.from({ length: 3 }).map((_, index) => (
          <div key={index} className="flex items-center gap-2">
            <Bar className="h-3 w-16" />
            <Bar className="h-4 w-8" />
          </div>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border bg-card shadow-1">
        <div className="flex items-center justify-between border-b px-4 py-3.5 sm:px-5">
          <Bar className="h-4 w-24" />
          <Bar className="h-3 w-16" />
        </div>
        <div className="divide-y divide-border">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="flex flex-col gap-3 px-4 py-4 sm:px-5 lg:flex-row lg:items-center lg:gap-6">
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <div className="mt-0.5 h-9 w-9 shrink-0 rounded-lg bg-muted motion-safe:animate-pulse" />
                <div className="min-w-0 flex-1 space-y-2">
                  <Bar className="h-4 max-w-[45%]" />
                  <Bar className="h-3 max-w-[80%] bg-muted/70" />
                  <div className="flex gap-2">
                    <Bar className="h-5 w-14 rounded-md" />
                    <Bar className="h-5 w-14 rounded-md" />
                    <Bar className="h-5 w-14 rounded-md" />
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2">
                <Bar className="h-8 w-24 rounded-lg" />
                <Bar className="h-8 w-24 rounded-lg bg-muted/70" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
