"use client";

export function StockHistoryTab() {
  return (
    <div className="flex flex-col items-center justify-center py-20">
      <div className="h-12 w-12 rounded-full bg-muted flex items-center justify-center mb-4">
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="w-6 h-6 text-muted-foreground"
        >
          <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
          <path d="M3 10h18M8 2v4M16 2v4M13 20l-3 3-4-4M10 10l3 3" />
        </svg>
      </div>
      <h2 className="text-lg font-semibold text-foreground">Coming Soon</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Stock history and rental tracking will be added in a future sprint.
      </p>
    </div>
  );
}
