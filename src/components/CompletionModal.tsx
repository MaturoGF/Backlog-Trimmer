import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Star, X } from 'lucide-react';
import { GameItem } from '../types';
import { computeGameXp, isSameLocalDay } from '../utils/gamification';
import { formatHoursLabel, getTargetHours } from '../utils/scheduler';

import { ThemeStyle } from '../utils/theme';

interface CompletionModalProps {
  game: GameItem | null;
  themeStyle?: ThemeStyle;
  onSaveRating: (gameId: string, rating: number) => void;
  onClose: () => void;
}

const CALM_EASE = [0.25, 0.1, 0.25, 1] as const;

const SPARKLE_BURST = [
  { x: -72, y: -40, delay: 0.08, size: 5, color: '#00f5d4' },
  { x: 70, y: -44, delay: 0.14, size: 6, color: '#00bbf9' },
  { x: -84, y: 12, delay: 0.2, size: 4, color: '#9b5de5' },
  { x: 84, y: 14, delay: 0.16, size: 5, color: '#f15bb5' },
  { x: -50, y: 52, delay: 0.24, size: 4, color: '#fee440' },
  { x: 54, y: 48, delay: 0.22, size: 5, color: '#00f5d4' },
];

const RATING_LABELS: Record<number, string> = {
  1: 'Deludente (1/5)',
  2: 'Così così (2/5)',
  3: 'Carino (3/5)',
  4: 'Bellissimo (4/5)',
  5: 'Capolavoro! (5/5)',
};

