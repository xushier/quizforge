function Bar({ className }: { className?: string }) {
  return <div className={`rounded-full bg-muted motion-safe:animate-pulse ${className ?? ""}`} />;
}

export default function AppLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="页面加载中">
      <div className="space-y-3">
        <Bar className="h-8 w-56 max-w-[70%] rounded-lg" />
        <Bar className="h-3.5 w-full max-w-xl" />
      </div>
      <div className="overflow-hidden rounded-xl border bg-card shadow-1">
        <div className="border-b px-4 py-4 sm:px-5">
          <Bar className="h-4 w-28" />
        </div>
        <div className="divide-y divide-border">
          {Array.from({ length: 5 }).map((_, index) => (
            <div key={index} className="flex items-center gap-3 px-4 py-4 sm:px-5">
              <div className="h-9 w-9 shrink-0 rounded-lg bg-muted motion-safe:animate-pulse" />
              <div className="min-w-0 flex-1 space-y-2">
                <Bar className="h-3.5 max-w-[55%]" />
                <Bar className="h-3 max-w-[80%] bg-muted/70" />
              </div>
              <Bar className="hidden h-8 w-20 rounded-lg sm:block" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
