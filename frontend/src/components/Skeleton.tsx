import React from 'react';

export function CardSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="glass-card rounded-2xl p-5 animate-pulse space-y-3"
        >
          <div className="h-3.5 w-28 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="h-7 w-24 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="h-3 w-36 rounded bg-slate-100 dark:bg-slate-800/70" />
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="glass-card rounded-2xl p-5 space-y-3 animate-pulse">
      <div className="h-5 w-48 rounded bg-slate-200 dark:bg-slate-800" />
      <div className="space-y-2.5 pt-2">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="h-10 w-full rounded-xl bg-slate-100 dark:bg-slate-800/70" />
        ))}
      </div>
    </div>
  );
}

