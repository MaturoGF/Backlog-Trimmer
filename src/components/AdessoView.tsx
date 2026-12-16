import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronLeft, ChevronRight, Minus, Plus, X } from 'lucide-react';
import {
  GamingChronoIcon,
  GamingComboBladesIcon,
  GamingControllerIcon,
  GamingPlayTriggerIcon,
  GamingQuestDoneIcon,
  GamingQuestTimerIcon,
  GamingRankStarIcon,
} from './GamingIcons';
import { MetacriticSquare } from './MetacriticSquare';
import { GameCoverArt } from './GameCoverArt';
import { GameDetailsModal } from './GameDetailsModal';
import { SESSION_LENGTH_PRESETS, WEEKLY_HOURS_PRESETS } from '../data/presets';
import { BacklogPlan, ComboRecommendation, DynamicProposal, GameItem, PlannedGameResult } from '../types';
import { formatHoursLabel, formatHoursShort } from '../utils/scheduler';

interface AdessoViewProps {
  games: GameItem[];
  plan: BacklogPlan;
  preferredSessionHours: number;
  weeklyBudgetHours: number;
  focusedSessionId: string | null;
  onFocusSessionGame: (gameId: string | null) => void;
  onChangeSessionHours: (hours: number) => void;
  onChangeWeeklyHours: (hours: number) => void;
  onAcceptGame: (gameId: string) => void;
  onAcceptCombo: (gameIdA: string, gameIdB: string) => void;
  onNextCombo?: () => void;
  onRemoveAccepted: (gameId: string) => void;
  onLogSession: (gameId: string, hoursDelta: number) => void;
  onSetPlayedHours: (gameId: string, totalPlayedHours: number) => void;
  onMarkCompleted: (gameId: string) => void;
  onUpdateGame: (gameId: string, patch: Partial<GameItem>) => void;
  onDropGame: (gameId: string) => void;
  onReopenGame: (gameId: string) => void;
  onDeleteGame: (gameId: string) => void;
}

const CUSTOM_HOUR_CHIPS = [0.5, 1, 1.5, 2, 3];
const CALM_EASE = [0.25, 0.1, 0.25, 1] as const;

const SessionProgressGauge: React.FC<{ progressPct: number }> = ({ progressPct }) => {
  const radius = 16;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, progressPct));
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className="relative w-10 h-10 flex items-center justify-center mx-auto shrink-0 select-none"
      aria-label={`Avanzamento ${clamped}%`}
    >
      <svg className="w-10 h-10 -rotate-90" viewBox="0 0 40 40">
        <circle
          cx="20"
          cy="20"
          r={radius}
          fill="none"
          stroke="var(--app-track-bg)"
          strokeWidth="3.5"
        />
        <circle
          cx="20"
          cy="20"
          r={radius}
          fill="none"
          stroke="var(--app-accent)"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          style={{ transition: 'stroke-dashoffset 320ms ease' }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        {clamped > 0 ? (
          <span className="font-mono text-[10px] font-bold tabular-nums theme-text">
            {clamped}%
          </span>
        ) : (
          <GamingControllerIcon className="w-4 h-4 theme-accent" />
        )}
      </div>
    </div>
  );
};

type AdessoSubTab = 'sessioni' | 'ore' | 'combo';

