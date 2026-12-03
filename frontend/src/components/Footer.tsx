import React from 'react';
import { BrandLogo } from './BrandLogo';

export function Footer() {
  return (
    <footer className="mt-8 border-t border-blue-100/80 dark:border-slate-800 pt-5 pb-6 px-2">
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-3">
          <BrandLogo size="sm" />
          <span className="hidden sm:inline text-slate-300 dark:text-slate-700">|</span>
          <span className="font-semibold text-[#102A56] dark:text-slate-200">
            Developed by Neuralix Apps Solutions
          </span>
        </div>
        <div className="flex items-center gap-4">
          <span>&copy; {new Date().getFullYear()} Neuralix Apps Solutions. All rights reserved.</span>
          <span className="rounded-full bg-blue-50 px-2.5 py-0.5 font-medium text-[#2563EB] dark:bg-slate-800 dark:text-sky-400">
            v1.0.0
          </span>
        </div>
      </div>
    </footer>
  );
}

