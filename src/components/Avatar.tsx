import React, { useState } from 'react';
import { safeUrl } from '../lib/constants';

interface AvatarProps {
  src?: string | null;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  verified?: boolean;
  tier?: 'free' | 'premium' | 'vip';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'h-7 w-7 text-[11px]',
  sm: 'h-9 w-9 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-16 w-16 text-lg',
  xl: 'h-24 w-24 text-2xl',
};

export const Avatar: React.FC<AvatarProps> = ({ src, name, size = 'md', tier, className = '' }) => {
  const [failed, setFailed] = useState(false);
  const validSrc = !failed ? safeUrl(src) : undefined;
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'N';

  const ringClass =
    tier === 'vip'
      ? 'ring-2 ring-[#D4AF37] ring-offset-2 ring-offset-white dark:ring-offset-[#1B1522]'
      : tier === 'premium'
      ? 'ring-2 ring-[#581C87] dark:ring-[#F9A8D4] ring-offset-2 ring-offset-white dark:ring-offset-[#1B1522]'
      : '';

  if (validSrc) {
    return (
      <img
        src={validSrc}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${SIZE_CLASSES[size]} rounded-full object-cover shrink-0 bg-[#F3ECF8] dark:bg-[#2A1F36] ${ringClass} ${className}`}
      />
    );
  }

  return (
    <div
      aria-label={name}
      className={`${SIZE_CLASSES[size]} rounded-full shrink-0 flex items-center justify-center font-display font-semibold bg-[#2E1049] text-[#D4AF37] select-none ${ringClass} ${className}`}
    >
      {initials}
    </div>
  );
};
