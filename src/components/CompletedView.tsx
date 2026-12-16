import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Trash2 } from 'lucide-react';
import {
  GamingQuestDoneIcon,
  GamingRadarSearchIcon,
  GamingRankStarIcon,
  GamingStreakFlameIcon,
  GamingTrophyIcon,
} from './GamingIcons';
import { GameCoverArt } from './GameCoverArt';
import { GameDetailsModal } from './GameDetailsModal';
import { MetacriticSquare } from './MetacriticSquare';
import { GameItem } from '../types';
import {
  computeGameXp,
  computePlayerGamification,
  formatCompletionDateLabel,
  isSameLocalDay,
} from '../utils/gamification';
import { formatHoursLabel, formatHoursShort, getTargetHours } from '../utils/scheduler';

interface CompletedViewProps {
  games: GameItem[];
  onSaveRating: (id: string, rating: number) => void;
  onUpdateGame: (id: string, patch: Partial<GameItem>) => void;
  onStartPlaying: (id: string) => void;
  onFocusPlaying: (id: string) => void;
  onDropGame: (id: string) => void;
  onReopenGame: (id: string) => void;
  onDeleteGame: (id: string) => void;
}

const CALM_EASE = [0.25, 0.1, 0.25, 1] as const;

export const CompletedView: React.FC<CompletedViewProps> = ({
  games,
  onSaveRating,
  onUpdateGame,
  onStartPlaying,
  onFocusPlaying,
  onDropGame,
  onReopenGame,
  onDeleteGame,
}) => {
  const [search, setSearch] = useState('');
  const [selectedGameId, setSelectedGameId] = useState<string | null>(null);

  const allCompletedGames = useMemo(
    () =>
      games
        .filter((g) => g.status === 'completed')
        .sort((a, b) => {
          const ta = a.completedAt ? new Date(a.completedAt).getTime() : 0;
          const tb = b.completedAt ? new Date(b.completedAt).getTime() : 0;
          return tb - ta;
        }),
    [games]
  );

  const filteredCompleted = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allCompletedGames;
    return allCompletedGames.filter((g) => g.title.toLowerCase().includes(q));
  }, [allCompletedGames, search]);

  const selectedGame = useMemo(
    () => (selectedGameId ? games.find((g) => g.id === selectedGameId) ?? null : null),
    [games, selectedGameId]
  );

  const stats = useMemo(
    () => computePlayerGamification(allCompletedGames),
    [allCompletedGames]
  );

  return (
    <div className="space-y-4">
      {/* Player Gamification Hero */}
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: CALM_EASE }}
        className="glass-panel-strong hud-corners p-5 sm:p-6 space-y-5 text-center"
      >
        <div className="flex flex-col items-center text-center gap-2">
          <p className="font-display text-xs font-bold uppercase tracking-widest rgb-text">
            Profilo giocatore
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-wide theme-text">
            Livello {stats.level} · <span className="rgb-text">{stats.rankTitle}</span>
          </h2>
          <div className="inline-flex items-baseline justify-center gap-1.5 pt-0.5">
            <span className="font-display text-2xl sm:text-3xl font-bold tabular-nums rgb-text">
              {stats.totalXp}
            </span>
            <span className="font-display text-xs font-bold uppercase tracking-wider theme-text-muted">
              XP totali
            </span>
          </div>
          <p className="text-[13px] theme-text-muted max-w-md mx-auto leading-relaxed">
            Ogni gioco completato vale +100 XP base, +10 XP/ora e +25 XP se lo voti.
          </p>
        </div>

        {/* XP Level Progress Bar */}
        <div className="space-y-2 max-w-md mx-auto">
          <div className="flex items-center justify-center gap-2 flex-wrap text-xs font-mono tabular-nums">
            <span className="font-bold uppercase tracking-wider theme-text-secondary">
              Progresso livello {stats.level + 1}
            </span>
            <span className="theme-text-muted" aria-hidden="true">
              ·
            </span>
            <span className="font-bold rgb-text">
              {stats.xpIntoLevel} / {stats.xpForNextLevel} XP
            </span>
          </div>
          <div className="h-2.5 w-full theme-track overflow-hidden">
            <motion.div
              initial={false}
              animate={{ width: `${stats.levelProgressPct}%` }}
              transition={{ duration: 0.4, ease: CALM_EASE }}
              className="h-full rgb-led-bar"
            />
          </div>
        </div>

        {/* 3 Clean Gamification Stats */}
        <div className="grid grid-cols-3 gap-3 pt-3.5 border-t theme-border text-center">
          <div>
            <div className="font-display text-xl sm:text-2xl font-bold tabular-nums theme-text">
              {stats.completedCount}
            </div>
            <div className="font-display text-[11px] font-semibold uppercase tracking-wider theme-text-muted">
              Giochi finiti
            </div>
          </div>
          <div className="border-l theme-border pl-2">
            <div className="font-display text-xl sm:text-2xl font-bold tabular-nums rgb-text">
              {formatHoursShort(stats.totalHoursCleared)}
            </div>
            <div className="font-display text-[11px] font-semibold uppercase tracking-wider theme-text-muted">
              Ore completate
            </div>
          </div>
          <div className="border-l theme-border pl-2">
            <div className="font-display text-xl sm:text-2xl font-bold tabular-nums theme-text">
              {stats.averageRating !== null ? `${stats.averageRating}/5` : '—'}
            </div>
            <div className="font-display text-[11px] font-semibold uppercase tracking-wider theme-text-muted">
              Media voto
            </div>
          </div>
        </div>
      </motion.section>

      {/* Today's Completion Highlight */}
      {stats.todayGames.length > 0 && (
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: 0.04, ease: CALM_EASE }}
          className="glass-panel-strong p-4 sm:p-5 flex flex-col items-center text-center gap-2"
        >
          <div className="w-10 h-10 theme-radius-small rgb-active-chip flex items-center justify-center shrink-0">
            <GamingQuestDoneIcon className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center justify-center gap-2 flex-wrap">
              <p className="font-display text-sm font-bold uppercase tracking-wide theme-text">
                {stats.todayGames.length === 1
                  ? 'Oggi hai completato 1 gioco'
                  : `Oggi hai completato ${stats.todayGames.length} giochi`}
              </p>
              <span className="font-mono tabular-nums text-xs font-bold rgb-text inline-flex items-center gap-1 shrink-0">
                <GamingStreakFlameIcon className="w-3.5 h-3.5 text-pink-500" />+{stats.todayXp} XP oggi
              </span>
            </div>
            <p className="text-[13px] theme-text-secondary leading-relaxed max-w-md mx-auto">
              {stats.todayGames.map((g) => g.title).join(', ')} ·{' '}
              {formatHoursLabel(
                stats.todayGames.reduce((sum, g) => sum + getTargetHours(g), 0)
              )}{' '}
              completate oggi.
            </p>
          </div>
        </motion.section>
      )}

      {/* Search Bar */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, delay: 0.06, ease: CALM_EASE }}
        className="relative"
      >
        <GamingRadarSearchIcon className="w-4 h-4 theme-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cerca nei giochi completati..."
          className="w-full min-h-[46px] pl-10 pr-4 py-2 glass-panel text-sm font-medium theme-text placeholder:text-[var(--app-text-muted)] focus:outline-none transition-colors"
        />
      </motion.div>

      {/* Archive List */}
      {filteredCompleted.length === 0 ? (
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: 0.08, ease: CALM_EASE }}
          className="glass-panel p-8 text-center space-y-2"
        >
          <div className="w-12 h-12 glass-well theme-accent flex items-center justify-center mx-auto mb-2">
            <GamingTrophyIcon className="w-5 h-5" />
          </div>
          <p className="font-display text-lg font-bold uppercase tracking-wide theme-text">
            {search.trim() ? 'Nessun gioco completato trovato' : 'Nessun gioco completato ancora'}
          </p>
          <p className="text-sm theme-text-muted max-w-md mx-auto">
            Quando completi un gioco guadagni subito XP per salire di livello e puoi assegnare la
            tua valutazione in stelline.
          </p>
        </motion.section>
      ) : (
        <section className="space-y-3">
          {filteredCompleted.map((g, idx) => {
            const targetH = getTargetHours(g);
            const finishedToday = isSameLocalDay(g.completedAt);
            const currentRating = g.rating ?? 0;
            const earnedXp = computeGameXp(g);

            return (
              <motion.article
                key={g.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, delay: Math.min(idx * 0.03, 0.18), ease: CALM_EASE }}
                onClick={() => setSelectedGameId(g.id)}
                className={`relative p-4 sm:p-5 space-y-3 text-center cursor-pointer transition-colors ${
                  finishedToday ? 'glass-panel-strong' : 'glass-panel theme-row-hover'
                }`}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteGame(g.id);
                  }}
                  aria-label={`Elimina ${g.title}`}
                  className="absolute top-3.5 right-3.5 min-h-[38px] min-w-[38px] flex items-center justify-center theme-icon-btn hover:text-rose-500 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>

                <div className="flex items-center gap-3.5 sm:gap-4 text-left pr-9">
                  <GameCoverArt
                    game={g}
                    variant="completed"
                    className="w-14 sm:w-16 shadow-md"
                  />

                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <h3 className="font-display text-base sm:text-lg font-bold uppercase tracking-wide theme-text leading-snug line-clamp-2">
                        {g.title}
                      </h3>
                      {g.releaseYear && (
                        <span className="font-mono text-xs tabular-nums theme-text-muted shrink-0">
                          ({g.releaseYear})
                        </span>
                      )}
                    </div>

                    <p className="text-xs font-medium theme-text-muted truncate">
                      {g.platform || 'Console / PC'}
                    </p>

                    <div className="text-[13px] theme-text-muted flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span
                        className={
                          finishedToday
                            ? 'rgb-text font-semibold'
                            : 'theme-text-secondary font-medium'
                        }
                      >
                        {formatCompletionDateLabel(g.completedAt)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums theme-text-secondary">
                        {formatHoursShort(targetH)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums font-bold rgb-text">
                        +{earnedXp} XP
                      </span>
                      {typeof g.metacriticScore === 'number' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <MetacriticSquare score={g.metacriticScore} size="xs" />
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Interactive Star Rating */}
                <div className="pt-2.5 border-t theme-border flex flex-col items-center justify-center gap-2">
                  <span className="font-display text-xs font-semibold uppercase tracking-wider theme-text-secondary text-center">
                    {currentRating > 0 ? `Voto: ${currentRating}/5` : 'Dai un voto (+25 XP)'}
                  </span>
                  <div className="flex items-center justify-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => {
                      const active = star <= currentRating;
                      return (
                        <motion.button
                          key={star}
                          type="button"
                          whileTap={{ scale: 0.9 }}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSaveRating(g.id, star);
                          }}
                          aria-label={`Vota ${g.title} ${star} stelle`}
                          className={`min-h-[38px] min-w-[38px] theme-radius-small flex items-center justify-center transition-colors cursor-pointer ${
                            active
                              ? 'text-amber-400 bg-amber-400/15'
                              : 'theme-text-muted hover:text-amber-400 theme-row-hover'
                          }`}
                        >
                          <GamingRankStarIcon className="w-5 h-5" filled={active} />
                        </motion.button>
                      );
                    })}
                  </div>
                </div>
              </motion.article>
            );
          })}
        </section>
      )}

      <GameDetailsModal
        game={selectedGame}
        isInSession={false}
        onClose={() => setSelectedGameId(null)}
        onUpdateGame={onUpdateGame}
        onStartPlaying={onStartPlaying}
        onFocusPlaying={onFocusPlaying}
        onDropGame={onDropGame}
        onReopenGame={onReopenGame}
        onDeleteGame={onDeleteGame}
      />
    </div>
  );
};
