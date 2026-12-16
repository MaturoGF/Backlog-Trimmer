import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BookOpen, RotateCcw, Trash2, X } from 'lucide-react';
import { DurationMode, GameItem, GamePriority } from '../types';
import {
  computeSessionBreakdown,
  formatHoursLabel,
  formatHoursShort,
  getRemainingHours,
  getTargetHours,
} from '../utils/scheduler';
import {
  fetchGameDescription,
  GameDescriptionInfo,
} from '../utils/gameDescriptionClient';
import { GameCoverArt } from './GameCoverArt';
import {
  GamingChronoIcon,
  GamingCollectionIcon,
  GamingControllerIcon,
  GamingDropIcon,
  GamingLibraryIcon,
  GamingPlayTriggerIcon,
  GamingQuestDoneIcon,
} from './GamingIcons';
import { MetacriticSquare } from './MetacriticSquare';

interface GameDetailsModalProps {
  game: GameItem | null;
  isInSession: boolean;
  preferredSessionHours?: number;
  recommendationReason?: string;
  onClose: () => void;
  onUpdateGame: (id: string, patch: Partial<GameItem>) => void;
  onStartPlaying: (id: string) => void;
  onStopPlaying?: (id: string) => void;
  onFocusPlaying: (id: string) => void;
  onMarkCompleted?: (id: string) => void;
  onDropGame?: (id: string) => void;
  onReopenGame?: (id: string) => void;
  onMoveToBacklog?: (id: string) => void;
  onMoveToCollection?: (id: string) => void;
  onDeleteGame: (id: string) => void;
}

const CALM_EASE = [0.25, 0.1, 0.25, 1] as const;

