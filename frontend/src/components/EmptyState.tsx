import React from 'react';
import { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="glass-card rounded-2xl p-10 text-center flex flex-col items-center justify-center">
      <div className="h-14 w-14 rounded-2xl bg-blue-50 text-[#2563EB] flex items-center justify-center mb-4 dark:bg-blue-950/60 dark:text-sky-400">
        <Icon className="h-7 w-7" />
      </div>
      <h3 className="text-base font-semibold text-[#102A56] dark:text-white">{title}</h3>
      <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 max-w-md">{description}</p>
      {actionLabel && onAction && (
        <button
          onClick={onAction}
          className="mt-5 inline-flex items-center gap-2 rounded-xl blue-gradient-bg px-4 py-2.5 text-sm font-semibold text-white shadow-glow hover:opacity-95 transition"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

