import React from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  lightText?: boolean;
}

export function BrandLogo({ size = 'md', lightText = false }: BrandLogoProps) {
  const iconSize = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-11 w-11' : 'h-9 w-9';
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div
        className={`${iconSize} rounded-xl blue-gradient-bg flex items-center justify-center shadow-glow shrink-0`}
      >
        <svg viewBox="0 0 32 32" className="h-5 w-5 text-white" fill="none">
          <path
            d="M7 9.5C7 8.12 8.12 7 9.5 7H22.5C23.88 7 25 8.12 25 9.5V19.5C25 20.88 23.88 22 22.5 22H13L8.2 25.4C7.54 25.87 7 25.48 7 24.68V9.5Z"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="14.5" r="1.5" fill="currentColor" />
          <circle cx="16" cy="14.5" r="1.5" fill="currentColor" />
          <circle cx="20" cy="14.5" r="1.5" fill="currentColor" />
        </svg>
      </div>
      <div className="leading-tight">
        <div
          className={`${textSize} font-bold tracking-tight ${
            lightText ? 'text-white' : 'text-[#102A56] dark:text-white'
          }`}
        >
          Neuralix<span className="text-[#2563EB] dark:text-sky-400">.ai</span>
        </div>
        {size !== 'sm' && (
          <div
            className={`text-[10px] font-medium uppercase tracking-wider ${
              lightText ? 'text-blue-200' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            WhatsApp Cloud Suite
          </div>
        )}
      </div>
    </div>
  );
}

