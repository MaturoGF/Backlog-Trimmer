import React, { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CheckSquare, RotateCcw, Square, Trash2, X } from 'lucide-react';
import {
  GamingControllerIcon,
  GamingPlayTriggerIcon,
  GamingPlusIcon,
  GamingQuestDoneIcon,
  GamingRadarSearchIcon,
} from './GamingIcons';
import { GameItem, GamePriority } from '../types';
import {
  computeSessionBreakdown,
  formatHoursShort,
  getRemainingHours,
  getTargetHours,
} from '../utils/scheduler';

interface BacklogViewProps {
  games: GameItem[];
  acceptedGameIds: string[];
  preferredSessionHours: number;
  onStartPlaying: (id: string) => void;
  onStopPlaying: (id: string) => void;
  onFocusPlaying: (id: string) => void;
  onUpdateGame: (id: string, patch: Partial<GameItem>) => void;
  onBatchUpdateGames: (updates: Record<string, Partial<GameItem>>) => void;
  onDeleteGame: (id: string) => void;
  onDeleteGames?: (ids: string[], onConfirmed?: () => void) => void;
  onRestoreDemo: () => void;
  onOpenAddSheet: () => void;
}

const CALM_EASE = [0.25, 0.1, 0.25, 1] as const;

export const BacklogView: React.FC<BacklogViewProps> = ({
  games,
  acceptedGameIds,
  preferredSessionHours,
  onStartPlaying,
  onStopPlaying,
  onFocusPlaying,
  onUpdateGame,
  onBatchUpdateGames,
  onDeleteGame,
  onDeleteGames,
  onRestoreDemo,
  onOpenAddSheet,
}) => {
  const [filter, setFilter] = useState<'active' | 'playing' | 'completed' | 'all'>('active');
  const [priorityFilter, setPriorityFilter] = useState<'all' | GamePriority>('all');
  const [search, setSearch] = useState('');
  const [isSelecting, setIsSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const longPressTimerRef = useRef<number | null>(null);
  const pressStartRef = useRef<{ x: number; y: number } | null>(null);
  const justLongPressedIdRef = useRef<string | null>(null);

  const acceptedSet = useMemo(() => new Set(acceptedGameIds), [acceptedGameIds]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return games.filter((g) => {
      const isDone = g.status === 'completed' || getRemainingHours(g) <= 0;
      const isPlayingNow = !isDone && (acceptedSet.has(g.id) || g.status === 'playing');
      if (filter === 'active' && isDone) return false;
      if (filter === 'playing' && !isPlayingNow) return false;
      if (filter === 'completed' && !isDone) return false;
      if (priorityFilter !== 'all' && g.priority !== priorityFilter) return false;
      if (q && !g.title.toLowerCase().includes(q) && !g.platform.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [games, filter, priorityFilter, search, acceptedSet]);

  const activeCount = games.filter((g) => g.status !== 'completed' && getRemainingHours(g) > 0).length;
  const playingCount = games.filter(
    (g) =>
      g.status !== 'completed' &&
      getRemainingHours(g) > 0 &&
      (acceptedSet.has(g.id) || g.status === 'playing')
  ).length;
  const completedCount = games.length - activeCount;

  const cyclePriority = (p: GamePriority): GamePriority =>
    p === 'alta' ? 'media' : p === 'media' ? 'bassa' : 'alta';

  const toggleSelectMode = () => {
    setIsSelecting((prev) => {
      if (prev) setSelectedIds([]);
      return !prev;
    });
  };

  const toggleGameSelection = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleCompleteSelected = () => {
    if (selectedIds.length === 0) return;
    const now = new Date().toISOString();
    const patchMap: Record<string, Partial<GameItem>> = {};
    for (const id of selectedIds) {
      const game = games.find((g) => g.id === id);
      if (!game) continue;
      patchMap[id] = {
        status: 'completed',
        playedHours: getTargetHours(game),
        completedAt: game.completedAt ?? now,
      };
    }
    onBatchUpdateGames(patchMap);
    setSelectedIds([]);
    setIsSelecting(false);
  };

  const handleDeleteSelected = () => {
    if (selectedIds.length === 0) return;
    if (onDeleteGames) {
      onDeleteGames(selectedIds, () => {
        setSelectedIds([]);
        setIsSelecting(false);
      });
      return;
    }
    for (const id of selectedIds) {
      onDeleteGame(id);
    }
    setSelectedIds([]);
    setIsSelecting(false);
  };

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    pressStartRef.current = null;
  };

  const handleRowPointerDown = (e: React.PointerEvent, gameId: string) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if ((e.target as HTMLElement).closest('button, input, a')) return;
    clearLongPress();
    pressStartRef.current = { x: e.clientX, y: e.clientY };
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      pressStartRef.current = null;
      justLongPressedIdRef.current = gameId;
      setIsSelecting(true);
      setSelectedIds((prev) => (prev.includes(gameId) ? prev : [...prev, gameId]));
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(18);
      }
    }, 450);
  };

  const handleRowPointerMove = (e: React.PointerEvent) => {
    if (!pressStartRef.current) return;
    const dx = e.clientX - pressStartRef.current.x;
    const dy = e.clientY - pressStartRef.current.y;
    if (Math.hypot(dx, dy) > 10) {
      clearLongPress();
    }
  };

  const handleRowClick = (e: React.MouseEvent, gameId: string) => {
    if (justLongPressedIdRef.current === gameId) {
      justLongPressedIdRef.current = null;
      return;
    }
    if (!isSelecting) return;
    if ((e.target as HTMLElement).closest('button, input, a')) return;
    toggleGameSelection(gameId);
  };

  return (
    <div className="space-y-4">
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: CALM_EASE }}
        className="glass-panel hud-corners p-4 sm:p-6 space-y-4"
      >
        <div className="flex flex-col items-center text-center gap-3">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold uppercase tracking-wide theme-text text-center">
              Libreria Backlog
            </h2>
            <p className="text-[13px] font-medium theme-text-muted mt-0.5 text-center">
              {activeCount} attivi · {playingCount} in sessione · {completedCount} finiti
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {games.length > 0 && (
              <button
                type="button"
                onClick={toggleSelectMode}
                className={`min-h-[42px] px-3.5 py-1.5 font-display text-xs font-bold uppercase tracking-wider transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer theme-radius-control ${
                  isSelecting
                    ? 'rgb-active-chip'
                    : 'glass-btn-soft theme-text-secondary'
                }`}
              >
                {isSelecting ? (
                  <>
                    <X className="w-3.5 h-3.5" />
                    <span>Chiudi</span>
                  </>
                ) : (
                  <>
                    <CheckSquare className="w-3.5 h-3.5" />
                    <span>Seleziona</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={onOpenAddSheet}
              className="min-h-[42px] px-4 py-1.5 glass-btn-primary text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <GamingPlusIcon className="w-4 h-4" />
              Aggiungi
            </button>
          </div>
        </div>

        <div className="flex flex-col items-center gap-2.5">
          <div className="relative w-full">
            <GamingRadarSearchIcon className="w-4 h-4 theme-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cerca titolo..."
              className="w-full min-h-[44px] pl-10 pr-3 py-2 theme-input text-sm font-medium"
            />
          </div>

          <div className="inline-flex flex-wrap items-center justify-center p-1 glass-well max-w-full gap-0.5">
            {[
              { id: 'active' as const, label: `Attivi (${activeCount})` },
              { id: 'playing' as const, label: `In corso (${playingCount})` },
              { id: 'completed' as const, label: `Finiti (${completedCount})` },
              { id: 'all' as const, label: 'Tutti' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilter(t.id)}
                className={`min-h-[36px] px-2.5 py-1.5 theme-radius-small font-display text-xs font-bold uppercase tracking-wide transition-colors whitespace-nowrap cursor-pointer ${
                  filter === t.id
                    ? 'rgb-active-chip'
                    : 'theme-text-muted hover:theme-text'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Priority Filter Bar */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span className="font-display text-xs font-bold uppercase tracking-wider theme-text-muted">
            Priorità:
          </span>
          <div
            className="inline-flex flex-wrap items-center justify-center p-1 glass-well gap-0.5"
            role="group"
            aria-label="Filtra per priorità"
          >
            {(
              [
                { id: 'all', label: 'Tutte' },
                { id: 'alta', label: 'Alta' },
                { id: 'media', label: 'Media' },
                { id: 'bassa', label: 'Bassa' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPriorityFilter(p.id)}
                className={`min-h-[36px] px-3 py-1 theme-radius-small font-display text-xs font-bold uppercase tracking-wide transition-colors whitespace-nowrap cursor-pointer ${
                  priorityFilter === p.id
                    ? 'rgb-active-chip'
                    : 'theme-text-muted hover:theme-text'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {!isSelecting && filtered.length > 0 && (
          <p className="text-xs theme-text-muted text-center">
            Tieni premuto su un gioco per selezionare più elementi.
          </p>
        )}

        <AnimatePresence>
          {isSelecting && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: CALM_EASE }}
              className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-2.5 p-3 glass-well text-center"
            >
              <div className="flex items-center justify-center gap-2.5">
                <span className="font-display text-xs font-bold uppercase tracking-wider rgb-text">
                  {selectedIds.length} selezionati
                </span>
                {filtered.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const visibleIds = filtered.map((g) => g.id);
                      const allSelected = visibleIds.every((id) => selectedIds.includes(id));
                      setSelectedIds(allSelected ? [] : visibleIds);
                    }}
                    className="text-xs font-semibold theme-text-secondary hover:theme-text underline underline-offset-2 cursor-pointer"
                  >
                    {filtered.every((g) => selectedIds.includes(g.id))
                      ? 'Deseleziona tutti'
                      : 'Seleziona tutti'}
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={selectedIds.length === 0}
                  onClick={handleCompleteSelected}
                  className="min-h-[36px] px-3 py-1 glass-btn-primary text-xs font-bold uppercase tracking-wider disabled:opacity-35 cursor-pointer"
                >
                  Completa
                </button>
                <button
                  type="button"
                  disabled={selectedIds.length === 0}
                  onClick={handleDeleteSelected}
                  className="min-h-[36px] px-3 py-1 glass-btn-soft font-display text-xs font-bold uppercase tracking-wider hover:text-rose-500 disabled:opacity-35 cursor-pointer"
                >
                  Elimina
                </button>
                <button
                  type="button"
                  onClick={toggleSelectMode}
                  className="min-h-[36px] px-3 py-1 glass-btn-soft text-xs font-bold uppercase tracking-wider cursor-pointer"
                >
                  Chiudi
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.section>

      {games.length === 0 ? (
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: 0.04, ease: CALM_EASE }}
          className="glass-panel p-8 text-center space-y-3"
        >
          <p className="font-display text-lg font-bold uppercase tracking-wide theme-text">
            Backlog vuoto
          </p>
          <p className="text-sm theme-text-muted max-w-md mx-auto">
            Aggiungi un gioco per iniziare a organizzare la tua libreria.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={onOpenAddSheet}
              className="min-h-[46px] px-5 py-2 glass-btn-primary text-xs font-bold uppercase tracking-wider cursor-pointer"
            >
              Aggiungi gioco
            </button>
            <button
              type="button"
              onClick={onRestoreDemo}
              className="min-h-[46px] px-4 py-2 glass-btn-soft text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Carica 10 giochi esempio
            </button>
          </div>
        </motion.section>
      ) : filtered.length === 0 ? (
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: CALM_EASE }}
          className="glass-panel p-8 text-center text-sm theme-text-muted"
        >
          Nessun gioco trovato.
        </motion.section>
      ) : (
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: 0.04, ease: CALM_EASE }}
          className="glass-panel theme-divide overflow-hidden"
        >
          {filtered.map((g, idx) => {
            const isDone = g.status === 'completed' || getRemainingHours(g) <= 0;
            const isInSession = !isDone && (acceptedSet.has(g.id) || g.status === 'playing');
            const targetH = getTargetHours(g);
            const rem = getRemainingHours(g);
            const bd = computeSessionBreakdown(rem, preferredSessionHours);
            const isSelected = selectedIds.includes(g.id);

            return (
              <motion.div
                key={g.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, delay: Math.min(idx * 0.02, 0.18), ease: CALM_EASE }}
                onPointerDown={(e) => handleRowPointerDown(e, g.id)}
                onPointerMove={handleRowPointerMove}
                onPointerUp={clearLongPress}
                onPointerCancel={clearLongPress}
                onPointerLeave={clearLongPress}
                onClick={(e) => handleRowClick(e, g.id)}
                onContextMenu={(e) => {
                  if (!isSelecting) e.preventDefault();
                }}
                className={`relative p-4 sm:px-6 space-y-3 text-center transition-colors duration-150 select-none ${
                  isSelecting ? 'cursor-pointer' : ''
                } ${
                  isSelecting && isSelected ? 'theme-row-selected' : 'theme-row-hover'
                }`}
              >
                {!isSelecting && (
                  <button
                    type="button"
                    onClick={() => onDeleteGame(g.id)}
                    aria-label={`Elimina ${g.title}`}
                    className="absolute top-3.5 right-3.5 min-h-[38px] min-w-[38px] flex items-center justify-center theme-icon-btn hover:text-rose-500 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}

                <div className="flex flex-col items-center justify-center">
                  <div className={`w-full min-w-0 ${!isSelecting ? 'px-10' : ''}`}>
                    <div className="flex items-center justify-center gap-2.5">
                      {isSelecting && (
                        <button
                          type="button"
                          onClick={() => toggleGameSelection(g.id)}
                          aria-label={isSelected ? `Deseleziona ${g.title}` : `Seleziona ${g.title}`}
                          className={`min-h-[34px] min-w-[34px] w-8 h-8 theme-radius-small flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                            isSelected
                              ? 'rgb-active-chip'
                              : 'glass-well theme-text-muted'
                          }`}
                        >
                          {isSelected ? (
                            <GamingQuestDoneIcon className="w-4 h-4" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                      )}
                      <h3
                        className={`font-display text-base sm:text-lg font-bold uppercase tracking-wide truncate text-center ${
                          isDone ? 'line-through theme-text-muted' : 'theme-text'
                        }`}
                      >
                        {g.title}
                      </h3>
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-[13px] theme-text-muted mt-1">
                      <button
                        type="button"
                        onClick={() => onUpdateGame(g.id, { priority: cyclePriority(g.priority) })}
                        className="font-semibold theme-text-secondary underline decoration-dotted underline-offset-2 hover:theme-accent cursor-pointer"
                      >
                        Priorità {g.priority}
                      </button>
                      {typeof g.metacriticScore === 'number' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-xs font-bold theme-text-secondary">
                            MC {g.metacriticScore}
                          </span>
                        </>
                      )}
                      {!isDone && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold rgb-text">
                            {g.playedHours > 0
                              ? `${formatHoursShort(g.playedHours)} / ${formatHoursShort(
                                  targetH
                                )} (${formatHoursShort(rem)} rimaste)`
                              : bd.exactLabel}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Bottom Bar: Duration Mode Toggle + Gioca / In sessione action */}
                <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-2.5">
                  <div className="inline-flex flex-wrap items-center justify-center p-0.5 glass-well gap-0.5">
                    <button
                      type="button"
                      onClick={() => onUpdateGame(g.id, { durationMode: 'main' })}
                      className={`min-h-[32px] px-2.5 py-1 theme-radius-small font-display text-[11px] font-bold uppercase tracking-wide transition-colors whitespace-nowrap cursor-pointer ${
                        g.durationMode === 'main'
                          ? 'rgb-active-chip'
                          : 'theme-text-muted hover:theme-text'
                      }`}
                    >
                      Main {formatHoursShort(g.mainHours)}
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateGame(g.id, { durationMode: 'extra' })}
                      className={`min-h-[32px] px-2.5 py-1 theme-radius-small font-display text-[11px] font-bold uppercase tracking-wide transition-colors whitespace-nowrap cursor-pointer ${
                        g.durationMode === 'extra'
                          ? 'rgb-active-chip'
                          : 'theme-text-muted hover:theme-text'
                      }`}
                    >
                      +Extra {formatHoursShort(g.extraHours)}
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateGame(g.id, { durationMode: 'completionist' })}
                      className={`min-h-[32px] px-2.5 py-1 theme-radius-small font-display text-[11px] font-bold uppercase tracking-wide transition-colors whitespace-nowrap cursor-pointer ${
                        g.durationMode === 'completionist'
                          ? 'rgb-active-chip'
                          : 'theme-text-muted hover:theme-text'
                      }`}
                    >
                      100% {formatHoursShort(g.completionistHours ?? g.extraHours)}
                    </button>
                  </div>

                  {!isSelecting && (
                    <div className="flex items-center justify-center gap-1.5 shrink-0">
                      {!isDone ? (
                        isInSession ? (
                          <div className="inline-flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => onFocusPlaying(g.id)}
                              className="min-h-[38px] px-3 py-1.5 rgb-active-chip theme-radius-control font-display text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
                              title="Apri nella schermata Adesso"
                            >
                              <GamingControllerIcon className="w-3.5 h-3.5" />
                              <span>In sessione</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onStopPlaying(g.id)}
                              aria-label={`Togli ${g.title} da in sessione`}
                              title="Togli da in sessione"
                              className="min-h-[38px] min-w-[36px] flex items-center justify-center glass-btn-soft cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onStartPlaying(g.id)}
                            aria-label={`Gioca ${g.title}`}
                            className="min-h-[38px] px-3.5 py-1.5 glass-btn-primary text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <GamingPlayTriggerIcon className="w-3.5 h-3.5" />
                            <span>Gioca</span>
                          </button>
                        )
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateGame(g.id, { status: 'backlog', playedHours: 0 })
                          }
                          className="min-h-[38px] px-3 py-1.5 glass-btn-soft font-display text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Riapri</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </motion.div>
            );
          })}
        </motion.section>
      )}
    </div>
  );
};