export const AdessoView: React.FC<AdessoViewProps> = ({
  games,
  plan,
  preferredSessionHours,
  weeklyBudgetHours,
  focusedSessionId,
  onFocusSessionGame,
  onChangeSessionHours,
  onChangeWeeklyHours,
  onAcceptGame,
  onAcceptCombo,
  onRemoveAccepted,
  onLogSession,
  onSetPlayedHours,
  onMarkCompleted,
  onUpdateGame,
  onDropGame,
  onReopenGame,
  onDeleteGame,
}) => {
  const { acceptedGames, proposals, combos, orderedPlan, weeklyRecommendation } = plan;

  const [subTab, setSubTab] = useState<AdessoSubTab>(() =>
    acceptedGames.length > 0 ? 'sessioni' : 'ore'
  );
  const [hoursEditorId, setHoursEditorId] = useState<string | null>(null);
  const [totalHoursInput, setTotalHoursInput] = useState<string>('0');
  const [activeProposalIdx, setActiveProposalIdx] = useState(0);
  const [activeComboIdx, setActiveComboIdx] = useState(0);
  const [carouselPaused, setCarouselPaused] = useState(false);
  const [selectedGameId, setSelectedGameId] = useState<string | null>(null);

  const carouselRef = useRef<HTMLDivElement | null>(null);
  const comboCarouselRef = useRef<HTMLDivElement | null>(null);
  const sessionCarouselRef = useRef<HTMLDivElement | null>(null);
  const resumeTimerRef = useRef<number | null>(null);
  const scrollBehaviorRef = useRef<'smooth' | 'auto'>('auto');
  const isManualScrollingRef = useRef(false);
  const manualScrollTimerRef = useRef<number | null>(null);

  const activeSessionIdx = Math.max(
    0,
    acceptedGames.findIndex((item) => item.game.id === focusedSessionId)
  );

  const scrollSessionToIndex = (index: number, behavior: ScrollBehavior = 'smooth') => {
    const container = sessionCarouselRef.current;
    if (!container || acceptedGames.length === 0) return;
    const bounded = Math.max(0, Math.min(acceptedGames.length - 1, index));
    const child = container.children[bounded] as HTMLElement | undefined;
    if (!child) return;
    const targetLeft =
      acceptedGames.length === 1
        ? 0
        : child.offsetLeft -
          container.offsetLeft -
          (container.clientWidth - child.offsetWidth) / 2;
    container.scrollTo({
      left: Math.max(0, targetLeft),
      behavior,
    });
  };

  useLayoutEffect(() => {
    if (acceptedGames.length <= 1 || isManualScrollingRef.current) return;
    const targetIdx = acceptedGames.findIndex((item) => item.game.id === focusedSessionId);
    if (targetIdx >= 0) {
      scrollSessionToIndex(targetIdx, scrollBehaviorRef.current);
      scrollBehaviorRef.current = 'auto';
    }
  }, [acceptedGames, focusedSessionId, hoursEditorId]);

  const handleSessionScroll = () => {
    const container = sessionCarouselRef.current;
    if (!container || acceptedGames.length <= 1) return;

    isManualScrollingRef.current = true;
    if (manualScrollTimerRef.current !== null) {
      window.clearTimeout(manualScrollTimerRef.current);
    }
    manualScrollTimerRef.current = window.setTimeout(() => {
      isManualScrollingRef.current = false;
    }, 180);

    const centerX = container.scrollLeft + container.clientWidth / 2;
    let closestIdx = 0;
    let minDiff = Infinity;
    for (let i = 0; i < container.children.length; i += 1) {
      const child = container.children[i] as HTMLElement;
      const childCenter = child.offsetLeft - container.offsetLeft + child.offsetWidth / 2;
      const diff = Math.abs(childCenter - centerX);
      if (diff < minDiff) {
        minDiff = diff;
        closestIdx = i;
      }
    }
    const matchedGame = acceptedGames[closestIdx];
    if (matchedGame && matchedGame.game.id !== focusedSessionId) {
      onFocusSessionGame(matchedGame.game.id);
    }
  };

  const stepActiveSession = (delta: number) => {
    if (acceptedGames.length <= 1) return;
    const nextIdx = (activeSessionIdx + delta + acceptedGames.length) % acceptedGames.length;
    const nextGame = acceptedGames[nextIdx];
    if (!nextGame) return;
    scrollBehaviorRef.current = 'smooth';
    onFocusSessionGame(nextGame.game.id);
    scrollSessionToIndex(nextIdx, 'smooth');
  };

  const scrollToProposal = (targetIndex: number) => {
    const container = carouselRef.current;
    if (!container || proposals.length === 0) return;
    const bounded = ((targetIndex % proposals.length) + proposals.length) % proposals.length;
    const child = container.children[bounded] as HTMLElement | undefined;
    if (child) {
      container.scrollTo({
        left: child.offsetLeft - container.offsetLeft,
        behavior: 'smooth',
      });
    }
    setActiveProposalIdx(bounded);
  };

  const pauseTemporarily = () => {
    setCarouselPaused(true);
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
    }
    resumeTimerRef.current = window.setTimeout(() => {
      setCarouselPaused(false);
    }, 7000);
  };

  useEffect(() => {
    setActiveProposalIdx(0);
    if (carouselRef.current) {
      carouselRef.current.scrollTo({ left: 0, behavior: 'smooth' });
    }
  }, [proposals.length]);

  useEffect(() => {
    if (proposals.length <= 1 || carouselPaused) return;
    const id = window.setInterval(() => {
      setActiveProposalIdx((prev) => {
        const next = (prev + 1) % proposals.length;
        const container = carouselRef.current;
        const child = container?.children[next] as HTMLElement | undefined;
        if (container && child) {
          container.scrollTo({
            left: child.offsetLeft - container.offsetLeft,
            behavior: 'smooth',
          });
        }
        return next;
      });
    }, 4500);
    return () => window.clearInterval(id);
  }, [proposals.length, carouselPaused]);

  useEffect(() => {
    return () => {
      if (resumeTimerRef.current !== null) {
        window.clearTimeout(resumeTimerRef.current);
      }
      if (manualScrollTimerRef.current !== null) {
        window.clearTimeout(manualScrollTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setActiveComboIdx(0);
    if (comboCarouselRef.current) {
      comboCarouselRef.current.scrollTo({ left: 0, behavior: 'smooth' });
    }
  }, [combos.length]);

  useEffect(() => {
    if (subTab === 'ore') {
      setActiveProposalIdx(0);
    } else if (subTab === 'combo') {
      setActiveComboIdx(0);
    }
  }, [subTab]);

  const scrollToCombo = (targetIndex: number) => {
    const container = comboCarouselRef.current;
    if (!container || combos.length === 0) return;
    const bounded = ((targetIndex % combos.length) + combos.length) % combos.length;
    const child = container.children[bounded] as HTMLElement | undefined;
    if (child) {
      const targetLeft =
        combos.length === 1
          ? 0
          : child.offsetLeft -
            container.offsetLeft -
            (container.clientWidth - child.offsetWidth) / 2;
      container.scrollTo({
        left: Math.max(0, targetLeft),
        behavior: 'smooth',
      });
    }
    setActiveComboIdx(bounded);
  };

  const handleComboScroll = () => {
    const container = comboCarouselRef.current;
    if (!container || combos.length === 0) return;
    const centerX = container.scrollLeft + container.clientWidth / 2;
    let closestIdx = 0;
    let minDiff = Infinity;
    for (let i = 0; i < container.children.length; i += 1) {
      const child = container.children[i] as HTMLElement;
      const childCenter = child.offsetLeft - container.offsetLeft + child.offsetWidth / 2;
      const diff = Math.abs(childCenter - centerX);
      if (diff < minDiff) {
        minDiff = diff;
        closestIdx = i;
      }
    }
    if (closestIdx !== activeComboIdx) {
      setActiveComboIdx(closestIdx);
    }
  };

  const handleCarouselScroll = () => {
    const container = carouselRef.current;
    if (!container || proposals.length === 0) return;
    const scrollLeft = container.scrollLeft;
    let closestIdx = 0;
    let minDiff = Infinity;
    for (let i = 0; i < container.children.length; i += 1) {
      const child = container.children[i] as HTMLElement;
      const diff = Math.abs(child.offsetLeft - container.offsetLeft - scrollLeft);
      if (diff < minDiff) {
        minDiff = diff;
        closestIdx = i;
      }
    }
    if (closestIdx !== activeProposalIdx) {
      setActiveProposalIdx(closestIdx);
    }
  };

  const handleOpenHoursEditor = (item: PlannedGameResult) => {
    scrollBehaviorRef.current = 'auto';
    onFocusSessionGame(item.game.id);
    if (hoursEditorId === item.game.id) {
      setHoursEditorId(null);
      return;
    }
    setHoursEditorId(item.game.id);
    setTotalHoursInput(String(item.game.playedHours));
  };

  const handleSaveTotalHours = (e: React.FormEvent, item: PlannedGameResult) => {
    e.preventDefault();
    const val = parseFloat(totalHoursInput.replace(',', '.'));
    if (Number.isNaN(val) || val < 0) return;
    scrollBehaviorRef.current = 'auto';
    onFocusSessionGame(item.game.id);
    onSetPlayedHours(item.game.id, Math.round(val * 10) / 10);
    setHoursEditorId(null);
  };

  const renderAcceptedCard = (item: PlannedGameResult, idx: number) => {
    const progressPct = Math.min(
      100,
      Math.round((item.game.playedHours / Math.max(0.5, item.targetHours)) * 100)
    );
    const defaultSession = Math.min(item.remainingHours, preferredSessionHours);
    const isEditorOpen = hoursEditorId === item.game.id;
    const isMulti = acceptedGames.length > 1;
    const isFocused = idx === activeSessionIdx;

    return (
      <article
        key={item.game.id}
        className={`${
          isMulti ? 'w-[92%] sm:w-[94%] shrink-0 snap-center' : 'w-full'
        } glass-panel-strong session-spotlight-bg hud-corners overflow-hidden transition-opacity duration-200 relative ${
          isMulti && !isFocused ? 'opacity-80' : 'opacity-100'
        }`}
      >
        {/* Top Luminous Strip */}
        <div className="h-[2.5px] w-full rgb-led-strip" aria-hidden="true" />

        {/* Discreet top-right remove button */}
        <button
          type="button"
          onClick={() => onRemoveAccepted(item.game.id)}
          aria-label={`Togli ${item.game.title} da in sessione ora`}
          title="Togli da in sessione"
          className="absolute top-2.5 right-2.5 z-10 min-h-[36px] min-w-[36px] flex items-center justify-center glass-btn-soft cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-3.5 sm:gap-4 text-left pr-9">
            <button
              type="button"
              onClick={() => setSelectedGameId(item.game.id)}
              aria-label={`Dettagli di ${item.game.title}`}
              className="shrink-0 cursor-pointer rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
            >
              <GameCoverArt
                game={item.game}
                className="w-16 sm:w-20 shadow-lg hover:scale-[1.03] transition-transform"
              />
            </button>

            <div className="flex-1 min-w-0 space-y-1">
              <div className="flex items-center gap-1.5 flex-wrap text-[11px] font-display font-bold uppercase tracking-widest">
                <span className="rgb-text">In sessione ora</span>
                {isMulti && (
                  <>
                    <span className="theme-text-muted" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono tabular-nums theme-text-secondary">
                      {idx + 1} / {acceptedGames.length}
                    </span>
                  </>
                )}
              </div>

              <h2 className="font-display text-lg sm:text-xl font-bold uppercase tracking-wide theme-text leading-snug line-clamp-2">
                {item.game.title}
              </h2>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-mono tabular-nums theme-text-secondary">
                <span>
                  {item.game.playedHours > 0
                    ? `${formatHoursShort(item.game.playedHours)} / ${formatHoursShort(
                        item.targetHours
                      )} · `
                    : ''}
                  {formatHoursLabel(item.remainingHours)} rimaste
                </span>
                <span className="theme-text-muted" aria-hidden="true">
                  ·
                </span>
                <span>
                  {item.sessionsCount} {item.sessionsCount === 1 ? 'sessione' : 'sessioni'}
                </span>
                {typeof item.game.metacriticScore === 'number' && (
                  <>
                    <span className="theme-text-muted" aria-hidden="true">
                      ·
                    </span>
                    <MetacriticSquare score={item.game.metacriticScore} size="xs" />
                  </>
                )}
              </div>
            </div>

            <div className="hidden sm:block shrink-0">
              <SessionProgressGauge progressPct={progressPct} />
            </div>
          </div>

          {/* Slim progress track + % indicator */}
          <div className="flex items-center gap-2.5 max-w-md mx-auto">
            <div className="flex-1 h-1.5 theme-track rounded-full overflow-hidden">
              <div
                className="h-full rgb-led-bar rounded-full transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <span className="sm:hidden font-mono text-[11px] font-bold tabular-nums theme-text-secondary shrink-0">
              {progressPct}%
            </span>
          </div>

          {/* Compact centered action row */}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1 border-t theme-border">
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={() => {
                scrollBehaviorRef.current = 'auto';
                onFocusSessionGame(item.game.id);
                onLogSession(item.game.id, defaultSession);
              }}
              className="min-h-[40px] px-3.5 py-2 glass-btn-primary text-xs font-bold uppercase tracking-wider cursor-pointer whitespace-nowrap"
            >
              +1 Sessione ({formatHoursShort(defaultSession)})
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={() => handleOpenHoursEditor(item)}
              aria-expanded={isEditorOpen}
              className={`min-h-[40px] px-3 py-2 text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                isEditorOpen
                  ? 'rgb-active-chip theme-radius-control'
                  : 'glass-btn-soft'
              }`}
            >
              <GamingChronoIcon className="w-3.5 h-3.5" />
              <span>Ore</span>
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={() => onMarkCompleted(item.game.id)}
              className="min-h-[40px] px-3 py-2 glass-btn-soft text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <GamingQuestDoneIcon className="w-3.5 h-3.5 theme-accent" />
              <span>Finito</span>
            </motion.button>
          </div>

          <AnimatePresence>
            {isEditorOpen && (
              <motion.form
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2, ease: CALM_EASE }}
                onSubmit={(e) => handleSaveTotalHours(e, item)}
                className="p-3 glass-well space-y-2.5 text-center"
              >
                <div className="relative flex items-center justify-center min-h-[28px]">
                  <span className="font-display text-xs font-bold uppercase tracking-wider theme-text-secondary text-center">
                    Aggiorna ore giocate
                  </span>
                  <button
                    type="button"
                    onClick={() => setHoursEditorId(null)}
                    className="absolute right-0 text-xs font-semibold theme-text-muted hover:theme-text cursor-pointer"
                  >
                    Chiudi
                  </button>
                </div>

                {/* Quick session delta chips */}
                <div className="flex items-center justify-center gap-1.5 flex-wrap">
                  {CUSTOM_HOUR_CHIPS.map((h) => (
                    <button
                      key={h}
                      type="button"
                      onClick={() => {
                        scrollBehaviorRef.current = 'auto';
                        onFocusSessionGame(item.game.id);
                        onLogSession(item.game.id, h);
                        setHoursEditorId(null);
                      }}
                      className="min-h-[36px] px-3 py-1 glass-btn-soft font-display text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      +{formatHoursShort(h)}
                    </button>
                  ))}
                </div>

                {/* Direct total played hours input */}
                <div className="pt-2 border-t theme-border space-y-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider theme-text-muted block">
                    Totale giocate finora (su {formatHoursShort(item.targetHours)})
                  </span>
                  <div className="flex items-center justify-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        const cur = parseFloat(totalHoursInput.replace(',', '.')) || 0;
                        setTotalHoursInput(
                          String(Math.max(0, Math.round((cur - 0.5) * 10) / 10))
                        );
                      }}
                      aria-label="Riduci ore giocate di mezz'ora"
                      className="min-h-[40px] min-w-[40px] glass-btn-soft flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>

                    <input
                      type="number"
                      min="0"
                      max={item.targetHours}
                      step="0.5"
                      value={totalHoursInput}
                      onChange={(e) => setTotalHoursInput(e.target.value)}
                      aria-label="Totale ore giocate finora"
                      className="w-20 min-h-[40px] px-2.5 py-1.5 theme-input text-center font-mono text-sm font-bold"
                    />

                    <button
                      type="button"
                      onClick={() => {
                        const cur = parseFloat(totalHoursInput.replace(',', '.')) || 0;
                        setTotalHoursInput(
                          String(
                            Math.min(item.targetHours, Math.round((cur + 0.5) * 10) / 10)
                          )
                        );
                      }}
                      aria-label="Aumenta ore giocate di mezz'ora"
                      className="min-h-[40px] min-w-[40px] glass-btn-soft flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>

                    <button
                      type="submit"
                      className="min-h-[40px] px-4 py-1.5 glass-btn-primary text-xs font-bold uppercase tracking-wider cursor-pointer"
                    >
                      Salva
                    </button>
                  </div>
                </div>
              </motion.form>
            )}
          </AnimatePresence>
        </div>
      </article>
    );
  };

  const renderProposalCard = (prop: DynamicProposal, idx: number) => {
    const item = prop.planned;

    return (
      <motion.div
        key={prop.id}
        initial={{ opacity: 0, x: 16 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.24, delay: idx * 0.04, ease: CALM_EASE }}
        className={`w-[84%] sm:w-[305px] shrink-0 snap-center glass-panel p-4 sm:p-5 flex flex-col items-center justify-between gap-3.5 text-center transition-colors ${
          proposals.length === 1 ? 'mx-auto' : ''
        }`}
      >
        <div className="space-y-2.5 w-full">
          {prop.isRecommended && (
            <div className="flex justify-center">
              <span className="inline-flex items-center justify-center gap-1 px-2.5 py-0.5 theme-radius-small rgb-active-chip font-display text-[10px] font-bold uppercase tracking-widest">
                <GamingRankStarIcon className="w-3 h-3" />
                <span>Consigliato</span>
              </span>
            </div>
          )}

          <div className="flex items-center gap-3 text-left w-full">
            <button
              type="button"
              onClick={() => setSelectedGameId(item.game.id)}
              aria-label={`Dettagli di ${item.game.title}`}
              className="shrink-0 cursor-pointer rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
            >
              <GameCoverArt
                game={item.game}
                className="w-14 sm:w-16 shadow-md hover:scale-[1.03] transition-transform"
              />
            </button>

            <div className="flex-1 min-w-0 space-y-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-display text-[11px] font-bold uppercase tracking-wider rgb-text">
                  {prop.kicker}
                </span>
                <span className="theme-text-muted" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono tabular-nums text-xs font-bold shrink-0 theme-text-secondary">
                  {formatHoursShort(item.remainingHours)}
                </span>
                {typeof item.game.metacriticScore === 'number' && !prop.kicker.includes('MC ') && (
                  <>
                    <span className="theme-text-muted" aria-hidden="true">
                      ·
                    </span>
                    <MetacriticSquare score={item.game.metacriticScore} size="xs" />
                  </>
                )}
              </div>

              <h3 className="font-display text-base sm:text-lg font-bold uppercase tracking-wide theme-text leading-snug line-clamp-2">
                {item.game.title}
              </h3>

              <p className="text-xs font-semibold theme-text-secondary truncate">
                {item.sessionLabel}
              </p>
            </div>
          </div>

          <p className="text-[13px] theme-text-muted leading-relaxed line-clamp-2 text-center border-t theme-border pt-2">
            {prop.reason}
          </p>
        </div>

        <motion.button
          type="button"
          whileTap={{ scale: 0.98 }}
          onClick={() => {
            scrollBehaviorRef.current = 'smooth';
            onAcceptGame(item.game.id);
            setSubTab('sessioni');
          }}
          className="w-full min-h-[44px] px-4 py-2 glass-btn-primary text-sm font-bold uppercase tracking-widest inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <GamingPlayTriggerIcon className="w-4 h-4" />
          <span>Gioca</span>
        </motion.button>
      </motion.div>
    );
  };

  const hasActiveGames = acceptedGames.length > 0;
  const acceptedSet = new Set(acceptedGames.map((a) => a.game.id));

  const activeSessionSection = hasActiveGames ? (
    <motion.section
      key="active-session-section"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: CALM_EASE }}
      className="space-y-3"
    >
      <div className="space-y-3">
        {acceptedGames.length > 1 && (
          <div className="flex items-center justify-between gap-2 px-0.5">
            <button
              type="button"
              onClick={() => stepActiveSession(-1)}
              aria-label="Gioco in sessione precedente"
              className="min-h-[40px] min-w-[40px] glass-btn-soft flex items-center justify-center cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <p className="font-display text-xs font-bold uppercase tracking-widest theme-text-secondary text-center">
              Sessioni attive · {acceptedGames.length} giochi
            </p>
            <button
              type="button"
              onClick={() => stepActiveSession(1)}
              aria-label="Gioco in sessione successivo"
              className="min-h-[40px] min-w-[40px] glass-btn-soft flex items-center justify-center cursor-pointer shrink-0"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        <div
          ref={sessionCarouselRef}
          onScroll={handleSessionScroll}
          className={
            acceptedGames.length > 1
              ? 'flex gap-3 overflow-x-auto snap-x snap-mandatory scroll-smooth touch-pan-x no-scrollbar pb-1'
              : 'block'
          }
        >
          {acceptedGames.map((item, idx) => renderAcceptedCard(item, idx))}
        </div>

        {acceptedGames.length > 1 && (
          <div className="flex items-center justify-center gap-1.5 pt-0.5">
            {acceptedGames.map((item, idx) => {
              const active = idx === activeSessionIdx;
              return (
                <button
                  key={item.game.id}
                  type="button"
                  onClick={() => {
                    scrollBehaviorRef.current = 'smooth';
                    onFocusSessionGame(item.game.id);
                    scrollSessionToIndex(idx, 'smooth');
                  }}
                  aria-label={`Vai a ${item.game.title}`}
                  className={`h-1.5 transition-all duration-200 cursor-pointer ${
                    active ? 'w-8 rgb-led-strip' : 'w-2 theme-track hover:opacity-80'
                  }`}
                />
              );
            })}
          </div>
        )}
      </div>
    </motion.section>
  ) : null;

  const renderComboCard = (comboItem: ComboRecommendation) => (
    <div
      key={comboItem.id}
      className={`${
        combos.length > 1 ? 'w-[92%] sm:w-[460px] shrink-0 snap-center' : 'w-full'
      } glass-panel-strong session-spotlight-bg p-4 sm:p-5 space-y-3.5 text-center flex flex-col justify-between`}
    >
      <div className="space-y-1.5 flex flex-col items-center text-center">
        <span className="inline-flex items-center justify-center px-3 py-1 theme-radius-small rgb-active-chip font-display text-[11px] font-bold uppercase tracking-widest">
          {comboItem.strategyLabel}
        </span>
        <p className="text-[13px] theme-text-muted max-w-md mx-auto">
          Con sessioni da{' '}
          <strong className="font-mono theme-text">
            {formatHoursLabel(comboItem.eveningTotalHours)}
          </strong>{' '}
          chiudi{' '}
          <strong className="theme-text">{comboItem.firstToFinishTitle}</strong> in{' '}
          <strong className="font-mono rgb-text">
            {comboItem.firstToFinishEvenings}{' '}
            {comboItem.firstToFinishEvenings === 1 ? 'sessione' : 'sessioni'}
          </strong>
          .
        </p>
      </div>

      {/* Paired 2-game inner boxes */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {comboItem.games.map((entry) => {
          const isInSession = acceptedSet.has(entry.planned.game.id);
          return (
            <div
              key={entry.planned.game.id}
              className="p-3 glass-well flex flex-col justify-between gap-2.5"
            >
              <div className="flex items-center gap-2.5 text-left w-full">
                <button
                  type="button"
                  onClick={() => setSelectedGameId(entry.planned.game.id)}
                  aria-label={`Dettagli di ${entry.planned.game.title}`}
                  className="shrink-0 cursor-pointer rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
                >
                  <GameCoverArt
                    game={entry.planned.game}
                    className="w-12 shadow-sm hover:scale-[1.03] transition-transform"
                    dense
                  />
                </button>

                <div className="flex-1 min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-display text-[10px] font-bold uppercase tracking-wider rgb-text">
                      {entry.finishesFirst ? 'Finisce prima' : 'Gioco principale'}
                    </span>
                    <span className="theme-text-muted" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono tabular-nums text-[11px] font-bold theme-text-secondary">
                      {formatHoursShort(entry.planned.remainingHours)}
                    </span>
                    {typeof entry.planned.game.metacriticScore === 'number' && (
                      <>
                        <span className="theme-text-muted" aria-hidden="true">
                          ·
                        </span>
                        <MetacriticSquare score={entry.planned.game.metacriticScore} size="xs" />
                      </>
                    )}
                  </div>

                  <h3 className="font-display text-sm font-bold uppercase tracking-wide theme-text leading-snug line-clamp-2">
                    {entry.planned.game.title}
                  </h3>

                  <p className="text-[11px] theme-text-muted">
                    <strong className="font-mono theme-text-secondary">
                      {formatHoursShort(entry.hoursPerEvening)} / sessione
                    </strong>{' '}
                    · ~{entry.eveningsToFinish}{' '}
                    {entry.eveningsToFinish === 1 ? 'sessione' : 'sessioni'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={isInSession}
                onClick={() => {
                  scrollBehaviorRef.current = 'smooth';
                  onAcceptGame(entry.planned.game.id);
                }}
                className={`w-full min-h-[38px] px-3 py-1.5 text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 transition-colors ${
                  isInSession
                    ? 'rgb-active-chip theme-radius-control opacity-90 cursor-default'
                    : 'glass-btn-soft cursor-pointer'
                }`}
              >
                {isInSession ? (
                  <>
                    <GamingQuestDoneIcon className="w-3.5 h-3.5" />
                    <span>In sessione</span>
                  </>
                ) : (
                  <>
                    <GamingPlayTriggerIcon className="w-3.5 h-3.5" />
                    <span>Gioca questo</span>
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>

      {!comboItem.bothAlreadyAccepted && (
        <motion.button
          type="button"
          whileTap={{ scale: 0.98 }}
          onClick={() => {
            scrollBehaviorRef.current = 'smooth';
            onAcceptCombo(
              comboItem.games[0].planned.game.id,
              comboItem.games[1].planned.game.id
            );
            setSubTab('sessioni');
          }}
          className="w-full min-h-[44px] px-4 py-2 glass-btn-primary text-xs sm:text-sm font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <GamingPlayTriggerIcon className="w-4 h-4" />
          <span>Avvia combo (entrambi in sessione)</span>
        </motion.button>
      )}
    </div>
  );

  const comboSection =
    combos.length > 0 ? (
      <motion.section
        key="combo-recommendation-section"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, delay: 0.1, ease: CALM_EASE }}
        className="glass-panel hud-corners p-5 sm:p-6 space-y-4 text-center"
      >
        <div className="flex flex-col items-center text-center gap-1.5">
          <div className="flex items-center justify-center gap-2">
            <GamingComboBladesIcon className="w-4 h-4 theme-accent" />
            <span className="font-display text-xs font-bold uppercase tracking-[0.16em] rgb-text">
              Consiglio Combo · Opzionale
            </span>
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-bold uppercase tracking-wide theme-text leading-tight text-balance">
            Abbinamento rapido per alternare
          </h2>
          <p className="text-[13px] theme-text-muted max-w-md mx-auto">
            {combos.length}{' '}
            {combos.length === 1 ? 'combinazione mirata' : 'combinazioni intelligenti'} per
            alternare due titoli senza stancarti.
          </p>
        </div>

        {/* Compact centered session length switcher */}
        <div className="flex flex-col items-center gap-2">
          <span className="font-display text-[11px] font-bold uppercase tracking-wider theme-text-muted">
            Durata media sessione:
          </span>
          <div className="inline-flex justify-center p-1 glass-well gap-1">
            {SESSION_LENGTH_PRESETS.map((s) => {
              const active = Math.abs(preferredSessionHours - s) < 0.05;
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => onChangeSessionHours(s)}
                  className={`min-h-[34px] px-3 py-1 theme-radius-small font-display text-xs font-bold uppercase tracking-wide transition-colors whitespace-nowrap cursor-pointer ${
                    active ? 'rgb-active-chip' : 'theme-text-muted hover:theme-text'
                  }`}
                >
                  {formatHoursShort(s)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Horizontal Carousel Header */}
        {combos.length > 1 && (
          <div className="flex items-center justify-between gap-2 px-0.5">
            <button
              type="button"
              onClick={() => scrollToCombo(activeComboIdx - 1)}
              aria-label="Combo precedente"
              className="min-h-[40px] min-w-[40px] glass-btn-soft flex items-center justify-center cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <p className="font-display text-xs font-bold uppercase tracking-widest theme-text-secondary text-center">
              Combo {activeComboIdx + 1} / {combos.length}
            </p>
            <button
              type="button"
              onClick={() => scrollToCombo(activeComboIdx + 1)}
              aria-label="Combo successiva"
              className="min-h-[40px] min-w-[40px] glass-btn-soft flex items-center justify-center cursor-pointer shrink-0"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Horizontal Swipeable Combo Selector */}
        <div
          ref={comboCarouselRef}
          onScroll={handleComboScroll}
          className={
            combos.length > 1
              ? 'flex gap-3 overflow-x-auto snap-x snap-mandatory scroll-smooth touch-pan-x no-scrollbar pb-1'
              : 'block'
          }
        >
          {combos.map((comboItem) => renderComboCard(comboItem))}
        </div>

        {combos.length > 1 && (
          <div className="flex items-center justify-center gap-1.5 pt-0.5">
            {combos.map((comboItem, idx) => {
              const active = idx === activeComboIdx;
              return (
                <button
                  key={comboItem.id}
                  type="button"
                  onClick={() => scrollToCombo(idx)}
                  aria-label={`Vai alla combo ${idx + 1}: ${comboItem.strategyLabel}`}
                  className={`h-1.5 transition-all duration-200 cursor-pointer ${
                    active ? 'w-8 rgb-led-strip' : 'w-2 theme-track hover:opacity-80'
                  }`}
                />
              );
            })}
          </div>
        )}
      </motion.section>
    ) : null;

  const weeklyPlannerSection =
    orderedPlan.length > 0 ? (
      <motion.section
        key="weekly-planner-section"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, delay: hasActiveGames ? 0.03 : 0, ease: CALM_EASE }}
        className="glass-panel hud-corners p-5 sm:p-6 space-y-4 text-center"
      >
        <div className="flex flex-col items-center text-center space-y-1.5">
          <div className="flex items-center justify-center gap-2">
            <GamingQuestTimerIcon className="w-4 h-4 theme-accent" />
            <span className="font-display text-xs font-bold uppercase tracking-[0.16em] rgb-text">
              Piano settimanale
            </span>
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-bold uppercase tracking-wide theme-text leading-tight text-balance">
            Quante ore hai libere questa settimana?
          </h2>
          <p className="text-[13px] theme-text-muted max-w-md mx-auto">
            Ti consigliamo il gioco migliore da finire agevolmente per sfoltire subito il backlog.
          </p>
        </div>

        {/* Centered Weekly Free-Hours Selector */}
        <div className="flex flex-col items-center gap-2.5">
          <div className="inline-flex flex-wrap items-center justify-center p-1 glass-well gap-1">
            {WEEKLY_HOURS_PRESETS.map((h) => {
              const active = Math.abs(weeklyBudgetHours - h) < 0.05;
              return (
                <button
                  key={h}
                  type="button"
                  onClick={() => onChangeWeeklyHours(h)}
                  className={`min-h-[36px] px-3 py-1 theme-radius-small font-display text-xs font-bold uppercase tracking-wide transition-colors whitespace-nowrap cursor-pointer ${
                    active ? 'rgb-active-chip' : 'theme-text-muted hover:theme-text'
                  }`}
                >
                  {formatHoursShort(h)}
                </button>
              );
            })}
          </div>

          <div className="inline-flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => onChangeWeeklyHours(Math.max(1, weeklyBudgetHours - 1))}
              aria-label="Riduci ore settimanali di 1 ora"
              className="min-h-[38px] min-w-[38px] glass-btn-soft flex items-center justify-center cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>
            <div className="min-w-[110px] min-h-[38px] px-3 glass-well flex items-center justify-center font-mono text-sm font-bold tabular-nums theme-text">
              {formatHoursLabel(weeklyBudgetHours)}
            </div>
            <button
              type="button"
              onClick={() => onChangeWeeklyHours(Math.min(60, weeklyBudgetHours + 1))}
              aria-label="Aumenta ore settimanali di 1 ora"
              className="min-h-[38px] min-w-[38px] glass-btn-soft flex items-center justify-center cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Dynamic Recommended Game Banner */}
        {weeklyRecommendation ? (
          <div className="glass-panel-strong session-spotlight-bg hud-corners overflow-hidden text-center">
            <div className="h-[2px] w-full rgb-led-strip" aria-hidden="true" />
            <div
              role="button"
              tabIndex={0}
              onClick={() => setSelectedGameId(weeklyRecommendation.planned.game.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setSelectedGameId(weeklyRecommendation.planned.game.id);
                }
              }}
              aria-label={`Apri descrizione completa di ${weeklyRecommendation.planned.game.title}`}
              className="p-4 sm:p-5 flex flex-col items-center space-y-3.5 cursor-pointer transition-colors hover:bg-white/[0.02] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
            >
              <span className="inline-flex items-center justify-center gap-1.5 px-3 py-1 theme-radius-small rgb-active-chip font-display text-[11px] font-bold uppercase tracking-widest">
                <GamingRankStarIcon className="w-3.5 h-3.5" />
                <span>Consigliato</span>
              </span>

              <div className="flex items-center gap-3.5 sm:gap-4 text-left w-full max-w-md mx-auto">
                <div className="shrink-0 rounded-md">
                  <GameCoverArt
                    game={weeklyRecommendation.planned.game}
                    className="w-16 sm:w-20 shadow-lg transition-transform hover:scale-[1.03]"
                  />
                </div>

                <div className="flex-1 min-w-0 space-y-1">
                  <h3 className="font-display text-lg sm:text-xl font-bold uppercase tracking-wide theme-text leading-snug line-clamp-2">
                    {weeklyRecommendation.planned.game.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-mono tabular-nums theme-text-secondary">
                    <span>
                      {formatHoursLabel(weeklyRecommendation.planned.remainingHours)} rimaste
                    </span>
                    <span className="theme-text-muted" aria-hidden="true">
                      ·
                    </span>
                    <span>{weeklyRecommendation.planned.sessionLabel}</span>
                    {typeof weeklyRecommendation.planned.game.metacriticScore === 'number' && (
                      <>
                        <span className="theme-text-muted" aria-hidden="true">
                          ·
                        </span>
                        <MetacriticSquare
                          score={weeklyRecommendation.planned.game.metacriticScore}
                          size="xs"
                        />
                      </>
                    )}
                  </div>
                  <p className="text-[13px] theme-text-muted leading-relaxed line-clamp-2">
                    {weeklyRecommendation.reason}
                  </p>
                </div>
              </div>

              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={(e) => {
                  e.stopPropagation();
                  scrollBehaviorRef.current = 'smooth';
                  onAcceptGame(weeklyRecommendation.planned.game.id);
                  setSubTab('sessioni');
                }}
                className="w-full max-w-xs min-h-[44px] px-4 py-2 glass-btn-primary text-sm font-bold uppercase tracking-widest inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <GamingPlayTriggerIcon className="w-4 h-4" />
                <span>Gioca</span>
              </motion.button>
            </div>
          </div>
        ) : (
          <div className="p-4 glass-well text-center space-y-1">
            <p className="font-display text-xs font-bold uppercase tracking-wider rgb-text">
              Tutto il backlog attivo è già in sessione
            </p>
            <p className="text-xs theme-text-muted">
              Aggiungi altri titoli oppure completa uno dei giochi attivi qui sopra.
            </p>
          </div>
        )}
      </motion.section>
    ) : null;

  const proposalsSection =
    proposals.length > 0 ? (
      <motion.section
        key="proposals-section"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, delay: 0.08, ease: CALM_EASE }}
        className="space-y-3"
        onMouseEnter={() => setCarouselPaused(true)}
        onMouseLeave={() => setCarouselPaused(false)}
        onTouchStart={pauseTemporarily}
      >
        <div className="flex items-center justify-between gap-2 px-0.5">
          {proposals.length > 1 ? (
            <button
              type="button"
              onClick={() => {
                pauseTemporarily();
                scrollToProposal(activeProposalIdx - 1);
              }}
              aria-label="Proposta precedente"
              className="min-h-[40px] min-w-[40px] glass-btn-soft flex items-center justify-center cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          ) : (
            <span className="w-10 shrink-0" aria-hidden="true" />
          )}

          <div className="text-center min-w-0 flex-1">
            <h2 className="font-display text-lg font-bold uppercase tracking-wide theme-text text-center">
              {hasActiveGames ? 'Altre proposte dal backlog' : 'Proposte dal backlog'}
            </h2>
            <p className="text-[13px] theme-text-muted text-center">
              {proposals.length}{' '}
              {proposals.length === 1 ? 'scelta mirata' : 'scelte mirate'} su{' '}
              {orderedPlan.length} titoli attivi
            </p>
          </div>

          {proposals.length > 1 ? (
            <button
              type="button"
              onClick={() => {
                pauseTemporarily();
                scrollToProposal(activeProposalIdx + 1);
              }}
              aria-label="Proposta successiva"
              className="min-h-[40px] min-w-[40px] glass-btn-soft flex items-center justify-center cursor-pointer shrink-0"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <span className="w-10 shrink-0" aria-hidden="true" />
          )}
        </div>

        <div
          ref={carouselRef}
          onScroll={handleCarouselScroll}
          className="flex gap-3 overflow-x-auto snap-x snap-mandatory scroll-smooth no-scrollbar pb-1"
        >
          {proposals.map((prop, idx) => renderProposalCard(prop, idx))}
        </div>

        {proposals.length > 1 && (
          <div className="flex items-center justify-center gap-1.5 pt-0.5">
            {proposals.map((prop, idx) => {
              const active = idx === activeProposalIdx;
              return (
                <button
                  key={prop.id}
                  type="button"
                  onClick={() => {
                    pauseTemporarily();
                    scrollToProposal(idx);
                  }}
                  aria-label={`Vai alla proposta ${idx + 1}`}
                  className={`h-1.5 transition-all duration-300 cursor-pointer ${
                    active ? 'w-8 rgb-led-strip' : 'w-2 theme-track hover:opacity-80'
                  }`}
                />
              );
            })}
          </div>
        )}
      </motion.section>
    ) : null;

  const subTabItems: Array<{
    id: AdessoSubTab;
    label: string;
    count?: number;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'sessioni',
      label: 'Sessioni',
      count: acceptedGames.length,
      icon: GamingControllerIcon,
    },
    {
      id: 'ore',
      label: 'Tempo',
      icon: GamingQuestTimerIcon,
    },
    {
      id: 'combo',
      label: 'Combo',
      icon: GamingComboBladesIcon,
    },
  ];

  const emptyActiveSessionsCard = (
    <section className="glass-panel hud-corners p-6 flex flex-col items-center text-center space-y-3">
      <div className="w-12 h-12 glass-well flex items-center justify-center theme-accent">
        <GamingControllerIcon className="w-6 h-6" />
      </div>
      <div className="space-y-1">
        <h2 className="font-display text-lg font-bold uppercase tracking-wide theme-text">
          {orderedPlan.length === 0 ? 'La tua lista è ancora vuota' : 'Nessuna sessione attiva'}
        </h2>
        <p className="text-[13px] theme-text-muted max-w-md mx-auto">
          {orderedPlan.length === 0
            ? 'Tocca il tasto + in basso a destra per aggiungere il tuo primo gioco al backlog.'
            : 'Scegli quanto tempo hai questa settimana nella scheda Tempo oppure abbina due giochi nella scheda Combo.'}
        </p>
      </div>
      {orderedPlan.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => setSubTab('ore')}
            className="min-h-[42px] px-4 py-2 glass-btn-primary text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <GamingQuestTimerIcon className="w-4 h-4" />
            <span>Vai a Tempo e consigli</span>
          </button>
          {combos.length > 0 && (
            <button
              type="button"
              onClick={() => setSubTab('combo')}
              className="min-h-[42px] px-4 py-2 glass-btn-soft text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <GamingComboBladesIcon className="w-4 h-4" />
              <span>Vedi Combo</span>
            </button>
          )}
        </div>
      )}
    </section>
  );

  const emptyBacklogCard = (
    <section className="glass-panel hud-corners p-6 flex flex-col items-center text-center space-y-2">
      <div className="w-12 h-12 glass-well flex items-center justify-center theme-accent">
        <GamingControllerIcon className="w-6 h-6" />
      </div>
      <p className="font-display text-lg font-bold uppercase tracking-wide theme-text">
        La tua lista è ancora vuota
      </p>
      <p className="text-[13px] theme-text-muted max-w-md">
        Tocca il tasto + in basso a destra per aggiungere il primo titolo e ricevere consigli su misura.
      </p>
    </section>
  );

  const emptyComboCard = (
    <section className="glass-panel hud-corners p-6 flex flex-col items-center text-center space-y-3">
      <div className="w-12 h-12 glass-well flex items-center justify-center theme-accent">
        <GamingComboBladesIcon className="w-6 h-6" />
      </div>
      <div className="space-y-1">
        <h2 className="font-display text-lg font-bold uppercase tracking-wide theme-text">
          Nessuna combo disponibile
        </h2>
        <p className="text-[13px] theme-text-muted max-w-md mx-auto">
          Servono almeno 2 giochi disponibili nel backlog per creare abbinamenti rapidi da alternare.
        </p>
      </div>
      <button
        type="button"
        onClick={() => setSubTab(hasActiveGames ? 'sessioni' : 'ore')}
        className="min-h-[42px] px-4 py-2 glass-btn-soft text-xs font-bold uppercase tracking-wider cursor-pointer"
      >
        {hasActiveGames ? 'Torna alle sessioni attive' : 'Vai alla scheda Tempo'}
      </button>
    </section>
  );

  return (
    <div className="space-y-5 pb-8">
      {/* Top 3 Clickable Section Tabs */}
      <div
        role="tablist"
        aria-label="Sezioni schermata Adesso"
        className="glass-panel p-1.5 grid grid-cols-3 gap-1.5"
      >
        {subTabItems.map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubTab(tab.id)}
              className={`min-h-[44px] px-2 py-2 theme-radius-control font-display text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'rgb-active-chip'
                  : 'theme-text-muted hover:theme-text theme-row-hover'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{tab.label}</span>
              {typeof tab.count === 'number' && tab.count > 0 && (
                <span className="font-mono text-[11px] tabular-nums opacity-85 shrink-0">
                  ({tab.count})
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Active Sub-Tab Panel */}
      <AnimatePresence mode="wait">
        {subTab === 'sessioni' && (
          <motion.div
            key="subtab-sessioni"
            role="tabpanel"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: CALM_EASE }}
          >
            {hasActiveGames ? activeSessionSection : emptyActiveSessionsCard}
          </motion.div>
        )}

        {subTab === 'ore' && (
          <motion.div
            key="subtab-ore"
            role="tabpanel"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: CALM_EASE }}
            className="space-y-6"
          >
            {orderedPlan.length === 0 ? (
              emptyBacklogCard
            ) : (
              <>
                {weeklyPlannerSection}
                {proposalsSection && (
                  <>
                    <div className="py-1" role="separator">
                      <div className="rgb-led-divider" />
                    </div>
                    {proposalsSection}
                  </>
                )}
              </>
            )}
          </motion.div>
        )}

        {subTab === 'combo' && (
          <motion.div
            key="subtab-combo"
            role="tabpanel"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: CALM_EASE }}
          >
            {comboSection ?? emptyComboCard}
          </motion.div>
        )}
      </AnimatePresence>

      <GameDetailsModal
        game={selectedGameId ? games.find((g) => g.id === selectedGameId) ?? null : null}
        isInSession={Boolean(selectedGameId && acceptedSet.has(selectedGameId))}
        preferredSessionHours={preferredSessionHours}
        recommendationReason={
          selectedGameId
            ? weeklyRecommendation?.planned.game.id === selectedGameId
              ? weeklyRecommendation.reason
              : proposals.find((p) => p.planned.game.id === selectedGameId)?.reason
            : undefined
        }
        onClose={() => setSelectedGameId(null)}
        onUpdateGame={onUpdateGame}
        onStartPlaying={onAcceptGame}
        onStopPlaying={onRemoveAccepted}
        onFocusPlaying={(id) => {
          onFocusSessionGame(id);
          setSubTab('sessioni');
        }}
        onMarkCompleted={onMarkCompleted}
        onDropGame={onDropGame}
        onReopenGame={onReopenGame}
        onDeleteGame={onDeleteGame}
      />
    </div>
  );
};
