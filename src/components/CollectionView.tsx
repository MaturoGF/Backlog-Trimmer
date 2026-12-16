import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { RotateCcw, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { GameItem, GamePriority } from '../types';
import { formatHoursShort, getRemainingHours, getTargetHours } from '../utils/scheduler';
import { GameListSort, SORT_LABEL_MAP, sortGameList } from '../utils/gameSort';
import {
  GamingCollectionIcon,
  GamingControllerIcon,
  GamingDropIcon,
  GamingLibraryIcon,
  GamingPlayTriggerIcon,
  GamingPlusIcon,
  GamingRadarSearchIcon,
  GamingTrophyIcon,
} from './GamingIcons';
import { MetacriticSquare } from './MetacriticSquare';
import { AddInitialStatus } from './AddGamesSheet';
import { GameDetailsModal } from './GameDetailsModal';
import { FilterSortModal } from './FilterSortModal';
import { GameCoverArt } from './GameCoverArt';

type CollectionCategory = 'in_collezione' | 'in_lista' | 'completati' | 'droppati';
type GridColumns = 2 | 3 | 4;

const COLLECTION_GRID_STORAGE_KEY = 'backlog_trimmer_collection_cols_v1';

interface CollectionViewProps {
  games: GameItem[];
  acceptedGameIds: string[];
  addedSignal?: { status: AddInitialStatus; nonce: number } | null;
  onStartPlaying: (id: string) => void;
  onStopPlaying: (id: string) => void;
  onFocusPlaying: (id: string) => void;
  onUpdateGame: (id: string, patch: Partial<GameItem>) => void;
  onMarkCompleted: (id: string) => void;
  onDropGame: (id: string) => void;
  onReopenGame: (id: string) => void;
  onMoveToBacklog: (id: string) => void;
  onMoveToCollection: (id: string) => void;
  onDeleteGame: (id: string) => void;
  onOpenAddSheet: (defaultStatus?: AddInitialStatus) => void;
}

const CALM_EASE = [0.25, 0.1, 0.25, 1] as const;

function getCategoryOfGame(g: GameItem): CollectionCategory {
  if (g.status === 'dropped') return 'droppati';
  if (g.status === 'completed' || (g.status !== 'collection' && getRemainingHours(g) <= 0)) {
    return 'completati';
  }
  if (g.status === 'collection') return 'in_collezione';
  return 'in_lista';
}

interface CoverPosterProps {
  game: GameItem;
  category: CollectionCategory;
  failed: boolean;
  onImageError: (id: string) => void;
  className?: string;
  compact?: boolean;
  dense?: boolean;
}

const CoverPoster: React.FC<CoverPosterProps> = ({
  game,
  category,
  failed,
  onImageError,
  className = '',
  compact = true,
  dense = false,
}) => {
  const showImage = Boolean(game.coverUrl && !failed);

  if (showImage) {
    return (
      <img
        src={game.coverUrl}
        alt={game.title}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => onImageError(game.id)}
        className={`w-full h-full object-cover ${className}`}
      />
    );
  }

  return (
    <div
      className={`w-full h-full relative flex flex-col items-center justify-center ${
        dense ? 'p-1.5' : 'p-3'
      } text-center select-none overflow-hidden ${className}`}
      style={{
        backgroundImage:
          'radial-gradient(circle at 50% 24%, var(--app-accent-soft), transparent 68%), linear-gradient(160deg, rgba(25, 29, 38, 0.96) 0%, rgba(10, 12, 18, 0.99) 100%)',
      }}
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'repeating-linear-gradient(135deg, rgba(255,255,255,0.08) 0px, rgba(255,255,255,0.08) 1px, transparent 1px, transparent 14px)',
        }}
      />
      <div className="relative z-10 flex flex-col items-center justify-center gap-1.5">
        <div
          className={`${
            dense ? 'w-7 h-7' : 'w-10 h-10'
          } glass-well theme-accent flex items-center justify-center`}
        >
          {category === 'completati' ? (
            <GamingTrophyIcon className={dense ? 'w-3.5 h-3.5' : 'w-5 h-5'} />
          ) : category === 'droppati' ? (
            <GamingDropIcon className={dense ? 'w-3.5 h-3.5' : 'w-5 h-5'} />
          ) : category === 'in_collezione' ? (
            <GamingCollectionIcon className={dense ? 'w-3.5 h-3.5' : 'w-5 h-5'} />
          ) : (
            <GamingControllerIcon className={dense ? 'w-3.5 h-3.5' : 'w-5 h-5'} />
          )}
        </div>
        <p
          className={`font-display font-bold uppercase tracking-wider text-white leading-tight ${
            dense
              ? 'text-[10px] line-clamp-2'
              : compact
                ? 'text-xs line-clamp-3'
                : 'text-sm line-clamp-4'
          }`}
        >
          {game.title}
        </p>
        {!dense && (
          <p className="text-[11px] font-medium text-zinc-400 line-clamp-1">
            {game.platform || 'Console / PC'}
          </p>
        )}
      </div>
    </div>
  );
};

