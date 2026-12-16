import React, { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CheckSquare, RotateCcw, SlidersHorizontal, Square, Trash2, X } from 'lucide-react';
import {
  GamingPlusIcon,
  GamingQuestDoneIcon,
  GamingRadarSearchIcon,
} from './GamingIcons';
import { MetacriticSquare } from './MetacriticSquare';
import { GameCoverArt } from './GameCoverArt';
import { GameDetailsModal } from './GameDetailsModal';
import { FilterSortModal } from './FilterSortModal';
import { GameItem, GamePriority } from '../types';
import {
  BacklogStatusFilter,
  GameListSort,
  SORT_LABEL_MAP,
  sortGameList,
} from '../utils/gameSort';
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
  onMarkCompleted: (id: string) => void;
  onReopenGame: (id: string) => void;
  onDeleteGame: (id: string) => void;
  onDeleteGames?: (ids: string[], onConfirmed?: () => void) => void;
  onDropGame?: (id: string) => void;
  onMoveToCollection?: (id: string) => void;
  onRestoreDemo: () => void;
  onOpenAddSheet: () => void;
}

const CALM_EASE = [0.25, 0.1, 0.25, 1] as const;

const DURATION_MODE_LABEL: Record<GameItem['durationMode'], string> = {
  main: 'Main',
  extra: '+Extra',
  completionist: '100%',
};

const STATUS_LABEL: Record<BacklogStatusFilter, string> = {
  active: 'Attivi',
  playing: 'In corso',
  completed: 'Finiti',
  all: 'Tutti',
};