function formatShortDate(iso?: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('it-IT', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export const GameDetailsModal: React.FC<GameDetailsModalProps> = ({
  game,
  isInSession,
  preferredSessionHours = 2,
  recommendationReason,
  onClose,
  onUpdateGame,
  onStartPlaying,
  onStopPlaying,
  onFocusPlaying,
  onMarkCompleted,
  onDropGame,
  onReopenGame,
  onMoveToBacklog,
  onMoveToCollection,
  onDeleteGame,
}) => {
  const [descInfo, setDescInfo] = useState<GameDescriptionInfo | null>(null);
  const [descLoading, setDescLoading] = useState(false);
  const [showOriginalDesc, setShowOriginalDesc] = useState(false);

  const gameTitle = game?.title ?? '';

  useEffect(() => {
    setShowOriginalDesc(false);
    if (!gameTitle) {
      setDescInfo(null);
      setDescLoading(false);
      return;
    }

    let cancelled = false;
    setDescLoading(true);
    setDescInfo(null);

    fetchGameDescription(gameTitle)
      .then((info) => {
        if (cancelled) return;
        setDescInfo(info);
        setDescLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setDescInfo({ description: null, genres: [], source: null });
        setDescLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [gameTitle]);

  const category: 'in_collezione' | 'in_lista' | 'completati' | 'droppati' = game
    ? game.status === 'dropped'
      ? 'droppati'
      : game.status === 'completed' || (game.status !== 'collection' && getRemainingHours(game) <= 0)
        ? 'completati'
        : game.status === 'collection'
          ? 'in_collezione'
          : 'in_lista'
    : 'in_lista';

  const targetHours = game ? getTargetHours(game) : 0;
  const remainingHours = game ? getRemainingHours(game) : 0;
  const sessionBreakdown = computeSessionBreakdown(remainingHours, preferredSessionHours);

  const priorityOptions: Array<{ value: GamePriority; label: string }> = [
    { value: 'alta', label: 'Alta' },
    { value: 'media', label: 'Media' },
    { value: 'bassa', label: 'Bassa' },
  ];

  const durationOptions: Array<{ mode: DurationMode; label: string; hours: number }> = game
    ? [
        { mode: 'main', label: 'Main', hours: game.mainHours },
        { mode: 'extra', label: '+Extra', hours: game.extraHours },
        {
          mode: 'completionist',
          label: '100%',
          hours: game.completionistHours ?? game.extraHours,
        },
      ]
    : [];

  return (
    <AnimatePresence>
      {game && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center theme-backdrop backdrop-blur-md p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Dettagli di ${game.title}`}
        >
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.97 }}
            transition={{ duration: 0.22, ease: CALM_EASE }}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md glass-panel-strong hud-corners max-h-[90vh] overflow-y-auto p-5 space-y-4 text-center relative"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Chiudi dettagli"
              className="absolute top-3.5 right-3.5 min-h-[42px] min-w-[42px] flex items-center justify-center theme-icon-btn cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Cover Preview */}
            <GameCoverArt
              game={game}
              variant={
                category === 'completati'
                  ? 'completed'
                  : category === 'droppati'
                    ? 'dropped'
                    : 'default'
              }
              showFallbackText
              className="w-32 sm:w-36 mx-auto shadow-xl"
            />

            {/* Metadata */}
            <div className="space-y-1.5">
              <div className="flex items-baseline justify-center gap-2 flex-wrap">
                <h3 className="font-display text-lg sm:text-xl font-bold uppercase tracking-wide theme-text">
                  {game.title}
                </h3>
                {game.releaseYear && (
                  <span className="font-mono text-xs tabular-nums theme-text-muted">
                    ({game.releaseYear})
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-[13px] theme-text-muted">
                <span className="font-medium theme-text-secondary">
                  {game.platform || 'Console / PC'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums theme-text-secondary">
                  {game.playedHours > 0 && category !== 'completati'
                    ? `${formatHoursShort(game.playedHours)} / ${formatHoursShort(
                        getTargetHours(game)
                      )}`
                    : formatHoursShort(getTargetHours(game))}
                </span>
                {typeof game.metacriticScore === 'number' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <MetacriticSquare score={game.metacriticScore} size="sm" />
                  </>
                )}
              </div>

              {category === 'in_collezione' && (
                <p className="text-xs font-semibold rgb-text">
                  Solo in collezione · non nel backlog
                </p>
              )}

              {category === 'completati' && (
                <p className="text-xs theme-text-muted">
                  {formatShortDate(game.completedAt)
                    ? `Completato il ${formatShortDate(game.completedAt)}`
                    : 'Completato'}
                  {game.rating && game.rating > 0 ? ` · Voto ${game.rating}/5` : ''}
                </p>
              )}

              {category === 'droppati' && (
                <p className="text-xs font-semibold text-rose-400">
                  {formatShortDate(game.droppedAt)
                    ? `Droppato il ${formatShortDate(game.droppedAt)}`
                    : 'Droppato'}
                </p>
              )}
            </div>

            {/* Game Synopsis / Overview from Free Public APIs (Steam / Wikipedia) */}
            {(descLoading || descInfo?.description) && (
              <div className="glass-well p-3.5 text-left space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 theme-accent shrink-0" />
                    <span className="font-display text-[11px] font-bold uppercase tracking-wider rgb-text">
                      Descrizione del gioco
                    </span>
                  </div>
                  {descInfo?.source && (
                    <span className="text-[11px] theme-text-muted">
                      {descInfo.source === 'steam' ? 'Steam' : 'Wikipedia'}
                    </span>
                  )}
                </div>

                {descLoading ? (
                  <div className="space-y-1.5 py-0.5" aria-live="polite">
                    <div className="h-3 w-full rounded bg-white/10 animate-pulse" />
                    <div className="h-3 w-5/6 rounded bg-white/10 animate-pulse" />
                    <div className="h-3 w-2/3 rounded bg-white/10 animate-pulse" />
                  </div>
                ) : (
                  <>
                    {(descInfo?.genres.length || descInfo?.developer) && (
                      <p className="text-xs font-medium theme-text-secondary">
                        {[...(descInfo.genres ?? []), descInfo.developer]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    )}
                    <p className="text-[13px] theme-text leading-relaxed">
                      {showOriginalDesc && descInfo?.originalDescription
                        ? descInfo.originalDescription
                        : descInfo?.description}
                    </p>
                    {descInfo?.translated && descInfo.originalDescription && (
                      <div className="flex items-center justify-between gap-2 pt-1 border-t theme-border text-[11px] theme-text-muted">
                        <span>
                          {showOriginalDesc
                            ? 'Testo originale'
                            : 'Tradotto automaticamente in italiano'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowOriginalDesc((prev) => !prev)}
                          className="font-semibold rgb-text hover:underline underline-offset-2 cursor-pointer"
                        >
                          {showOriginalDesc ? 'Mostra traduzione' : 'Vedi originale'}
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Complete Time & Planning Description */}
            <div className="glass-well p-3.5 text-center space-y-1.5">
              <div className="flex items-center justify-center gap-1.5">
                <GamingChronoIcon className="w-3.5 h-3.5 theme-accent shrink-0" />
                <span className="font-display text-[11px] font-bold uppercase tracking-wider rgb-text">
                  Descrizione tempo richiesto
                </span>
              </div>

              {recommendationReason && (
                <p className="text-[13px] theme-text leading-relaxed">
                  {recommendationReason}
                </p>
              )}

              <p className="text-[13px] theme-text-secondary leading-relaxed">
                {category === 'completati' ? (
                  <>
                    Durata selezionata:{' '}
                    <strong className="font-mono theme-text">
                      {formatHoursLabel(targetHours)}
                    </strong>
                    {game.playedHours > 0
                      ? ` (${formatHoursLabel(game.playedHours)} giocate)`
                      : ''}
                    .
                  </>
                ) : (
                  <>
                    {game.playedHours > 0 ? (
                      <>
                        Ti restano{' '}
                        <strong className="font-mono theme-text">
                          {formatHoursLabel(remainingHours)}
                        </strong>{' '}
                        su{' '}
                        <strong className="font-mono theme-text">
                          {formatHoursLabel(targetHours)}
                        </strong>{' '}
                        ({formatHoursLabel(game.playedHours)} già giocate)
                      </>
                    ) : (
                      <>
                        Servono{' '}
                        <strong className="font-mono theme-text">
                          {formatHoursLabel(remainingHours)}
                        </strong>{' '}
                        per completarlo
                      </>
                    )}
                    {' · '}
                    <strong className="theme-text">{sessionBreakdown.exactLabel}</strong>.
                  </>
                )}
              </p>

              {game.notes && game.notes.trim().length > 0 && (
                <p className="text-xs theme-text-muted leading-relaxed pt-1 border-t theme-border">
                  {game.notes.trim()}
                </p>
              )}
            </div>

            {/* Duration Mode Selector (Main / +Extra / 100%) */}
            <div className="space-y-1.5 border-t theme-border pt-3">
              <p className="font-display text-[11px] font-bold uppercase tracking-wider theme-text-muted">
                Modalità durata
              </p>
              <div className="glass-well p-1 grid grid-cols-3 gap-1">
                {durationOptions.map((opt) => {
                  const active = game.durationMode === opt.mode;
                  return (
                    <button
                      key={opt.mode}
                      type="button"
                      onClick={() => onUpdateGame(game.id, { durationMode: opt.mode })}
                      className={`min-h-[40px] px-2 py-1 theme-radius-small font-display text-[11px] font-bold uppercase tracking-wide flex flex-col items-center justify-center leading-tight cursor-pointer ${
                        active ? 'rgb-active-chip' : 'theme-text-muted hover:theme-text'
                      }`}
                    >
                      <span>{opt.label}</span>
                      <span className="font-mono text-[10px] opacity-85 tabular-nums">
                        {formatHoursShort(opt.hours)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Priority Picker when In Collezione or In Lista */}
            {(category === 'in_lista' || category === 'in_collezione') && (
              <div className="space-y-1.5 border-t theme-border pt-3">
                <p className="font-display text-[11px] font-bold uppercase tracking-wider theme-text-muted">
                  Priorità nel backlog
                </p>
                <div className="glass-well p-1 grid grid-cols-3 gap-1">
                  {priorityOptions.map((opt) => {
                    const active = game.priority === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => onUpdateGame(game.id, { priority: opt.value })}
                        className={`min-h-[38px] px-2 py-1 theme-radius-small font-display text-xs font-bold uppercase tracking-wide cursor-pointer ${
                          active ? 'rgb-active-chip' : 'theme-text-muted hover:theme-text'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Synced Action Buttons */}
            <div className="space-y-2 border-t theme-border pt-3">
              {category === 'in_collezione' && (
                <>
                  {(onMoveToBacklog || onReopenGame) && (
                    <button
                      type="button"
                      onClick={() => {
                        (onMoveToBacklog ?? onReopenGame)?.(game.id);
                        onClose();
                      }}
                      className="w-full min-h-[44px] px-4 py-2.5 glass-btn-primary text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <GamingLibraryIcon className="w-4 h-4" />
                      <span>Inserisci nel backlog</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onStartPlaying(game.id);
                      onFocusPlaying(game.id);
                    }}
                    className="w-full min-h-[42px] px-4 py-2 glass-btn-soft font-display text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <GamingPlayTriggerIcon className="w-4 h-4 theme-accent" />
                    <span>Gioca adesso</span>
                  </button>

                  {(onMarkCompleted || onDropGame) && (
                    <div
                      className={`grid gap-2 ${
                        onMarkCompleted && onDropGame ? 'grid-cols-2' : 'grid-cols-1'
                      }`}
                    >
                      {onMarkCompleted && (
                        <button
                          type="button"
                          onClick={() => {
                            onMarkCompleted(game.id);
                            onClose();
                          }}
                          className="min-h-[42px] px-3 py-2 glass-btn-soft font-display text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <GamingQuestDoneIcon className="w-4 h-4 theme-accent" />
                          <span>Completato</span>
                        </button>
                      )}
                      {onDropGame && (
                        <button
                          type="button"
                          onClick={() => {
                            onDropGame(game.id);
                            onClose();
                          }}
                          className="min-h-[42px] px-3 py-2 glass-btn-soft font-display text-xs font-bold uppercase tracking-wider hover:text-rose-400 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <GamingDropIcon className="w-4 h-4" />
                          <span>Droppa</span>
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}

              {category === 'in_lista' && (
                <>
                  {isInSession ? (
                    <div
                      className={`grid gap-2 ${
                        onStopPlaying ? 'grid-cols-[1fr_auto]' : 'grid-cols-1'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onFocusPlaying(game.id);
                        }}
                        className="min-h-[44px] px-4 py-2.5 rgb-active-chip theme-radius-control font-display text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <GamingControllerIcon className="w-4 h-4" />
                        <span>Gioca adesso</span>
                      </button>
                      {onStopPlaying && (
                        <button
                          type="button"
                          onClick={() => onStopPlaying(game.id)}
                          aria-label="Togli da in corso"
                          title="Metti in pausa (torna in lista)"
                          className="min-h-[44px] px-3 py-2 glass-btn-soft font-display text-xs font-bold uppercase tracking-wider cursor-pointer"
                        >
                          In lista
                        </button>
                      )}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onStartPlaying(game.id);
                        onFocusPlaying(game.id);
                      }}
                      className="w-full min-h-[44px] px-4 py-2.5 glass-btn-primary text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <GamingPlayTriggerIcon className="w-4 h-4" />
                      <span>Gioca adesso</span>
                    </button>
                  )}

                  {(onMarkCompleted || onDropGame) && (
                    <div
                      className={`grid gap-2 ${
                        onMarkCompleted && onDropGame ? 'grid-cols-2' : 'grid-cols-1'
                      }`}
                    >
                      {onMarkCompleted && (
                        <button
                          type="button"
                          onClick={() => {
                            onMarkCompleted(game.id);
                            onClose();
                          }}
                          className="min-h-[42px] px-3 py-2 glass-btn-soft font-display text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <GamingQuestDoneIcon className="w-4 h-4 theme-accent" />
                          <span>Completato</span>
                        </button>
                      )}
                      {onDropGame && (
                        <button
                          type="button"
                          onClick={() => {
                            onDropGame(game.id);
                            onClose();
                          }}
                          className="min-h-[42px] px-3 py-2 glass-btn-soft font-display text-xs font-bold uppercase tracking-wider hover:text-rose-400 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <GamingDropIcon className="w-4 h-4" />
                          <span>Droppa</span>
                        </button>
                      )}
                    </div>
                  )}

                  {onMoveToCollection && (
                    <button
                      type="button"
                      onClick={() => {
                        onMoveToCollection(game.id);
                        onClose();
                      }}
                      className="w-full min-h-[40px] px-3 py-2 glass-btn-soft font-display text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <GamingCollectionIcon className="w-3.5 h-3.5 theme-accent" />
                      <span>Togli dal backlog (solo collezione)</span>
                    </button>
                  )}
                </>
              )}

              {category === 'completati' && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const id = game.id;
                      onClose();
                      onStartPlaying(id);
                      onFocusPlaying(id);
                    }}
                    className="w-full min-h-[44px] px-4 py-2.5 glass-btn-primary text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <GamingPlayTriggerIcon className="w-4 h-4" />
                    <span>Gioca adesso</span>
                  </button>
                  {(onReopenGame || onDropGame) && (
                    <div
                      className={`grid gap-2 ${
                        onReopenGame && onDropGame ? 'grid-cols-2' : 'grid-cols-1'
                      }`}
                    >
                      {onReopenGame && (
                        <button
                          type="button"
                          onClick={() => {
                            onReopenGame(game.id);
                            onClose();
                          }}
                          className="min-h-[42px] px-3 py-2 glass-btn-soft font-display text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <RotateCcw className="w-4 h-4" />
                          <span>In lista</span>
                        </button>
                      )}
                      {onDropGame && (
                        <button
                          type="button"
                          onClick={() => {
                            onDropGame(game.id);
                            onClose();
                          }}
                          className="min-h-[42px] px-3 py-2 glass-btn-soft font-display text-xs font-bold uppercase tracking-wider hover:text-rose-400 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <GamingDropIcon className="w-4 h-4" />
                          <span>Droppa</span>
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}

              {category === 'droppati' && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const id = game.id;
                      onClose();
                      onStartPlaying(id);
                      onFocusPlaying(id);
                    }}
                    className="w-full min-h-[44px] px-4 py-2.5 glass-btn-primary text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <GamingPlayTriggerIcon className="w-4 h-4" />
                    <span>Gioca adesso</span>
                  </button>
                  {(onReopenGame || onMarkCompleted) && (
                    <div
                      className={`grid gap-2 ${
                        onReopenGame && onMarkCompleted ? 'grid-cols-2' : 'grid-cols-1'
                      }`}
                    >
                      {onReopenGame && (
                        <button
                          type="button"
                          onClick={() => {
                            onReopenGame(game.id);
                            onClose();
                          }}
                          className="min-h-[42px] px-3 py-2 glass-btn-soft font-display text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <RotateCcw className="w-4 h-4" />
                          <span>In lista</span>
                        </button>
                      )}
                      {onMarkCompleted && (
                        <button
                          type="button"
                          onClick={() => {
                            onMarkCompleted(game.id);
                            onClose();
                          }}
                          className="min-h-[42px] px-3 py-2 glass-btn-soft font-display text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <GamingQuestDoneIcon className="w-4 h-4 theme-accent" />
                          <span>Completato</span>
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}

              <button
                type="button"
                onClick={() => {
                  const idToDelete = game.id;
                  onClose();
                  onDeleteGame(idToDelete);
                }}
                className="w-full min-h-[40px] px-3 py-2 theme-icon-btn text-xs font-display font-bold uppercase tracking-wider hover:text-rose-400 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Elimina gioco</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