export const CollectionView: React.FC<CollectionViewProps> = ({
  games,
  acceptedGameIds,
  addedSignal,
  onStartPlaying,
  onStopPlaying,
  onFocusPlaying,
  onUpdateGame,
  onMarkCompleted,
  onDropGame,
  onReopenGame,
  onMoveToBacklog,
  onMoveToCollection,
  onDeleteGame,
  onOpenAddSheet,
}) => {
  const [category, setCategory] = useState<CollectionCategory>(() =>
    games.some((g) => g.status === 'collection') ? 'in_collezione' : 'in_lista'
  );
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'all' | GamePriority>('all');
  const [sortBy, setSortBy] = useState<GameListSort>('default');
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [gridCols, setGridCols] = useState<GridColumns>(() => {
    try {
      const saved = localStorage.getItem(COLLECTION_GRID_STORAGE_KEY);
      if (saved === '3') return 3;
      if (saved === '4') return 4;
    } catch {
      // ignore storage errors
    }
    return 2;
  });
  const [failedCoverIds, setFailedCoverIds] = useState<Record<string, boolean>>({});
  const [selectedGameId, setSelectedGameId] = useState<string | null>(null);
  const [quickMenuGameId, setQuickMenuGameId] = useState<string | null>(null);

  const longPressTimerRef = useRef<number | null>(null);
  const pressStartRef = useRef<{ x: number; y: number } | null>(null);
  const justLongPressedIdRef = useRef<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(COLLECTION_GRID_STORAGE_KEY, String(gridCols));
    } catch {
      // ignore storage errors
    }
  }, [gridCols]);

  useEffect(() => {
    if (!addedSignal) return;
    if (addedSignal.status === 'collection') {
      setCategory('in_collezione');
    } else if (addedSignal.status === 'backlog') {
      setCategory('in_lista');
    } else if (addedSignal.status === 'completed') {
      setCategory('completati');
    } else if (addedSignal.status === 'dropped') {
      setCategory('droppati');
    }
  }, [addedSignal]);

  const acceptedSet = useMemo(() => new Set(acceptedGameIds), [acceptedGameIds]);

  const markCoverFailed = (id: string) => {
    setFailedCoverIds((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
  };

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    pressStartRef.current = null;
  };

  const handleCoverPointerDown = (e: React.PointerEvent, gameId: string) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    clearLongPress();
    pressStartRef.current = { x: e.clientX, y: e.clientY };
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      pressStartRef.current = null;
      justLongPressedIdRef.current = gameId;
      setQuickMenuGameId(gameId);
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(18);
      }
    }, 400);
  };

  const handleCoverPointerMove = (e: React.PointerEvent) => {
    if (!pressStartRef.current) return;
    const dx = e.clientX - pressStartRef.current.x;
    const dy = e.clientY - pressStartRef.current.y;
    if (Math.hypot(dx, dy) > 10) {
      clearLongPress();
    }
  };

  const handleCoverClick = (gameId: string) => {
    if (justLongPressedIdRef.current === gameId) {
      justLongPressedIdRef.current = null;
      return;
    }
    setSelectedGameId(gameId);
  };

  const { collectionOnlyGames, inListaGames, completedGames, droppedGames } = useMemo(() => {
    const inCollezione: GameItem[] = [];
    const inLista: GameItem[] = [];
    const completati: GameItem[] = [];
    const droppati: GameItem[] = [];

    for (const g of games) {
      const cat = getCategoryOfGame(g);
      if (cat === 'droppati') {
        droppati.push(g);
      } else if (cat === 'completati') {
        completati.push(g);
      } else if (cat === 'in_collezione') {
        inCollezione.push(g);
      } else {
        inLista.push(g);
      }
    }

    inCollezione.sort((a, b) => b.orderIndex - a.orderIndex);

    inLista.sort((a, b) => {
      const aActive = acceptedSet.has(a.id) || a.status === 'playing' ? 0 : 1;
      const bActive = acceptedSet.has(b.id) || b.status === 'playing' ? 0 : 1;
      if (aActive !== bActive) return aActive - bActive;
      return a.orderIndex - b.orderIndex;
    });

    completati.sort((a, b) => {
      const ta = a.completedAt ? new Date(a.completedAt).getTime() : 0;
      const tb = b.completedAt ? new Date(b.completedAt).getTime() : 0;
      return tb - ta;
    });

    droppati.sort((a, b) => {
      const ta = a.droppedAt ? new Date(a.droppedAt).getTime() : 0;
      const tb = b.droppedAt ? new Date(b.droppedAt).getTime() : 0;
      return tb - ta;
    });

    return {
      collectionOnlyGames: inCollezione,
      inListaGames: inLista,
      completedGames: completati,
      droppedGames: droppati,
    };
  }, [games, acceptedSet]);

  const visibleGames = useMemo(() => {
    const source =
      category === 'in_collezione'
        ? collectionOnlyGames
        : category === 'in_lista'
          ? inListaGames
          : category === 'completati'
            ? completedGames
            : droppedGames;

    const q = search.trim().toLowerCase();
    const filteredList = source.filter((g) => {
      if (priorityFilter !== 'all' && g.priority !== priorityFilter) return false;
      if (q && !g.title.toLowerCase().includes(q) && !g.platform.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
    return sortGameList(filteredList, sortBy);
  }, [
    category,
    collectionOnlyGames,
    inListaGames,
    completedGames,
    droppedGames,
    search,
    priorityFilter,
    sortBy,
  ]);

  const activeFiltersCount =
    (priorityFilter !== 'all' ? 1 : 0) + (sortBy !== 'default' ? 1 : 0);

  const resetFilters = () => {
    setPriorityFilter('all');
    setSortBy('default');
  };

  const selectedGame = useMemo(
    () => (selectedGameId ? games.find((g) => g.id === selectedGameId) ?? null : null),
    [games, selectedGameId]
  );

  const quickMenuGame = useMemo(
    () => (quickMenuGameId ? games.find((g) => g.id === quickMenuGameId) ?? null : null),
    [games, quickMenuGameId]
  );

  const quickMenuCategory: CollectionCategory = quickMenuGame
    ? getCategoryOfGame(quickMenuGame)
    : 'in_collezione';

  const quickMenuIsInSession = Boolean(
    quickMenuGame &&
      quickMenuCategory === 'in_lista' &&
      (acceptedSet.has(quickMenuGame.id) || quickMenuGame.status === 'playing')
  );

  const defaultAddStatus: AddInitialStatus =
    category === 'completati'
      ? 'completed'
      : category === 'droppati'
        ? 'dropped'
        : 'collection';

  const categoryTabs: Array<{
    id: CollectionCategory;
    label: string;
    count: number;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'in_collezione',
      label: 'In collezione',
      count: collectionOnlyGames.length,
      icon: GamingCollectionIcon,
    },
    {
      id: 'in_lista',
      label: 'Nel backlog',
      count: inListaGames.length,
      icon: GamingLibraryIcon,
    },
    {
      id: 'completati',
      label: 'Completati',
      count: completedGames.length,
      icon: GamingTrophyIcon,
    },
    {
      id: 'droppati',
      label: 'Droppati',
      count: droppedGames.length,
      icon: GamingDropIcon,
    },
  ];

  const gridClassName =
    gridCols === 4
      ? 'grid grid-cols-4 gap-1.5 sm:gap-2.5'
      : gridCols === 3
        ? 'grid grid-cols-3 gap-2 sm:gap-3'
        : 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4';

  const isDense = gridCols >= 3;
  const isFourCols = gridCols === 4;

  return (
    <div className="space-y-4">
      {/* Header & 3-Way Collection Filter */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: CALM_EASE }}
        className="glass-panel hud-corners p-4 sm:p-6 space-y-4 text-center"
      >
        <div className="flex flex-col items-center text-center gap-2.5">
          <div className="flex items-center justify-center gap-2">
            <GamingCollectionIcon className="w-5 h-5 theme-accent" />
            <h2 className="font-display text-xl sm:text-2xl font-bold uppercase tracking-wide theme-text">
              Collezione
            </h2>
          </div>

          <p className="text-[13px] font-medium theme-text-muted text-center">
            {games.length} totali · {collectionOnlyGames.length} in collezione ·{' '}
            {inListaGames.length} nel backlog · {completedGames.length} completati ·{' '}
            {droppedGames.length} droppati
          </p>

          <button
            type="button"
            onClick={() => onOpenAddSheet(defaultAddStatus)}
            className="min-h-[42px] px-4 py-2 glass-btn-primary text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <GamingPlusIcon className="w-4 h-4" />
            <span>Aggiungi alla collezione</span>
          </button>
        </div>

        {/* Search & Filter Icon */}
        <div className="border-t theme-border pt-4 space-y-3">
          <div className="flex items-center gap-2 w-full">
            <div className="relative flex-1 min-w-0">
              <GamingRadarSearchIcon className="w-4 h-4 theme-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cerca per titolo o piattaforma..."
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

          {activeFiltersCount > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs theme-text-muted">
              {priorityFilter !== 'all' && <span>Priorità {priorityFilter}</span>}
              {priorityFilter !== 'all' && sortBy !== 'default' && (
                <span aria-hidden="true">·</span>
              )}
              {sortBy !== 'default' && <span>{SORT_LABEL_MAP[sortBy]}</span>}
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={resetFilters}
                className="font-semibold rgb-text hover:underline underline-offset-2 cursor-pointer"
              >
                Ripristina
              </button>
            </div>
          )}

          {/* 4 Clickable Collection Categories */}
          <div
            role="tablist"
            aria-label="Categorie collezione"
            className="glass-well p-1 grid grid-cols-2 sm:grid-cols-4 gap-1"
          >
            {categoryTabs.map((tab) => {
              const Icon = tab.icon;
              const active = category === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategory(tab.id)}
                  className={`min-h-[44px] px-1.5 py-2 theme-radius-small font-display text-[11px] sm:text-xs font-bold uppercase tracking-wide flex items-center justify-center gap-1 transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'rgb-active-chip' : 'theme-text-muted hover:theme-text'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                  <span className="font-mono text-[11px] tabular-nums opacity-85 shrink-0">
                    ({tab.count})
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Grid Column Switcher (2x / 3x / 4x) & Long-Press Hint */}
        <div className="border-t theme-border pt-3.5 flex flex-col sm:flex-row items-center justify-between gap-2.5">
          <div className="flex items-center justify-center gap-2">
            <span className="font-display text-xs font-bold uppercase tracking-wider theme-text-muted">
              Griglia:
            </span>
            <div
              role="group"
              aria-label="Numero di colonne nella griglia"
              className="inline-flex p-1 glass-well gap-0.5"
            >
              {([2, 3, 4] as const).map((cols) => {
                const active = gridCols === cols;
                return (
                  <button
                    key={cols}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setGridCols(cols)}
                    className={`min-h-[34px] min-w-[42px] px-2.5 py-1 theme-radius-small font-mono text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      active ? 'rgb-active-chip' : 'theme-text-muted hover:theme-text'
                    }`}
                  >
                    {cols}x
                  </button>
                );
              })}
            </div>
          </div>

          <p className="text-xs theme-text-muted text-center">
            Tieni premuto su una copertina per cambiare stato al volo.
          </p>
        </div>
      </motion.section>

      {/* Cover-Art Grid */}
      <AnimatePresence mode="wait">
        <motion.div
          key={`${category}-${gridCols}`}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18, ease: CALM_EASE }}
        >
          {visibleGames.length === 0 ? (
            <section className="glass-panel p-8 text-center space-y-3">
              <div className="w-12 h-12 glass-well theme-accent flex items-center justify-center mx-auto">
                {category === 'in_collezione' ? (
                  <GamingCollectionIcon className="w-5 h-5" />
                ) : category === 'in_lista' ? (
                  <GamingLibraryIcon className="w-5 h-5" />
                ) : category === 'completati' ? (
                  <GamingTrophyIcon className="w-5 h-5" />
                ) : (
                  <GamingDropIcon className="w-5 h-5" />
                )}
              </div>
              <div className="space-y-1">
                <p className="font-display text-lg font-bold uppercase tracking-wide theme-text">
                  {search.trim()
                    ? 'Nessun gioco trovato'
                    : category === 'in_collezione'
                      ? 'Nessun gioco solo in collezione'
                      : category === 'in_lista'
                        ? 'Nessun gioco nel backlog'
                        : category === 'completati'
                          ? 'Nessun gioco completato'
                          : 'Nessun gioco droppato'}
                </p>
                <p className="text-[13px] theme-text-muted max-w-md mx-auto">
                  {search.trim()
                    ? 'Prova con un altro titolo o piattaforma.'
                    : category === 'in_collezione'
                      ? 'I giochi aggiunti qui restano nella tua collezione senza entrare subito nel backlog, finché non scegli di inserirli.'
                      : category === 'in_lista'
                        ? 'Sposta un gioco dalla scheda In collezione con il pulsante "Inserisci nel backlog" oppure aggiungilo direttamente.'
                        : category === 'completati'
                          ? 'Quando completi un gioco o aggiungi un titolo già giocato, compare subito qui.'
                          : 'I giochi che decidi di abbandonare vengono archiviati qui senza eliminare i progressi.'}
                </p>
              </div>
              {!search.trim() && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenAddSheet(category === 'in_lista' ? 'backlog' : defaultAddStatus)
                  }
                  className="min-h-[42px] px-4 py-2 glass-btn-soft text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <GamingPlusIcon className="w-4 h-4" />
                  <span>
                    {category === 'in_collezione'
                      ? 'Aggiungi alla collezione'
                      : category === 'in_lista'
                        ? 'Aggiungi al backlog'
                        : 'Aggiungi qui'}
                  </span>
                </button>
              )}
            </section>
          ) : (
            <div className={gridClassName}>
              {visibleGames.map((g, idx) => {
                const targetH = getTargetHours(g);
                const isInSession =
                  category === 'in_lista' &&
                  (acceptedSet.has(g.id) || g.status === 'playing');
                const hoursLabel =
                  g.playedHours > 0 && category !== 'completati'
                    ? `${formatHoursShort(g.playedHours)} / ${formatHoursShort(targetH)}`
                    : formatHoursShort(targetH);

                return (
                  <motion.article
                    key={g.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.2,
                      delay: Math.min(idx * 0.015, 0.14),
                      ease: CALM_EASE,
                    }}
                    className={`group flex flex-col overflow-hidden text-center transition-all select-none ${
                      isFourCols ? 'p-1 gap-1' : isDense ? 'p-1.5 gap-1.5' : 'p-2 gap-2'
                    } ${
                      isInSession
                        ? 'glass-panel-strong ring-1 ring-[var(--app-accent)]'
                        : 'glass-panel border theme-border'
                    }`}
                  >
                    {/* Box-Art Poster Button (Tap = Details, Hold = Quick Status Sheet) */}
                    <button
                      type="button"
                      onPointerDown={(e) => handleCoverPointerDown(e, g.id)}
                      onPointerMove={handleCoverPointerMove}
                      onPointerUp={clearLongPress}
                      onPointerCancel={clearLongPress}
                      onPointerLeave={clearLongPress}
                      onContextMenu={(e) => e.preventDefault()}
                      onClick={() => handleCoverClick(g.id)}
                      aria-label={`Apri dettagli o tieni premuto per azioni rapide di ${g.title}`}
                      className="relative w-full aspect-[2/3] overflow-hidden theme-radius-small bg-black/50 border theme-border cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
                    >
                      <CoverPoster
                        game={g}
                        category={category}
                        failed={Boolean(failedCoverIds[g.id])}
                        onImageError={markCoverFailed}
                        dense={isDense}
                        className="transition-transform duration-300 group-hover:scale-[1.04]"
                      />

                      {/* Measured Bottom Scrim with Clean Unboxed Metrics */}
                      <div
                        className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/60 to-transparent flex flex-col items-center justify-end gap-0.5 pointer-events-none ${
                          isFourCols ? 'pt-6 pb-1 px-1' : 'pt-9 pb-2 px-2'
                        }`}
                      >
                        {isInSession && (
                          <span
                            className={`font-display font-bold uppercase tracking-wider rgb-text ${
                              isFourCols ? 'text-[9px]' : 'text-[10px]'
                            }`}
                          >
                            In corso
                          </span>
                        )}
                        {category === 'completati' && g.rating && g.rating > 0 && !isFourCols && (
                          <span className="font-mono text-[11px] font-bold rgb-text">
                            ★ {g.rating}/5
                          </span>
                        )}
                        {category === 'droppati' && !isFourCols && (
                          <span className="font-display text-[10px] font-bold uppercase tracking-wider text-rose-400">
                            Droppato
                          </span>
                        )}
                        <div
                          className={`flex items-center justify-center font-mono text-zinc-200 tabular-nums ${
                            isFourCols ? 'gap-1 text-[10px]' : 'gap-1.5 text-[11px]'
                          }`}
                        >
                          <span className="truncate">{isFourCols ? formatHoursShort(targetH) : hoursLabel}</span>
                          {typeof g.metacriticScore === 'number' && (
                            <>
                              <span aria-hidden="true" className="text-zinc-400">
                                ·
                              </span>
                              <MetacriticSquare
                                score={g.metacriticScore}
                                size="xs"
                                showLabel={!isFourCols}
                                labelClassName="font-mono font-bold text-zinc-200"
                              />
                            </>
                          )}
                        </div>
                      </div>
                    </button>

                    {/* Title + Quick Action (adapted cleanly for 2x / 3x / 4x) */}
                    <div className="px-0.5 flex flex-col items-center gap-1 flex-1 justify-between">
                      <div className="w-full space-y-0.5">
                        <h3
                          className={`font-display font-bold uppercase tracking-wide theme-text line-clamp-1 ${
                            isFourCols
                              ? 'text-[10px]'
                              : isDense
                                ? 'text-[11px]'
                                : 'text-xs sm:text-sm'
                          }`}
                        >
                          {g.title}
                        </h3>
                        {!isDense && (
                          <p className="text-[11px] theme-text-muted line-clamp-1">
                            {g.platform || 'Console / PC'}
                            {category === 'in_lista' ? ` · ${g.priority}` : ''}
                          </p>
                        )}
                      </div>

                      {!isFourCols && (
                        category === 'in_collezione' ? (
                          <button
                            type="button"
                            onClick={() => onMoveToBacklog(g.id)}
                            className={`w-full ${
                              isDense ? 'min-h-[36px] text-[10px]' : 'min-h-[40px] text-[11px]'
                            } px-2 py-1 glass-btn-primary font-display font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap`}
                          >
                            <GamingPlusIcon className="w-3.5 h-3.5 shrink-0" />
                            <span>{isDense ? '+ Backlog' : 'Inserisci nel backlog'}</span>
                          </button>
                        ) : category === 'in_lista' ? (
                          isInSession ? (
                            <button
                              type="button"
                              onClick={() => onFocusPlaying(g.id)}
                              className={`w-full ${
                                isDense ? 'min-h-[36px] text-[10px]' : 'min-h-[40px] text-[11px]'
                              } px-2 py-1 rgb-active-chip theme-radius-small font-display font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap`}
                            >
                              <GamingControllerIcon className="w-3.5 h-3.5 shrink-0" />
                              <span>{isDense ? 'Gioca' : 'Gioca adesso'}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onStartPlaying(g.id)}
                              className={`w-full ${
                                isDense ? 'min-h-[36px] text-[10px]' : 'min-h-[40px] text-[11px]'
                              } px-2 py-1 glass-btn-primary font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap`}
                            >
                              <GamingPlayTriggerIcon className="w-3.5 h-3.5 shrink-0" />
                              <span>{isDense ? 'Gioca' : 'Gioca adesso'}</span>
                            </button>
                          )
                        ) : (
                          <button
                            type="button"
                            onClick={() => onReopenGame(g.id)}
                            className={`w-full ${
                              isDense ? 'min-h-[36px] text-[10px]' : 'min-h-[40px] text-[11px]'
                            } px-2 py-1 glass-btn-soft font-display font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap`}
                          >
                            <RotateCcw className="w-3 h-3 shrink-0" />
                            <span>Nel backlog</span>
                          </button>
                        )
                      )}
                    </div>
                  </motion.article>
                );
              })}
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {/* Long-Press Quick Status Picker Sheet */}
      <AnimatePresence>
        {quickMenuGame && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setQuickMenuGameId(null)}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center theme-backdrop backdrop-blur-md p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label={`Cambia stato di ${quickMenuGame.title}`}
          >
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.97 }}
              transition={{ duration: 0.18, ease: CALM_EASE }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-sm glass-panel-strong hud-corners p-5 space-y-4 text-center relative"
            >
              <button
                type="button"
                onClick={() => setQuickMenuGameId(null)}
                aria-label="Chiudi menu rapido"
                className="absolute top-3 right-3 min-h-[40px] min-w-[40px] flex items-center justify-center theme-icon-btn cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              {/* Header with mini cover + title */}
              <div className="flex items-center gap-3 text-left pr-9">
                <GameCoverArt
                  game={quickMenuGame}
                  variant={
                    quickMenuCategory === 'completati'
                      ? 'completed'
                      : quickMenuCategory === 'droppati'
                        ? 'dropped'
                        : 'default'
                  }
                  dense
                  className="w-12"
                />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="font-display text-[11px] font-bold uppercase tracking-wider rgb-text">
                    Cambia stato
                  </p>
                  <h3 className="font-display text-base font-bold uppercase tracking-wide theme-text line-clamp-2">
                    {quickMenuGame.title}
                  </h3>
                </div>
              </div>

              {/* Instant Status Choices */}
              <div className="grid grid-cols-2 gap-2 border-t theme-border pt-3.5">
                <button
                  type="button"
                  onClick={() => {
                    onMoveToCollection(quickMenuGame.id);
                    setQuickMenuGameId(null);
                  }}
                  className={`col-span-2 min-h-[44px] px-3 py-2 theme-radius-control font-display text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    quickMenuCategory === 'in_collezione'
                      ? 'rgb-active-chip'
                      : 'glass-btn-soft hover:theme-text'
                  }`}
                >
                  <GamingCollectionIcon className="w-4 h-4 shrink-0" />
                  <span>Solo in collezione</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onStartPlaying(quickMenuGame.id);
                    setQuickMenuGameId(null);
                  }}
                  className={`min-h-[46px] px-3 py-2 theme-radius-control font-display text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    quickMenuIsInSession
                      ? 'rgb-active-chip'
                      : 'glass-btn-soft hover:theme-text'
                  }`}
                >
                  <GamingControllerIcon className="w-4 h-4 shrink-0" />
                  <span>In corso</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (quickMenuCategory === 'in_lista') {
                      if (quickMenuIsInSession) onStopPlaying(quickMenuGame.id);
                    } else {
                      onMoveToBacklog(quickMenuGame.id);
                    }
                    setQuickMenuGameId(null);
                  }}
                  className={`min-h-[46px] px-3 py-2 theme-radius-control font-display text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    quickMenuCategory === 'in_lista' && !quickMenuIsInSession
                      ? 'rgb-active-chip'
                      : 'glass-btn-soft hover:theme-text'
                  }`}
                >
                  <GamingLibraryIcon className="w-4 h-4 shrink-0" />
                  <span>Nel backlog</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onMarkCompleted(quickMenuGame.id);
                    setQuickMenuGameId(null);
                  }}
                  className={`min-h-[46px] px-3 py-2 theme-radius-control font-display text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    quickMenuCategory === 'completati'
                      ? 'rgb-active-chip'
                      : 'glass-btn-soft hover:theme-text'
                  }`}
                >
                  <GamingTrophyIcon className="w-4 h-4 shrink-0" />
                  <span>Completato</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onDropGame(quickMenuGame.id);
                    setQuickMenuGameId(null);
                  }}
                  className={`min-h-[46px] px-3 py-2 theme-radius-control font-display text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    quickMenuCategory === 'droppati'
                      ? 'rgb-active-chip text-rose-400'
                      : 'glass-btn-soft hover:text-rose-400'
                  }`}
                >
                  <GamingDropIcon className="w-4 h-4 shrink-0" />
                  <span>Droppato</span>
                </button>
              </div>

              {/* Direct Play / Move to Backlog & Full Details Row */}
              <div className="border-t theme-border pt-3 space-y-2">
                {quickMenuCategory === 'in_collezione' && (
                  <button
                    type="button"
                    onClick={() => {
                      const id = quickMenuGame.id;
                      setQuickMenuGameId(null);
                      onMoveToBacklog(id);
                    }}
                    className="w-full min-h-[44px] px-4 py-2 glass-btn-primary text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <GamingLibraryIcon className="w-4 h-4" />
                    <span>Inserisci nel backlog</span>
                  </button>
                )}

                {quickMenuCategory === 'in_lista' && (
                  <button
                    type="button"
                    onClick={() => {
                      const id = quickMenuGame.id;
                      setQuickMenuGameId(null);
                      if (!quickMenuIsInSession) onStartPlaying(id);
                      onFocusPlaying(id);
                    }}
                    className="w-full min-h-[44px] px-4 py-2 glass-btn-primary text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <GamingPlayTriggerIcon className="w-4 h-4" />
                    <span>Gioca adesso</span>
                  </button>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const id = quickMenuGame.id;
                      setQuickMenuGameId(null);
                      setSelectedGameId(id);
                    }}
                    className="min-h-[40px] px-3 py-1.5 glass-btn-soft font-display text-xs font-bold uppercase tracking-wider cursor-pointer"
                  >
                    Dettagli
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const id = quickMenuGame.id;
                      setQuickMenuGameId(null);
                      onDeleteGame(id);
                    }}
                    className="min-h-[40px] px-3 py-1.5 glass-btn-soft font-display text-xs font-bold uppercase tracking-wider hover:text-rose-400 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Elimina</span>
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Filter & Sort Sheet */}
      <FilterSortModal
        isOpen={isFilterOpen}
        onClose={() => setIsFilterOpen(false)}
        priorityFilter={priorityFilter}
        onChangePriorityFilter={setPriorityFilter}
        sortBy={sortBy}
        onChangeSortBy={setSortBy}
        hasActiveFilters={activeFiltersCount > 0}
        onReset={resetFilters}
        resultCount={visibleGames.length}
      />

      {/* Unified Cover Details, Duration & Synced Actions Sheet */}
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
        onMoveToBacklog={onMoveToBacklog}
        onMoveToCollection={onMoveToCollection}
        onDeleteGame={onDeleteGame}
      />
    </div>
  );
};