function formatCelebrationDate(iso?: string): string {
  const target = iso ? new Date(iso) : new Date();
  const validDate = Number.isNaN(target.getTime()) ? new Date() : target;
  const fullDate = validDate.toLocaleDateString('it-IT', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const timeStr = validDate.toLocaleTimeString('it-IT', {
    hour: '2-digit',
    minute: '2-digit',
  });
  if (isSameLocalDay(validDate.toISOString())) {
    return `Oggi · ${fullDate} (${timeStr})`;
  }
  return fullDate;
}

const PlatinumTrophyArtwork: React.FC<{ isRgb: boolean }> = ({ isRgb }) => (
  <div className="relative flex items-center justify-center w-36 h-36 mx-auto select-none">
    <div
      aria-hidden="true"
      className="absolute inset-4 rounded-full p-[1.5px] overflow-hidden opacity-80"
    >
      {isRgb ? (
        <span className="block w-full h-full rounded-full bg-[conic-gradient(from_0deg,_#00f5d4,_#00bbf9,_#9b5de5,_#f15bb5,_#fee440,_#00f5d4)] animate-[spin_5s_linear_infinite]" />
      ) : (
        <span
          className="block w-full h-full rounded-full border-2"
          style={{ borderColor: 'var(--app-accent)' }}
        />
      )}
      <span
        className="absolute inset-[1.5px] rounded-full"
        style={{ background: 'var(--app-well)' }}
      />
    </div>

    {SPARKLE_BURST.map((sp, i) => (
      <motion.span
        key={i}
        aria-hidden="true"
        initial={{ opacity: 0, scale: 0, x: 0, y: 0 }}
        animate={{
          opacity: [0, 0.9, 0],
          scale: [0.4, 1.15, 0.4],
          x: sp.x,
          y: sp.y,
        }}
        transition={{
          duration: 1.8,
          delay: sp.delay,
          ease: 'easeOut',
          repeat: Infinity,
          repeatDelay: 2.6,
        }}
        className="absolute rounded-full pointer-events-none"
        style={{
          width: sp.size,
          height: sp.size,
          backgroundColor: isRgb ? sp.color : 'var(--app-accent)',
        }}
      />
    ))}

    <motion.div
      initial={{ scale: 0.72, y: 12, opacity: 0 }}
      animate={{ scale: 1, y: [0, -4, 0], opacity: 1 }}
      transition={{
        scale: { duration: 0.3, ease: CALM_EASE },
        opacity: { duration: 0.25 },
        y: { duration: 3.6, repeat: Infinity, ease: 'easeInOut', delay: 0.35 },
      }}
      className="relative z-10"
    >
      <svg
        width="104"
        height="108"
        viewBox="0 0 108 112"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="Trofeo completamento"
      >
        <defs>
          <linearGradient id="platCup" x1="22" y1="10" x2="86" y2="76" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="32%" stopColor="#E2E8F0" />
            <stop offset="65%" stopColor="#94A3B8" />
            <stop offset="100%" stopColor="#F8FAFC" />
          </linearGradient>
          <linearGradient id="platInner" x1="30" y1="14" x2="78" y2="30" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#CBD5E1" />
            <stop offset="50%" stopColor="#1E293B" />
            <stop offset="100%" stopColor="#64748B" />
          </linearGradient>
          <linearGradient id="platTrim" x1="16" y1="20" x2="92" y2="90" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="50%" stopColor="#CBD5E1" />
            <stop offset="100%" stopColor="#94A3B8" />
          </linearGradient>
          <linearGradient id="platBase" x1="32" y1="78" x2="76" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#27272A" />
            <stop offset="50%" stopColor="#09090B" />
            <stop offset="100%" stopColor="#18181B" />
          </linearGradient>
        </defs>

        <path
          d="M28 24H18C13 24 10 28 11 34C12 43 19 50 29 52"
          stroke="url(#platTrim)"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <path
          d="M80 24H90C95 24 98 28 97 34C96 43 89 50 79 52"
          stroke="url(#platTrim)"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <path
          d="M27 16H81L77 45C75.5 58 66 67 54 67C42 67 32.5 58 31 45L27 16Z"
          fill="url(#platCup)"
          stroke="#CBD5E1"
          strokeWidth="2"
        />
        <ellipse cx="54" cy="16" rx="27" ry="5.5" fill="url(#platInner)" stroke="#E2E8F0" strokeWidth="2" />
        <path
          d="M54 29L57.7 36.8L66.2 37.9L60 43.8L61.6 52.2L54 48.1L46.4 52.2L48 43.8L41.8 37.9L50.3 36.8L54 29Z"
          fill="#FFFFFF"
          stroke="#CBD5E1"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path
          d="M49 66H59L61 79H47L49 66Z"
          fill="url(#platCup)"
          stroke="#CBD5E1"
          strokeWidth="1.5"
        />
        <ellipse cx="54" cy="79" rx="13" ry="3.5" fill="#E2E8F0" />
        <path
          d="M34 83C34 80.8 35.8 79 38 79H70C72.2 79 74 80.8 74 83L78 96C78.5 97.7 77.2 99.5 75.4 99.5H32.6C30.8 99.5 29.5 97.7 30 96L34 83Z"
          fill="url(#platBase)"
          stroke="#CBD5E1"
          strokeWidth="1.6"
        />
        <rect x="39" y="86" width="30" height="7" rx="2" fill="url(#platTrim)" />
      </svg>
    </motion.div>
  </div>
);

export const CompletionModal: React.FC<CompletionModalProps> = ({
  game,
  themeStyle = 'rgb',
  onSaveRating,
  onClose,
}) => {
  const [rating, setRating] = useState<number>(0);

  useEffect(() => {
    if (game) {
      setRating(game.rating ?? 0);
    }
  }, [game]);

  const isRgb = themeStyle === 'rgb';

  return (
    <AnimatePresence>
      {game && (
        <motion.div
          key={game.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center theme-backdrop backdrop-blur-md p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Congratulazioni, gioco completato"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 16 }}
            transition={{ duration: 0.25, ease: CALM_EASE }}
            className="w-full sm:max-w-lg glass-panel-strong hud-corners max-h-[92vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Trophy Header Stage */}
            <div className="theme-text px-5 pt-6 pb-6 relative text-center overflow-hidden">
              <div className="sm:hidden pb-3 flex justify-center">
                <div className="w-12 h-1 rgb-led-strip" />
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Chiudi"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center theme-icon-btn absolute top-3 right-3 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              <motion.h2
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.06, duration: 0.24, ease: CALM_EASE }}
                className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-wider theme-text"
              >
                Congratulazioni!
              </motion.h2>

              <div className="my-2">
                <PlatinumTrophyArtwork isRgb={isRgb} />
              </div>

              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.14, duration: 0.24, ease: CALM_EASE }}
                className="space-y-1.5"
              >
                <p className="font-display text-xs font-bold uppercase tracking-widest rgb-text">
                  Gioco completato
                </p>
                <p className="font-display text-xl sm:text-2xl font-bold uppercase tracking-wide theme-text text-balance px-2">
                  {game.title}
                </p>
                <p className="text-sm font-medium theme-text-secondary">
                  {formatCelebrationDate(game.completedAt)}
                </p>
                <p className="font-mono text-xs theme-text-muted tabular-nums pt-0.5">
                  {formatHoursLabel(getTargetHours(game))} completate · +
                  {computeGameXp({ ...game, rating })} XP
                </p>
              </motion.div>
            </div>

            {/* Star Rating Selector */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (rating > 0) {
                  onSaveRating(game.id, rating);
                } else {
                  onClose();
                }
              }}
              className="p-5 sm:p-6 space-y-5 border-t theme-border"
            >
              <div className="text-center space-y-2.5">
                <p className="font-display text-sm font-bold uppercase tracking-wider theme-text">
                  Che voto dai a questo gioco?
                </p>

                <div className="flex items-center justify-center gap-2">
                  {[1, 2, 3, 4, 5].map((star) => {
                    const active = star <= rating;
                    return (
                      <motion.button
                        key={star}
                        type="button"
                        whileTap={{ scale: 0.9 }}
                        onClick={() => setRating(star)}
                        aria-label={`Vota ${star} su 5 stelle`}
                        aria-pressed={active}
                        className={`min-h-[48px] min-w-[48px] theme-radius-control border flex items-center justify-center transition-colors cursor-pointer ${
                          active
                            ? 'bg-amber-400/15 border-amber-400/70 text-amber-400'
                            : 'glass-well theme-text-muted hover:text-amber-400'
                        }`}
                      >
                        <Star
                          className="w-7 h-7"
                          fill={active ? 'currentColor' : 'none'}
                          strokeWidth={1.7}
                        />
                      </motion.button>
                    );
                  })}
                </div>

                <p className="text-[13px] font-medium theme-text-secondary min-h-[18px]">
                  {rating > 0 ? RATING_LABELS[rating] : 'Tocca le stelline per votare (+25 XP)'}
                </p>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[48px] px-4 py-2.5 glass-btn-soft text-xs sm:text-sm font-bold uppercase tracking-wider cursor-pointer"
                >
                  Chiudi
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[48px] px-4 py-2.5 glass-btn-primary text-xs sm:text-sm font-bold uppercase tracking-wider cursor-pointer"
                >
                  {rating > 0 ? 'Salva voto e archivia' : 'Archivia senza voto'}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
