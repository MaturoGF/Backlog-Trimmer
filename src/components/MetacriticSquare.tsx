import React from 'react';

interface MetacriticSquareProps {
  score: number;
  size?: 'xs' | 'sm';
  showLabel?: boolean;
  labelClassName?: string;
}

export const MetacriticSquare: React.FC<MetacriticSquareProps> = ({
  score,
  size = 'sm',
  showLabel = true,
  labelClassName = 'font-mono font-bold theme-text-secondary',
}) => {
  const rounded = Math.max(0, Math.min(100, Math.round(score)));

  // Official Metacritic thresholds: >=75 Green, 50-74 Yellow, <50 Red
  const toneClass =
    rounded >= 75
      ? 'bg-[#66cc33] text-zinc-950 border-[#4ba320]/70'
      : rounded >= 50
        ? 'bg-[#ffcc33] text-zinc-950 border-[#d4a017]/70'
        : 'bg-[#dc2626] text-white border-[#991b1b]/70';

  const boxClass =
    size === 'xs'
      ? 'min-w-[20px] h-5 px-1 text-[10px]'
      : 'min-w-[24px] h-6 px-1 text-[11px]';

  const labelSizeClass = size === 'xs' ? 'text-[10px]' : 'text-xs';

  return (
    <span
      className="inline-flex items-center gap-1 shrink-0 align-middle"
      title={`Metacritic ${rounded}/100`}
      aria-label={`Metacritic ${rounded} su 100`}
    >
      {showLabel && (
        <span className={`${labelSizeClass} ${labelClassName}`}>MC</span>
      )}
      <span
        className={`inline-flex items-center justify-center rounded-[4px] border font-mono font-extrabold tabular-nums leading-none shadow-sm ${boxClass} ${toneClass}`}
      >
        {rounded}
      </span>
    </span>
  );
};
