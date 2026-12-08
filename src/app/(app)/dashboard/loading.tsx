function Bar({ className }: { className?: string }) {
  return <div className={`rounded-full bg-muted motion-safe:animate-pulse ${className ?? ""}`} />;
}

export default function DashboardLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="工作台加载中">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="space-y-3 rounded-xl border bg-card p-6 shadow-1">
          <Bar className="h-7 w-48 max-w-[70%] rounded-lg" />
          <Bar className="h-3.5 w-full max-w-md" />
          <div className="mt-5 space-y-2 rounded-lg border bg-muted/30 p-4">
            <Bar className="h-3 w-24" />
            <Bar className="h-4 w-40 max-w-[60%]" />
            <Bar className="h-3 w-32" />
          </div>
        </div>
        <div className="space-y-3 rounded-xl border bg-card p-5 shadow-1">
          <Bar className="h-4 w-24" />
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="flex items-center justify-between gap-3 py-2">
              <div className="min-w-0 flex-1 space-y-1.5">
                <Bar className="h-3.5 max-w-[70%]" />
                <Bar className="h-3 max-w-[85%] bg-muted/70" />
              </div>
              <Bar className="h-5 w-14 rounded-full bg-muted/70" />
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-8 gap-y-3 rounded-xl border bg-card px-4 py-4 sm:px-5">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="flex items-center gap-2">
            <Bar className="h-3 w-16" />
            <Bar className="h-4 w-8" />
          </div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="overflow-hidden rounded-xl border bg-card shadow-1">
          <div className="border-b px-5 py-4">
            <Bar className="h-4 w-24" />
          </div>
          <div className="divide-y divide-border p-2 sm:p-3">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="flex items-center justify-between gap-3 px-3 py-3">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Bar className="h-3.5 max-w-[50%]" />
                  <Bar className="h-3 max-w-[70%] bg-muted/70" />
                </div>
                <Bar className="h-5 w-16 rounded-full bg-muted/70" />
              </div>
            ))}
          </div>
        </div>
        <div className="space-y-6">
          <div className="space-y-3 rounded-xl border bg-card p-5">
            <Bar className="h-4 w-24" />
            {Array.from({ length: 2 }).map((_, index) => (
              <div key={index} className="space-y-2 rounded-lg border p-3">
                <Bar className="h-3 w-16" />
                <Bar className="h-3.5 w-3/4" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