export const BacklogView: React.FC<BacklogViewProps> = ({
  games,
  acceptedGameIds,
  preferredSessionHours,
  onStartPlaying,
  onStopPlaying,
  onFocusPlaying,
  onUpdateGame,
  onBatchUpdateGames,
  onMarkCompleted,
  onReopenGame,
  onDeleteGame,
  onDeleteGames,
  onDropGame,
  onMoveToCollection,
  onRestoreDemo,
  onOpenAddSheet,
}) => {
  const [filter, setFilter] = useState<BacklogStatusFilter>('active');
  const [priorityFilter, setPriorityFilter] = useState<'all' | GamePriority>('all');
  const [sortBy, setSortBy] = useState<GameListSort>('default');
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [isSelecting, setIsSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedGameId, setSelectedGameId] = useState<string | null>(null);

  const longPressTimerRef = useRef<number | null>(null);
  const pressStartRef = useRef<{ x: number; y: number } | null>(null);
  const justLongPressedIdRef = useRef<string | null>(null);

  const acceptedSet = useMemo(() => new Set(acceptedGameIds), [acceptedGameIds]);

  const backlogGames = useMemo(
    () => games.filter((g) => g.status !== 'collection'),
    [games]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = backlogGames.filter((g) => {
      const isDropped = g.status === 'dropped';
      const isDone = g.status === 'completed' || (!isDropped && getRemainingHours(g) <= 0);
      const isPlayingNow = !isDone && !isDropped && (acceptedSet.has(g.id) || g.status === 'playing');
      if (filter === 'active' && (isDone || isDropped)) return false;
      if (filter === 'playing' && !isPlayingNow) return false;
      if (filter === 'completed' && !isDone) return false;
      if (priorityFilter !== 'all' && g.priority !== priorityFilter) return false;
      if (q && !g.title.toLowerCase().includes(q) && !g.platform.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
    return sortGameList(list, sortBy);
  }, [backlogGames, filter, priorityFilter, sortBy, search, acceptedSet]);

  const activeFiltersCount =
    (filter !== 'active' ? 1 : 0) +
    (priorityFilter !== 'all' ? 1 : 0) +
    (sortBy !== 'default' ? 1 : 0);

  const resetFilters = () => {
    setFilter('active');
    setPriorityFilter('all');
    setSortBy('default');
  };

  const selectedGame = useMemo(
    () => (selectedGameId ? games.find((g) => g.id === selectedGameId) ?? null : null),
    [games, selectedGameId]
  );

  const activeCount = backlogGames.filter(
    (g) => g.status !== 'completed' && g.status !== 'dropped' && getRemainingHours(g) > 0
  ).length;
  const playingCount = backlogGames.filter(
    (g) =>
      g.status !== 'completed' &&
      g.status !== 'dropped' &&
      getRemainingHours(g) > 0 &&
      (acceptedSet.has(g.id) || g.status === 'playing')
  ).length;
  const completedCount = backlogGames.filter(
    (g) => g.status === 'completed' || (g.status !== 'dropped' && getRemainingHours(g) <= 0)
  ).length;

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
        droppedAt: undefined,
      };
    }
    onBatchUpdateGames(patchMap);
    setSelectedIds([]);
    setIsSelecting(false);
  };

  const handleDropSelected = () => {
    if (selectedIds.length === 0) return;
    const now = new Date().toISOString();
    const patchMap: Record<string, Partial<GameItem>> = {};
    for (const id of selectedIds) {
      const game = games.find((g) => g.id === id);
      if (!game) continue;
      patchMap[id] = {
        status: 'dropped',
        droppedAt: game.droppedAt ?? now,
        completedAt: undefined,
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
    if ((e.target as HTMLElement).closest('button, input, a')) return;
    if (isSelecting) {
      toggleGameSelection(gameId);
      return;
    }
    setSelectedGameId(gameId);
  };

  return (
    <div className="space-y-4">
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: CALM_EASE }}
        className="glass-panel hud-corners p-4 sm:p-6 space-y-4"
      >
        {/* Section 1: Header & Primary Actions */}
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
            {backlogGames.length > 0 && (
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

        {/* Section 2: Search Bar + Compact Filter Icon Trigger */}
        <div className="border-t theme-border pt-4 space-y-2.5">
          <div className="flex items-center gap-2 w-full">
            <div className="relative flex-1 min-w-0">
              <GamingRadarSearchIcon className="w-4 h-4 theme-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cerca titolo..."
                className="w-full min-h-[44px] pl-10 pr-3 py-2 theme-input text-sm font-medium"
              />
            </div>

            <button
              type="button"
              onClick={() => setIsFilterOpen(true)}
              aria-label="Apri filtri e ordinamento"
              aria-expanded={isFilterOpen}
              className={`min-h-[44px] min-w-[44px] px-3 py-2 theme-radius-control font-display text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors cursor-pointer whitespace-nowrap ${
                activeFiltersCount > 0
                  ? 'rgb-active-chip'
                  : 'glass-btn-soft theme-text-secondary hover:theme-text'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Filtri</span>
              {activeFiltersCount > 0 && (
                <span className="font-mono text-[11px] font-bold tabular-nums">
                  {activeFiltersCount}
                </span>
              )}
            </button>
          </div>

          {/* Unboxed Active Filters Summary */}
          <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs theme-text-muted">
            <span className="font-semibold theme-text-secondary">{STATUS_LABEL[filter]}</span>
            {priorityFilter !== 'all' && (
              <>
                <span aria-hidden="true">·</span>
                <span>Priorità {priorityFilter}</span>
              </>
            )}
            {sortBy !== 'default' && (
              <>
                <span aria-hidden="true">·</span>
                <span>{SORT_LABEL_MAP[sortBy]}</span>
              </>
            )}
            {activeFiltersCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="font-semibold rgb-text hover:underline underline-offset-2 cursor-pointer"
                >
                  Ripristina
                </button>
              </>
            )}
          </div>
        </div>

        {/* Section 4: Tap/Hold Hint / Batch Toolbar */}
        {!isSelecting && filtered.length > 0 && (
          <div className="border-t theme-border pt-3">
            <p className="text-xs theme-text-muted text-center">
              Tocca un gioco per durata, azioni e stato · Tieni premuto per selezione multipla.
            </p>
          </div>
        )}

        <AnimatePresence>
          {isSelecting && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: CALM_EASE }}
              className="border-t theme-border pt-3.5"
            >
              <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-2.5 p-3 glass-well text-center">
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
                    onClick={handleDropSelected}
                    className="min-h-[36px] px-3 py-1 glass-btn-soft font-display text-xs font-bold uppercase tracking-wider hover:text-rose-400 disabled:opacity-35 cursor-pointer"
                  >
                    Droppa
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
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.section>

      {backlogGames.length === 0 ? (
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
            {games.length > 0
              ? 'Aggiungi un titolo al backlog o sposta un gioco dalla tua Collezione.'
              : 'Aggiungi un gioco per iniziare a organizzare la tua libreria.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={onOpenAddSheet}
              className="min-h-[46px] px-5 py-2 glass-btn-primary text-xs font-bold uppercase tracking-wider cursor-pointer"
            >
              Aggiungi gioco
            </button>
            {games.length === 0 && (
              <button
                type="button"
                onClick={onRestoreDemo}
                className="min-h-[46px] px-4 py-2 glass-btn-soft text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Carica 10 giochi esempio
              </button>
            )}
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
        <section className="space-y-3" aria-label="Lista giochi nel backlog">
          {filtered.map((g, idx) => {
            const isDropped = g.status === 'dropped';
            const isDone = g.status === 'completed' || (!isDropped && getRemainingHours(g) <= 0);
            const isInSession = !isDone && !isDropped && (acceptedSet.has(g.id) || g.status === 'playing');
            const targetH = getTargetHours(g);
            const rem = getRemainingHours(g);
            const bd = computeSessionBreakdown(rem, preferredSessionHours);
            const isSelected = selectedIds.includes(g.id);

            return (
              <motion.article
                key={g.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, delay: Math.min(idx * 0.02, 0.16), ease: CALM_EASE }}
                onPointerDown={(e) => handleRowPointerDown(e, g.id)}
                onPointerMove={handleRowPointerMove}
                onPointerUp={clearLongPress}
                onPointerCancel={clearLongPress}
                onPointerLeave={clearLongPress}
                onClick={(e) => handleRowClick(e, g.id)}
                onContextMenu={(e) => {
                  if (!isSelecting) e.preventDefault();
                }}
                className={`relative p-3.5 sm:p-4 transition-colors duration-150 select-none cursor-pointer ${
                  isInSession
                    ? 'glass-panel-strong'
                    : 'glass-panel border theme-border'
                } ${
                  isSelecting && isSelected
                    ? 'theme-row-selected ring-1 ring-[var(--app-accent)]'
                    : 'theme-row-hover'
                }`}
              >
                {!isSelecting && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteGame(g.id);
                    }}
                    aria-label={`Elimina ${g.title}`}
                    className="absolute top-3 right-3 min-h-[38px] min-w-[38px] flex items-center justify-center theme-icon-btn hover:text-rose-500 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}

                {/* Sleek Card Body: Side Cover Thumbnail + Adapted Game Details */}
                <div className="flex items-center gap-3.5 sm:gap-4 text-left">
                  {isSelecting && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleGameSelection(g.id);
                      }}
                      aria-label={isSelected ? `Deseleziona ${g.title}` : `Seleziona ${g.title}`}
                      className={`min-h-[38px] min-w-[38px] w-9 h-9 theme-radius-small flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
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

                  {/* Cover Artwork beside Title & Metadata */}
                  <GameCoverArt
                    game={g}
                    variant={isDone ? 'completed' : isDropped ? 'dropped' : 'default'}
                    className={`w-14 sm:w-16 shadow-md ${
                      isDone ? 'opacity-65 grayscale-[35%]' : ''
                    }`}
                  />

                  {/* Adapted Title + Platform + Duration Mode/Time/MC Info */}
                  <div className={`flex-1 min-w-0 space-y-1 ${!isSelecting ? 'pr-9' : ''}`}>
                    {isInSession && (
                      <p className="font-display text-[10px] font-bold uppercase tracking-widest rgb-text">
                        In corso
                      </p>
                    )}

                    <h3
                      className={`font-display text-base sm:text-lg font-bold uppercase tracking-wide leading-snug line-clamp-2 ${
                        isDone ? 'line-through theme-text-muted' : 'theme-text'
                      }`}
                    >
                      {g.title}
                    </h3>

                    <p className="text-xs font-medium theme-text-muted truncate">
                      {g.platform || 'Console / PC'}
                      {g.releaseYear ? ` · ${g.releaseYear}` : ''}
                      {` · ${DURATION_MODE_LABEL[g.durationMode]} ${formatHoursShort(targetH)}`}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] theme-text-muted">
                      <span className="font-semibold theme-text-secondary">
                        Priorità {g.priority}
                      </span>
                      {typeof g.metacriticScore === 'number' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <MetacriticSquare score={g.metacriticScore} size="sm" />
                        </>
                      )}
                      {!isDone && !isDropped && (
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
                      {isDone && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold theme-text-secondary">Completato</span>
                        </>
                      )}
                      {isDropped && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-rose-400">Droppato</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </section>
      )}

      {/* Filter & Sort Sheet */}
      <FilterSortModal
        isOpen={isFilterOpen}
        onClose={() => setIsFilterOpen(false)}
        statusFilter={filter}
        onChangeStatusFilter={setFilter}
        statusCounts={{
          active: activeCount,
          playing: playingCount,
          completed: completedCount,
          all: backlogGames.length,
        }}
        priorityFilter={priorityFilter}
        onChangePriorityFilter={setPriorityFilter}
        sortBy={sortBy}
        onChangeSortBy={setSortBy}
        hasActiveFilters={activeFiltersCount > 0}
        onReset={resetFilters}
        resultCount={filtered.length}
      />

      {/* Unified Tap-to-Open Game Details, Duration & Actions Modal */}
      <GameDetailsModal
        game={selectedGame}
        isInSession={Boolean(
          selectedGame &&
            (acceptedSet.has(selectedGame.id) || selectedGame.status === 'playing')
        )}
        onClose={() => setSelectedGameId(null)}
        onUpdateGame={onUpdateGame}
        onStartPlaying={onStartPlaying}
        onStopPlaying={onStopPlaying}
        onFocusPlaying={onFocusPlaying}
        onMarkCompleted={onMarkCompleted}
        onDropGame={onDropGame}
        onReopenGame={onReopenGame}
        onMoveToCollection={onMoveToCollection}
        onDeleteGame={onDeleteGame}
      />
    </div>
  );
};
