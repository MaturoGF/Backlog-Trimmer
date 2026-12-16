import React, { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { AddGamesSheet, AddInitialStatus } from './components/AddGamesSheet';
import { AdessoView } from './components/AdessoView';
import { BacklogView } from './components/BacklogView';
import { CollectionView } from './components/CollectionView';
import { CompletedView } from './components/CompletedView';
import { CompletionModal } from './components/CompletionModal';
import { ConfirmDeleteModal } from './components/ConfirmDeleteModal';
import {
  GamingCollectionIcon,
  GamingControllerIcon,
  GamingDeviceIcon,
  GamingLibraryIcon,
  GamingPlusIcon,
  GamingSettingsIcon,
  GamingTrophyIcon,
} from './components/GamingIcons';
import { SettingsModal } from './components/SettingsModal';
import { usePWAInstall } from './hooks/usePWAInstall';
import { DEFAULT_GAMES } from './data/presets';
import { GameItem, SortStrategy } from './types';
import { computePlayerGamification } from './utils/gamification';
import {
  formatHoursLabel,
  formatHoursShort,
  generateBacklogPlan,
  getTargetHours,
} from './utils/scheduler';
import { enrichGamesWithMetacritic } from './utils/metacriticClient';
import { enrichGamesWithCovers } from './utils/gameCoverClient';
import {
  THEME_STORAGE_KEY,
  ThemeSettings,
  applyThemeToDocument,
  loadThemeSettings,
} from './utils/theme';
import {
  SystemThemeSnapshot,
  fetchSystemThemeSnapshot,
  subscribeSystemThemeChanges,
} from './utils/systemTheme';
import { BacklogBackupPayload, downloadBackupFile } from './utils/backup';
import {
  NOTIFICATIONS_STORAGE_KEY,
  NotificationSettings,
  loadNotificationSettings,
  sendTestNotification,
  syncScheduledReminder,
} from './utils/notifications';

type ActiveTab = 'adesso' | 'backlog' | 'collezione' | 'completati';

const STORAGE_GAMES_KEY = 'backlogpace_games_v2';
const STORAGE_PREFS_KEY = 'backlogpace_prefs_v2';

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [activeTab, setActiveTab] = useState<ActiveTab>('adesso');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [addDefaultStatus, setAddDefaultStatus] = useState<AddInitialStatus>('backlog');
  const [addedSignal, setAddedSignal] = useState<{ status: AddInitialStatus; nonce: number } | null>(
    null
  );
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [celebratingGameId, setCelebratingGameId] = useState<string | null>(null);
  const [focusedSessionId, setFocusedSessionId] = useState<string | null>(null);
  const [comboVariantIndex, setComboVariantIndex] = useState(0);
  const [pendingDelete, setPendingDelete] = useState<{
    ids: string[];
    onConfirmed?: () => void;
  } | null>(null);

  const [systemThemeSnap, setSystemThemeSnap] = useState<SystemThemeSnapshot | null>(null);

  const [themeSettings, setThemeSettings] = useState<ThemeSettings>(() => {
    const initial = loadThemeSettings();
    applyThemeToDocument(initial, null);
    return initial;
  });

  const [notificationSettings, setNotificationSettings] = useState<NotificationSettings>(() =>
    loadNotificationSettings()
  );

  const [games, setGames] = useState<GameItem[]>(() => {
    const stored = loadFromStorage<GameItem[]>(STORAGE_GAMES_KEY, DEFAULT_GAMES);
    const presetCoverById = new Map(
      DEFAULT_GAMES.filter((d) => d.coverUrl).map((d) => [d.id, d.coverUrl!])
    );
    const presetCoverByTitle = new Map(
      DEFAULT_GAMES.filter((d) => d.coverUrl).map((d) => [d.title.toLowerCase(), d.coverUrl!])
    );
    return stored.map((g) => {
      if (g.coverUrl) return g;
      const seed =
        presetCoverById.get(g.id) ?? presetCoverByTitle.get(g.title.toLowerCase());
      return seed ? { ...g, coverUrl: seed } : g;
    });
  });

  const attemptedCoverIdsRef = useRef<Set<string>>(new Set());

  const initialPrefs = useMemo(
    () =>
      loadFromStorage<{
        preferredSessionHours: number;
        weeklyBudgetHours?: number;
        strategy: SortStrategy;
        acceptedGameId?: string | null;
        acceptedGameIds?: string[];
      }>(STORAGE_PREFS_KEY, {
        preferredSessionHours: 2,
        weeklyBudgetHours: 8,
        strategy: 'balanced',
        acceptedGameIds: [],
      }),
    []
  );

  const [preferredSessionHours, setPreferredSessionHours] = useState<number>(
    initialPrefs.preferredSessionHours ?? 2
  );
  const [weeklyBudgetHours, setWeeklyBudgetHours] = useState<number>(() => {
    const raw = initialPrefs.weeklyBudgetHours;
    if (typeof raw === 'number' && Number.isFinite(raw)) {
      return Math.max(1, Math.min(60, Math.round(raw * 10) / 10));
    }
    return 8;
  });
  const [strategy, setStrategy] = useState<SortStrategy>(
    initialPrefs.strategy === 'quick_wins' ||
      initialPrefs.strategy === 'balanced' ||
      initialPrefs.strategy === 'priority'
      ? initialPrefs.strategy
      : 'balanced'
  );
  const [acceptedGameIds, setAcceptedGameIds] = useState<string[]>(() => {
    if (Array.isArray(initialPrefs.acceptedGameIds)) return initialPrefs.acceptedGameIds;
    if (initialPrefs.acceptedGameId) return [initialPrefs.acceptedGameId];
    return [];
  });

  useEffect(() => {
    let active = true;
    void fetchSystemThemeSnapshot().then((snap) => {
      if (active) setSystemThemeSnap(snap);
    });
    const unsubscribe = subscribeSystemThemeChanges((snap) => {
      if (active) setSystemThemeSnap(snap);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    applyThemeToDocument(themeSettings, systemThemeSnap);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(themeSettings));
    } catch {
      // ignore quota errors
    }
  }, [themeSettings, systemThemeSnap]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_GAMES_KEY, JSON.stringify(games));
    } catch {
      // ignore quota errors
    }
  }, [games]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_PREFS_KEY,
        JSON.stringify({
          preferredSessionHours,
          weeklyBudgetHours,
          strategy,
          acceptedGameIds,
        })
      );
    } catch {
      // ignore quota errors
    }
  }, [preferredSessionHours, weeklyBudgetHours, strategy, acceptedGameIds]);

  const plan = useMemo(
    () =>
      generateBacklogPlan(
        games,
        preferredSessionHours,
        strategy,
        acceptedGameIds,
        comboVariantIndex,
        weeklyBudgetHours
      ),
    [games, preferredSessionHours, strategy, acceptedGameIds, comboVariantIndex, weeklyBudgetHours]
  );

  const activeSessionGames = useMemo(
    () => plan.acceptedGames.map((item) => item.game),
    [plan.acceptedGames]
  );

  useEffect(() => {
    try {
      localStorage.setItem(NOTIFICATIONS_STORAGE_KEY, JSON.stringify(notificationSettings));
    } catch {
      // ignore quota errors
    }
    void syncScheduledReminder(notificationSettings, activeSessionGames);
  }, [notificationSettings, activeSessionGames]);

  useEffect(() => {
    const missing = games.filter((g) => typeof g.metacriticScore !== 'number');
    if (missing.length === 0) return;

    let cancelled = false;
    void enrichGamesWithMetacritic(missing).then((scoreMap) => {
      if (cancelled || Object.keys(scoreMap).length === 0) return;
      setGames((prev) =>
        prev.map((g) =>
          typeof g.metacriticScore !== 'number' && typeof scoreMap[g.id] === 'number'
            ? { ...g, metacriticScore: scoreMap[g.id] }
            : g
        )
      );
    });

    return () => {
      cancelled = true;
    };
  }, [games]);

  useEffect(() => {
    const missing = games.filter(
      (g) => !g.coverUrl && !attemptedCoverIdsRef.current.has(g.id)
    );
    if (missing.length === 0) return;

    let cancelled = false;
    const batch = missing.slice(0, 12);
    void enrichGamesWithCovers(batch).then((coverMap) => {
      if (cancelled) return;
      for (const item of batch) {
        attemptedCoverIdsRef.current.add(item.id);
      }
      if (Object.keys(coverMap).length === 0) return;
      setGames((prev) =>
        prev.map((g) =>
          !g.coverUrl && coverMap[g.id] ? { ...g, coverUrl: coverMap[g.id] } : g
        )
      );
    });

    return () => {
      cancelled = true;
    };
  }, [games]);

  const completedGames = useMemo(
    () => games.filter((g) => g.status === 'completed'),
    [games]
  );

  const playerStats = useMemo(
    () => computePlayerGamification(completedGames),
    [completedGames]
  );

  const celebratingGame = useMemo(
    () => games.find((g) => g.id === celebratingGameId) ?? null,
    [games, celebratingGameId]
  );

  const handleUpdateGame = (id: string, patch: Partial<GameItem>) => {
    const existing = games.find((g) => g.id === id);
    const becomingCompleted =
      existing && existing.status !== 'completed' && patch.status === 'completed';
    const becomingDropped =
      existing && existing.status !== 'dropped' && patch.status === 'dropped';
    const becomingCollectionOnly =
      existing && existing.status !== 'collection' && patch.status === 'collection';

    setGames((prev) =>
      prev.map((g) => {
        if (g.id !== id) return g;
        return {
          ...g,
          ...patch,
          completedAt:
            patch.status === 'completed'
              ? g.completedAt ?? new Date().toISOString()
              : patch.status
                ? undefined
                : g.completedAt,
          droppedAt:
            patch.status === 'dropped'
              ? g.droppedAt ?? new Date().toISOString()
              : patch.status
                ? undefined
                : g.droppedAt,
        };
      })
    );

    if (becomingCompleted) {
      setAcceptedGameIds((prev) => prev.filter((item) => item !== id));
      setCelebratingGameId(id);
    } else if (becomingDropped || becomingCollectionOnly) {
      setAcceptedGameIds((prev) => prev.filter((item) => item !== id));
      if (focusedSessionId === id) {
        setFocusedSessionId(null);
      }
    } else if (acceptedGameIds.includes(id)) {
      setFocusedSessionId(id);
    }
  };

  const handleBatchUpdateGames = (updates: Record<string, Partial<GameItem>>) => {
    setGames((prev) => prev.map((g) => (updates[g.id] ? { ...g, ...updates[g.id] } : g)));
    const inactiveIds = new Set(
      Object.entries(updates)
        .filter(([, patch]) => patch.status === 'completed' || patch.status === 'dropped')
        .map(([id]) => id)
    );
    if (inactiveIds.size > 0) {
      setAcceptedGameIds((prev) => prev.filter((item) => !inactiveIds.has(item)));
      if (focusedSessionId && inactiveIds.has(focusedSessionId)) {
        setFocusedSessionId(null);
      }
    }
  };

  const handleAcceptGame = (id: string) => {
    setAcceptedGameIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setFocusedSessionId(id);
    setGames((prev) =>
      prev.map((g) => {
        if (g.id !== id) return g;
        if (g.status === 'completed' || g.status === 'dropped') {
          return {
            ...g,
            status: 'playing',
            playedHours: g.status === 'completed' ? 0 : g.playedHours,
            completedAt: undefined,
            droppedAt: undefined,
          };
        }
        return g.status === 'backlog' || g.status === 'collection'
          ? { ...g, status: 'playing' }
          : g;
      })
    );
  };

  const handleAcceptCombo = (idA: string, idB: string) => {
    setAcceptedGameIds((prev) => {
      const next = [...prev];
      if (!next.includes(idA)) next.push(idA);
      if (!next.includes(idB)) next.push(idB);
      return next;
    });
    setFocusedSessionId(idA);
    setGames((prev) =>
      prev.map((g) =>
        (g.id === idA || g.id === idB) && g.status === 'backlog'
          ? { ...g, status: 'playing' }
          : g
      )
    );
  };

  const handleRemoveAccepted = (id: string) => {
    setAcceptedGameIds((prev) => {
      const next = prev.filter((item) => item !== id);
      if (focusedSessionId === id) {
        setFocusedSessionId(next[0] ?? null);
      }
      return next;
    });
    setGames((prev) =>
      prev.map((g) => (g.id === id && g.status === 'playing' ? { ...g, status: 'backlog' } : g))
    );
  };

  const handleLogSession = (id: string, hoursDelta: number) => {
    const existing = games.find((g) => g.id === id);
    if (!existing) return;

    const target = getTargetHours(existing);
    const nextPlayed = Math.min(target, Math.round((existing.playedHours + hoursDelta) * 10) / 10);
    const finished = nextPlayed >= target - 0.05;

    setGames((prev) =>
      prev.map((g) => {
        if (g.id !== id) return g;
        const gTarget = getTargetHours(g);
        const gNextPlayed = Math.min(gTarget, Math.round((g.playedHours + hoursDelta) * 10) / 10);
        const gFinished = gNextPlayed >= gTarget - 0.05;
        return {
          ...g,
          playedHours: gFinished ? gTarget : gNextPlayed,
          status: gFinished ? 'completed' : 'playing',
          completedAt: gFinished ? g.completedAt ?? new Date().toISOString() : g.completedAt,
        };
      })
    );

    if (finished) {
      setAcceptedGameIds((prev) => {
        const next = prev.filter((item) => item !== id);
        if (focusedSessionId === id || !focusedSessionId) {
          setFocusedSessionId(next[0] ?? null);
        }
        return next;
      });
      setCelebratingGameId(id);
    } else {
      setFocusedSessionId(id);
    }
  };

  const handleSetPlayedHours = (id: string, totalPlayedHours: number) => {
    const existing = games.find((g) => g.id === id);
    if (!existing) return;

    const target = getTargetHours(existing);
    const clamped = Math.max(0, Math.min(target, Math.round(totalPlayedHours * 10) / 10));
    const finished = clamped >= target - 0.05;

    setGames((prev) =>
      prev.map((g) => {
        if (g.id !== id) return g;
        const gTarget = getTargetHours(g);
        const gClamped = Math.max(0, Math.min(gTarget, Math.round(totalPlayedHours * 10) / 10));
        const gFinished = gClamped >= gTarget - 0.05;
        return {
          ...g,
          playedHours: gFinished ? gTarget : gClamped,
          status: gFinished ? 'completed' : 'playing',
          completedAt: gFinished ? g.completedAt ?? new Date().toISOString() : g.completedAt,
        };
      })
    );

    if (finished) {
      setAcceptedGameIds((prev) => {
        const next = prev.filter((item) => item !== id);
        if (focusedSessionId === id || !focusedSessionId) {
          setFocusedSessionId(next[0] ?? null);
        }
        return next;
      });
      setCelebratingGameId(id);
    } else {
      setFocusedSessionId(id);
    }
  };

  const handleMarkCompleted = (id: string) => {
    setGames((prev) =>
      prev.map((g) => {
        if (g.id !== id) return g;
        return {
          ...g,
          playedHours: getTargetHours(g),
          status: 'completed',
          completedAt: new Date().toISOString(),
          droppedAt: undefined,
        };
      })
    );
    setAcceptedGameIds((prev) => prev.filter((item) => item !== id));
    if (focusedSessionId === id) {
      setFocusedSessionId(null);
    }
    setCelebratingGameId(id);
  };

  const handleDropGame = (id: string) => {
    setGames((prev) =>
      prev.map((g) =>
        g.id === id
          ? {
              ...g,
              status: 'dropped',
              droppedAt: new Date().toISOString(),
              completedAt: undefined,
            }
          : g
      )
    );
    setAcceptedGameIds((prev) => prev.filter((item) => item !== id));
    if (focusedSessionId === id) {
      setFocusedSessionId(null);
    }
  };

  const handleSaveCompletionRating = (id: string, rating: number) => {
    setGames((prev) => prev.map((g) => (g.id === id ? { ...g, rating } : g)));
    setCelebratingGameId(null);
  };

  const handleReopenGame = (id: string) => {
    setGames((prev) =>
      prev.map((g) => {
        if (g.id !== id) return g;
        const target = getTargetHours(g);
        const keepPlayed =
          (g.status === 'dropped' || g.status === 'collection') &&
          g.playedHours > 0 &&
          g.playedHours < target
            ? g.playedHours
            : 0;
        return {
          ...g,
          status: 'backlog',
          playedHours: keepPlayed,
          completedAt: undefined,
          droppedAt: undefined,
        };
      })
    );
  };

  const handleMoveToCollection = (id: string) => {
    setGames((prev) =>
      prev.map((g) => {
        if (g.id !== id) return g;
        return {
          ...g,
          status: 'collection',
          completedAt: undefined,
          droppedAt: undefined,
        };
      })
    );
    setAcceptedGameIds((prev) => prev.filter((item) => item !== id));
    if (focusedSessionId === id) {
      setFocusedSessionId(null);
    }
  };

  const handleRequestDeleteGame = (id: string) => {
    setPendingDelete({ ids: [id] });
  };

  const handleRequestDeleteGames = (ids: string[], onConfirmed?: () => void) => {
    if (ids.length === 0) return;
    setPendingDelete({ ids, onConfirmed });
  };

  const handleConfirmDelete = () => {
    if (!pendingDelete) return;
    const deleteSet = new Set(pendingDelete.ids);
    setGames((prev) => prev.filter((g) => !deleteSet.has(g.id)));
    setAcceptedGameIds((prev) => prev.filter((item) => !deleteSet.has(item)));
    if (celebratingGameId && deleteSet.has(celebratingGameId)) {
      setCelebratingGameId(null);
    }
    if (focusedSessionId && deleteSet.has(focusedSessionId)) {
      setFocusedSessionId(null);
    }
    pendingDelete.onConfirmed?.();
    setPendingDelete(null);
  };

  const pendingDeleteTitles = useMemo(() => {
    if (!pendingDelete) return [];
    const idSet = new Set(pendingDelete.ids);
    return games.filter((g) => idSet.has(g.id)).map((g) => g.title);
  }, [pendingDelete, games]);

  const handleAddSingle = (
    input: Omit<GameItem, 'id' | 'orderIndex' | 'status' | 'playedHours'> & {
      status?: AddInitialStatus;
    }
  ) => {
    const nextStatus = input.status ?? 'backlog';
    const now = new Date().toISOString();
    setGames((prev) => {
      const baseGame: GameItem = {
        ...input,
        id: `g-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        playedHours: 0,
        status: nextStatus,
        orderIndex: prev.length,
        completedAt: nextStatus === 'completed' ? now : undefined,
        droppedAt: nextStatus === 'dropped' ? now : undefined,
      };
      if (nextStatus === 'completed') {
        baseGame.playedHours = getTargetHours(baseGame);
      }
      return [...prev, baseGame];
    });
    setAddedSignal({ status: nextStatus, nonce: Date.now() });
  };

  const openAddSheet = (defaultStatus: AddInitialStatus = 'backlog') => {
    flushSync(() => {
      setAddDefaultStatus(defaultStatus);
      setIsAddOpen(true);
    });
    const input = document.getElementById('single-title') as HTMLInputElement | null;
    input?.focus({ preventScroll: true });
  };

  const handleExportBackup = () => {
    downloadBackupFile({
      version: 1,
      exportedAt: new Date().toISOString(),
      appName: 'Backlog Trimmer',
      games,
      prefs: {
        preferredSessionHours,
        weeklyBudgetHours,
        strategy,
        acceptedGameIds,
      },
      theme: themeSettings,
      notifications: notificationSettings,
    });
  };

  const handleImportBackup = (payload: BacklogBackupPayload) => {
    setGames(payload.games);
    setPreferredSessionHours(payload.prefs.preferredSessionHours);
    if (typeof payload.prefs.weeklyBudgetHours === 'number') {
      setWeeklyBudgetHours(payload.prefs.weeklyBudgetHours);
    }
    setStrategy(payload.prefs.strategy);
    setAcceptedGameIds(payload.prefs.acceptedGameIds);
    if (payload.theme) {
      setThemeSettings(payload.theme);
    }
    if (payload.notifications) {
      setNotificationSettings(payload.notifications);
    }
    setCelebratingGameId(null);
  };

  const navItems: {
    id: ActiveTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'adesso', label: 'Adesso', icon: GamingControllerIcon },
    { id: 'backlog', label: 'Backlog', icon: GamingLibraryIcon },
    { id: 'collezione', label: 'Collezione', icon: GamingCollectionIcon },
    { id: 'completati', label: 'Completati', icon: GamingTrophyIcon },
  ];

  const isRgbTheme = themeSettings.style === 'rgb';

  return (
    <div className="min-h-screen flex flex-col gaming-bg theme-text relative overflow-x-hidden">
      {/* Top Safe Area + Header */}
      <header className="theme-header backdrop-blur-xl sticky top-0 z-30">
        {/* Solid black bar reserving camera cutout / status bar space on smartphones */}
        <div
          className="w-full bg-black"
          style={{ height: 'env(safe-area-inset-top, 0px)' }}
          aria-hidden="true"
        />
        <div className="h-[2.5px] w-full rgb-led-strip" aria-hidden="true" />
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4">
          {/* Left Zone: Desktop Nav / Mobile Spacer */}
          <div className="flex items-center min-w-0">
            <nav
              className="hidden lg:flex items-center gap-3.5 xl:gap-5"
              aria-label="Navigazione principale"
            >
              {navItems.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`relative font-display text-xs font-bold uppercase tracking-wider xl:tracking-widest whitespace-nowrap shrink-0 py-2 transition-colors duration-200 cursor-pointer ${
                      active ? 'theme-text' : 'theme-text-muted hover:theme-text'
                    }`}
                  >
                    {item.label}
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute bottom-0 left-0 right-0 h-0.5 rgb-led-strip"
                      />
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Center Zone: Centered Brand Title */}
          <button
            type="button"
            onClick={() => setActiveTab('adesso')}
            className="justify-self-center font-display text-base sm:text-lg font-bold uppercase tracking-wider whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5"
          >
            <span className="theme-text">Backlog</span>
            <span className="rgb-text">Trimmer</span>
          </button>

          {/* Right Zone: Install (when web-installable) + Settings Button */}
          <div className="justify-self-end flex items-center gap-1">
            {isInstallable && !isInstalled && (
              <button
                type="button"
                onClick={() => void install()}
                aria-label="Installa app su Android"
                title="Installa app"
                className="min-h-[38px] px-2.5 py-1.5 rgb-active-chip theme-radius-small font-display text-[11px] font-bold uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <GamingDeviceIcon className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Installa</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsSettingsOpen(true)}
              aria-label="Impostazioni"
              title="Impostazioni"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center theme-icon-btn cursor-pointer"
            >
              <GamingSettingsIcon className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-5 pb-36 lg:pb-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 min-w-0">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              >
                {activeTab === 'adesso' && (
                  <AdessoView
                    games={games}
                    plan={plan}
                    preferredSessionHours={preferredSessionHours}
                    weeklyBudgetHours={weeklyBudgetHours}
                    focusedSessionId={focusedSessionId}
                    onFocusSessionGame={setFocusedSessionId}
                    onChangeSessionHours={setPreferredSessionHours}
                    onChangeWeeklyHours={(hours) =>
                      setWeeklyBudgetHours(Math.max(1, Math.min(60, Math.round(hours * 10) / 10)))
                    }
                    onAcceptGame={handleAcceptGame}
                    onAcceptCombo={handleAcceptCombo}
                    onNextCombo={() => setComboVariantIndex((prev) => prev + 1)}
                    onRemoveAccepted={handleRemoveAccepted}
                    onLogSession={handleLogSession}
                    onSetPlayedHours={handleSetPlayedHours}
                    onMarkCompleted={handleMarkCompleted}
                    onUpdateGame={handleUpdateGame}
                    onDropGame={handleDropGame}
                    onReopenGame={handleReopenGame}
                    onDeleteGame={handleRequestDeleteGame}
                  />
                )}

                {activeTab === 'backlog' && (
                  <BacklogView
                    games={games}
                    acceptedGameIds={acceptedGameIds}
                    preferredSessionHours={preferredSessionHours}
                    onStartPlaying={handleAcceptGame}
                    onStopPlaying={handleRemoveAccepted}
                    onFocusPlaying={(id) => {
                      setFocusedSessionId(id);
                      setActiveTab('adesso');
                    }}
                    onUpdateGame={handleUpdateGame}
                    onBatchUpdateGames={handleBatchUpdateGames}
                    onMarkCompleted={handleMarkCompleted}
                    onReopenGame={handleReopenGame}
                    onDeleteGame={handleRequestDeleteGame}
                    onDeleteGames={handleRequestDeleteGames}
                    onDropGame={handleDropGame}
                    onMoveToCollection={handleMoveToCollection}
                    onRestoreDemo={() => {
                      setGames(DEFAULT_GAMES);
                      setAcceptedGameIds([]);
                    }}
                    onOpenAddSheet={() => openAddSheet('backlog')}
                  />
                )}

                {activeTab === 'collezione' && (
                  <CollectionView
                    games={games}
                    acceptedGameIds={acceptedGameIds}
                    addedSignal={addedSignal}
                    onStartPlaying={handleAcceptGame}
                    onStopPlaying={handleRemoveAccepted}
                    onFocusPlaying={(id) => {
                      setFocusedSessionId(id);
                      setActiveTab('adesso');
                    }}
                    onUpdateGame={handleUpdateGame}
                    onMarkCompleted={handleMarkCompleted}
                    onDropGame={handleDropGame}
                    onReopenGame={handleReopenGame}
                    onMoveToBacklog={handleReopenGame}
                    onMoveToCollection={handleMoveToCollection}
                    onDeleteGame={handleRequestDeleteGame}
                    onOpenAddSheet={(status) => openAddSheet(status ?? 'collection')}
                  />
                )}

                {activeTab === 'completati' && (
                  <CompletedView
                    games={games}
                    onSaveRating={(id, rating) =>
                      setGames((prev) => prev.map((g) => (g.id === id ? { ...g, rating } : g)))
                    }
                    onUpdateGame={handleUpdateGame}
                    onStartPlaying={handleAcceptGame}
                    onFocusPlaying={(id) => {
                      setFocusedSessionId(id);
                      setActiveTab('adesso');
                    }}
                    onDropGame={handleDropGame}
                    onReopenGame={handleReopenGame}
                    onDeleteGame={handleRequestDeleteGame}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Desktop Summary Companion */}
          <aside className="hidden lg:block lg:col-span-4 space-y-5 sticky top-20">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, ease: [0.25, 0.1, 0.25, 1] }}
              className="glass-panel hud-corners p-5 space-y-3"
            >
              <h3 className="font-display text-sm font-bold uppercase tracking-wider rgb-text text-center">
                Riepilogo libreria
              </h3>
              <div className="space-y-2 text-[13px]">
                <div className="flex items-center justify-between py-1">
                  <span className="theme-text-muted">In sessione ora</span>
                  <span className="font-mono tabular-nums font-bold rgb-text">
                    {plan.acceptedGames.length}{' '}
                    {plan.acceptedGames.length === 1 ? 'gioco' : 'giochi'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="theme-text-muted">Giochi nel backlog</span>
                  <span className="font-mono tabular-nums font-semibold theme-text-secondary">
                    {plan.summary.activeCount} attivi
                  </span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="theme-text-muted">Ore rimanenti totali</span>
                  <span className="font-mono tabular-nums font-semibold theme-text-secondary">
                    {formatHoursShort(plan.summary.totalRemainingHours)}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1 border-t theme-border pt-2">
                  <span className="theme-text-muted">Ore libere / settimana</span>
                  <span className="font-mono tabular-nums font-semibold rgb-text">
                    {formatHoursLabel(weeklyBudgetHours)}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="theme-text-muted">Durata media sessione</span>
                  <span className="font-mono tabular-nums font-semibold theme-text-secondary">
                    {formatHoursLabel(preferredSessionHours)}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="theme-text-muted">Giochi completati</span>
                  <span className="font-mono tabular-nums font-semibold theme-text-secondary">
                    {plan.summary.completedCount}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="theme-text-muted">Giochi droppati</span>
                  <span className="font-mono tabular-nums font-semibold theme-text-secondary">
                    {plan.summary.droppedCount}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="theme-text-muted">Solo in collezione</span>
                  <span className="font-mono tabular-nums font-semibold theme-text-secondary">
                    {games.filter((g) => g.status === 'collection').length}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1 border-t theme-border pt-2">
                  <span className="theme-text-muted">Livello giocatore</span>
                  <button
                    type="button"
                    onClick={() => setActiveTab('completati')}
                    className="font-mono tabular-nums font-bold rgb-text hover:underline cursor-pointer"
                  >
                    LV.{playerStats.level} · {playerStats.totalXp} XP
                  </button>
                </div>
              </div>
            </motion.div>
          </aside>
        </div>
      </main>

      {/* Fixed Bottom 4-Tab Thumb Bar */}
      <nav
        aria-label="Menu inferiore"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 theme-nav backdrop-blur-xl pb-safe"
      >
        <div className="grid grid-cols-4 items-center h-15 max-w-lg mx-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative min-h-[48px] flex flex-col items-center justify-center gap-0.5 px-1 transition-colors duration-200 cursor-pointer ${
                  active ? 'theme-text' : 'theme-text-muted hover:theme-text'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 w-10 h-0.5 rgb-led-strip"
                  />
                )}
                <Icon className={`w-5 h-5 ${active ? 'theme-accent' : ''}`} />
                <span
                  className={`font-display text-[10px] sm:text-[11px] font-bold uppercase tracking-normal sm:tracking-wider whitespace-nowrap ${
                    active ? 'rgb-text' : ''
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Bottom-Right Circular + FAB (opens Add Game sheet directly) */}
      <div className="fixed bottom-20 right-4 lg:bottom-8 lg:right-8 z-[45] flex flex-col items-end">
        <motion.button
          type="button"
          whileTap={{ scale: 0.92 }}
          whileHover={{ scale: 1.05 }}
          transition={{ duration: 0.14 }}
          onClick={() => openAddSheet(activeTab === 'collezione' ? 'collection' : 'backlog')}
          aria-label="Aggiungi gioco"
          title="Aggiungi gioco"
          className={`relative w-14 h-14 rounded-full overflow-hidden cursor-pointer ${
            isRgbTheme
              ? 'p-[2px] shadow-[0_0_26px_rgba(0,245,212,0.34),0_0_28px_rgba(241,91,181,0.28)]'
              : 'border theme-border shadow-lg'
          }`}
        >
          {isRgbTheme && (
            <span
              aria-hidden="true"
              className="absolute inset-[-40%] bg-[conic-gradient(from_0deg,_#00f5d4,_#00bbf9,_#9b5de5,_#f15bb5,_#fee440,_#00f5d4)] animate-[spin_3s_linear_infinite]"
            />
          )}
          <span
            className="relative z-10 w-full h-full rounded-full flex items-center justify-center"
            style={{
              backgroundColor: 'var(--app-fab-core)',
              color: 'var(--app-fab-text)',
            }}
          >
            <GamingPlusIcon className="w-6 h-6" />
          </span>
        </motion.button>
      </div>

      <AddGamesSheet
        isOpen={isAddOpen}
        defaultStatus={addDefaultStatus}
        onClose={() => setIsAddOpen(false)}
        onAddSingle={handleAddSingle}
      />

      <CompletionModal
        game={celebratingGame}
        themeStyle={themeSettings.style}
        onSaveRating={handleSaveCompletionRating}
        onClose={() => setCelebratingGameId(null)}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        settings={themeSettings}
        systemThemeSnap={systemThemeSnap}
        notificationSettings={notificationSettings}
        gamesCount={games.length}
        onChange={setThemeSettings}
        onChangeNotifications={setNotificationSettings}
        onTestNotification={() => sendTestNotification(activeSessionGames)}
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
        onClose={() => setIsSettingsOpen(false)}
      />

      <ConfirmDeleteModal
        titles={pendingDeleteTitles}
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
