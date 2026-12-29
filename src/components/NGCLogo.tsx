import React from 'react';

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
        <rect width="64" height="64" rx="14" fill="#092B23" />
        <rect x="3" y="3" width="58" height="58" rx="11.5" stroke="#D4AF37" strokeOpacity="0.45" strokeWidth="1.5" />
        <path d="M14 43V21h6l9.5 14V21h5.5v22h-6L19.5 29v14H14z" fill="#FFFFFF" />
        <circle cx="44" cy="32" r="7.5" stroke="#087443" strokeWidth="3.5" />
        <path d="M44 32h6.5v5.5C49 39.2 46.7 40 44 40" stroke="#D4AF37" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M14 49h36" stroke="#D4AF37" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
      {!compact && (
        <span
          className={`font-display font-bold tracking-tight text-base ${
            inverted ? 'text-white' : 'text-[#092B23] dark:text-white'
          }`}
        >
          NAIJA GUYS CONNECT
        </span>
      )}
    </span>
  );
};
