import React, { useEffect, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Gamepad2, ListChecks, Plus, Settings, Trophy } from 'lucide-react';
import { AddGamesSheet } from './components/AddGamesSheet';
import { AdessoView } from './components/AdessoView';
import { BacklogView } from './components/BacklogView';
import { CompletedView } from './components/CompletedView';
import { CompletionModal } from './components/CompletionModal';
import { ConfirmDeleteModal } from './components/ConfirmDeleteModal';
import { SettingsModal } from './components/SettingsModal';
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

type ActiveTab = 'adesso' | 'backlog' | 'completati';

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
  const [activeTab, setActiveTab] = useState<ActiveTab>('adesso');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isFabMenuOpen, setIsFabMenuOpen] = useState(false);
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

  const [games, setGames] = useState<GameItem[]>(() =>
    loadFromStorage<GameItem[]>(STORAGE_GAMES_KEY, DEFAULT_GAMES)
  );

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
        };
      })
    );

    if (becomingCompleted) {
      setAcceptedGameIds((prev) => prev.filter((item) => item !== id));
      setCelebratingGameId(id);
    } else if (acceptedGameIds.includes(id)) {
      setFocusedSessionId(id);
    }
  };

  const handleBatchUpdateGames = (updates: Record<string, Partial<GameItem>>) => {
    setGames((prev) => prev.map((g) => (updates[g.id] ? { ...g, ...updates[g.id] } : g)));
  };

  const handleAcceptGame = (id: string) => {
    setAcceptedGameIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setFocusedSessionId(id);
    setGames((prev) =>
      prev.map((g) => (g.id === id && g.status === 'backlog' ? { ...g, status: 'playing' } : g))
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
        };
      })
    );
    setAcceptedGameIds((prev) => prev.filter((item) => item !== id));
    setCelebratingGameId(id);
  };

  const handleSaveCompletionRating = (id: string, rating: number) => {
    setGames((prev) => prev.map((g) => (g.id === id ? { ...g, rating } : g)));
    setCelebratingGameId(null);
  };

  const handleReopenGame = (id: string) => {
    setGames((prev) =>
      prev.map((g) =>
        g.id === id
          ? { ...g, status: 'backlog', playedHours: 0, completedAt: undefined }
          : g
      )
    );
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
    input: Omit<GameItem, 'id' | 'orderIndex' | 'status' | 'playedHours'>
  ) => {
    setGames((prev) => [
      ...prev,
      {
        ...input,
        id: `g-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        playedHours: 0,
        status: 'backlog',
        orderIndex: prev.length,
      },
    ]);
  };

  const openAddSheet = () => {
    setIsFabMenuOpen(false);
    flushSync(() => {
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
    { id: 'adesso', label: 'Adesso', icon: Gamepad2 },
    { id: 'backlog', label: 'Backlog', icon: ListChecks },
    { id: 'completati', label: 'Completati', icon: Trophy },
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
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 grid grid-cols-3 items-center gap-2">
          {/* Left Zone: Desktop Nav / Mobile Spacer */}
          <div className="flex items-center">
            <nav
              className="hidden lg:flex items-center gap-6"
              aria-label="Navigazione principale"
            >
              {navItems.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`relative font-display text-xs font-bold uppercase tracking-widest whitespace-nowrap shrink-0 py-2 transition-colors duration-200 cursor-pointer ${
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

          {/* Right Zone: Settings Button */}
          <div className="justify-self-end flex items-center">
            <button
              type="button"
              onClick={() => setIsSettingsOpen(true)}
              aria-label="Impostazioni"
              title="Impostazioni"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center theme-icon-btn cursor-pointer"
            >
              <Settings className="w-5 h-5" />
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
                    onDeleteGame={handleRequestDeleteGame}
                    onDeleteGames={handleRequestDeleteGames}
                    onRestoreDemo={() => {
                      setGames(DEFAULT_GAMES);
                      setAcceptedGameIds([]);
                    }}
                    onOpenAddSheet={openAddSheet}
                  />
                )}

                {activeTab === 'completati' && (
                  <CompletedView
                    games={games}
                    onSaveRating={(id, rating) =>
                      setGames((prev) => prev.map((g) => (g.id === id ? { ...g, rating } : g)))
                    }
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

      {/* Fixed Bottom 3-Tab Thumb Bar */}
      <nav
        aria-label="Menu inferiore"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 theme-nav backdrop-blur-xl pb-safe"
      >
        <div className="grid grid-cols-3 items-center h-15 max-w-lg mx-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors duration-200 cursor-pointer ${
                  active ? 'theme-text' : 'theme-text-muted hover:theme-text'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 w-12 h-0.5 rgb-led-strip"
                  />
                )}
                <Icon className={`w-5 h-5 ${active ? 'theme-accent' : ''}`} />
                <span
                  className={`font-display text-[11px] font-bold uppercase tracking-wider whitespace-nowrap ${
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

      {/* FAB Speed-Dial Backdrop */}
      <AnimatePresence>
        {isFabMenuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setIsFabMenuOpen(false)}
            className="fixed inset-0 z-[44] theme-backdrop backdrop-blur-sm"
            aria-hidden="true"
          />
        )}
      </AnimatePresence>

      {/* Bottom-Right Circular + FAB & Action Menu */}
      <div className="fixed bottom-20 right-4 lg:bottom-8 lg:right-8 z-[45] flex flex-col items-end gap-3">
        <AnimatePresence>
          {isFabMenuOpen && (
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.95 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              role="menu"
              aria-label="Azioni rapide"
              className="flex flex-col items-end gap-2.5"
            >
              <button
                type="button"
                role="menuitem"
                onClick={openAddSheet}
                className="min-h-[48px] pl-4 pr-3 py-2.5 glass-panel-strong theme-text active:scale-[0.98] transition-all flex items-center gap-3 cursor-pointer whitespace-nowrap"
              >
                <span className="font-display text-xs sm:text-sm font-bold uppercase tracking-wider">
                  Aggiungi gioco
                </span>
                <span className="w-8 h-8 theme-radius-small rgb-active-chip flex items-center justify-center shrink-0">
                  <Gamepad2 className="w-4 h-4 stroke-[2.2]" />
                </span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <motion.button
          type="button"
          whileTap={{ scale: 0.92 }}
          whileHover={{ scale: 1.05 }}
          transition={{ duration: 0.14 }}
          onClick={() => setIsFabMenuOpen((open) => !open)}
          aria-label={isFabMenuOpen ? 'Chiudi menu rapido' : 'Apri menu aggiungi'}
          aria-expanded={isFabMenuOpen}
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
            <motion.span
              animate={{ rotate: isFabMenuOpen ? 45 : 0 }}
              transition={{ duration: 0.18, ease: [0.25, 0.1, 0.25, 1] }}
              className="flex items-center justify-center"
            >
              <Plus className="w-6 h-6 stroke-[2.5]" />
            </motion.span>
          </span>
        </motion.button>
      </div>

      <AddGamesSheet
        isOpen={isAddOpen}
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
