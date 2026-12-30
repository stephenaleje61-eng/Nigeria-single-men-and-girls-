import React from 'react';
import { BRAND } from '../lib/constants';

interface NGCLogoProps {
  compact?: boolean;
  inverted?: boolean;
  className?: string;
}

export const NGCLogo: React.FC<NGCLogoProps> = ({ compact = false, inverted = false, className = '' }) => {
  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
      <svg
        width="34"
        height="34"
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="nsgbLogoBg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#581C87" />
            <stop offset="100%" stopColor="#2E1049" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="14" fill="url(#nsgbLogoBg)" />
        <rect x="3" y="3" width="58" height="58" rx="11.5" stroke="#D4AF37" strokeOpacity="0.6" strokeWidth="1.5" />
        {/* Stylized N + intertwined pink/gold heart spark */}
        <path d="M15 43V21h6l10 14V21h5.5v22h-6L20.5 29v14H15z" fill="#FFFFFF" />
        <path
          d="M44.5 28.2c-1.5-2.1-4.8-2-6.1.3-1.2 2.1-.4 4.8 6.1 9.5 6.5-4.7 7.3-7.4 6.1-9.5-1.3-2.3-4.6-2.4-6.1-.3z"
          fill="#F9A8D4"
          stroke="#D4AF37"
          strokeWidth="1.2"
        />
        <path d="M15 49h34" stroke="#D4AF37" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
      {!compact && (
        <span className="flex flex-col leading-none">
          <span
            className={`font-display font-bold tracking-tight text-sm sm:text-base ${
              inverted ? 'text-white' : 'text-[#2E1049] dark:text-white'
            }`}
          >
            {BRAND.name}
          </span>
        </span>
      )}
    </span>
  );
};
