import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Loader2, X } from 'lucide-react';
import { GamingQuestDoneIcon, GamingRadarSearchIcon } from './GamingIcons';
import { DurationMode, GameItem, GamePriority } from '../types';
import {
  GameLookupItem,
  saveGameToLocalCatalog,
} from '../utils/gameCatalogSearch';
import { searchHowLongToBeat } from '../utils/hltbClient';
import { fetchMetacriticScore } from '../utils/metacriticClient';
import { fetchGameCoverUrl } from '../utils/gameCoverClient';
import { formatHoursShort } from '../utils/scheduler';

export type AddInitialStatus = 'collection' | 'backlog' | 'completed' | 'dropped';

interface AddGamesSheetProps {
  isOpen: boolean;
  defaultStatus?: AddInitialStatus;
  onClose: () => void;
  onAddSingle: (
    game: Omit<GameItem, 'id' | 'orderIndex' | 'status' | 'playedHours'> & {
      status?: AddInitialStatus;
    }
  ) => void;
}

const SOFT_EASE = [0.22, 1, 0.36, 1] as const;
const QUICK_DURATION_PRESETS = [
  { label: 'Corto (~5h)', hours: 5 },
  { label: 'Medio (~12h)', hours: 12 },
  { label: 'Lungo (~25h)', hours: 25 },
  { label: 'Epico (~50h)', hours: 50 },
];

export const AddGamesSheet: React.FC<AddGamesSheetProps> = ({
  isOpen,
  defaultStatus = 'backlog',
  onClose,
  onAddSingle,
}) => {
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const [title, setTitle] = useState('');
  const [durationMode, setDurationMode] = useState<DurationMode>('main');
  const [priority, setPriority] = useState<GamePriority>('media');
  const [initialStatus, setInitialStatus] = useState<AddInitialStatus>(defaultStatus);
  const [candidates, setCandidates] = useState<GameLookupItem[]>([]);
  const [selectedCandidate, setSelectedCandidate] = useState<GameLookupItem | null>(null);
  const [loadingSingle, setLoadingSingle] = useState(false);

  const [manualFallbackOpen, setManualFallbackOpen] = useState(false);
  const [manualFallbackHours, setManualFallbackHours] = useState('');

  const [sourceNote, setSourceNote] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useLayoutEffect(() => {
    if (!isOpen) return;
    setInitialStatus(defaultStatus);
    titleInputRef.current?.focus({ preventScroll: true });
  }, [isOpen, defaultStatus]);

  useEffect(() => {
    if (!isOpen) return;
    const focusTimer = window.setTimeout(() => {
      const el = titleInputRef.current;
      if (el && document.activeElement !== el) {
        el.focus({ preventScroll: true });
      }
    }, 60);
    return () => window.clearTimeout(focusTimer);
  }, [isOpen]);

  const applyCandidate = (item: GameLookupItem) => {
    setSelectedCandidate(item);
    setTitle(item.matchedTitle || item.queryTitle);
    setManualFallbackOpen(!item.hasPlaytime);
    setManualFallbackHours('');
    setErrorMsg(
      item.hasPlaytime
        ? null
        : 'Durata media non presente per questo titolo: seleziona una stima rapida o inserisci le ore.'
    );
  };

  const resetSingleForm = () => {
    setTitle('');
    setDurationMode('main');
    setPriority('media');
    setInitialStatus(defaultStatus);
    setCandidates([]);
    setSelectedCandidate(null);
    setManualFallbackOpen(false);
    setManualFallbackHours('');
    setSourceNote(null);
    setErrorMsg(null);
  };

  const handleSearchSingle = async () => {
    const q = title.trim();
    if (!q) return;
    setErrorMsg(null);
    setSourceNote(null);
    setManualFallbackOpen(false);
    setLoadingSingle(true);
    try {
      const response = await searchHowLongToBeat(q);
      const results = response.results;
      if (response.note) {
        setSourceNote(response.note);
      } else if (response.source === 'hltb' && results.length > 0) {
        setSourceNote('Dati ricevuti direttamente da HowLongToBeat.');
      }
      if (results.length === 0) {
        setCandidates([]);
        setSelectedCandidate(null);
        setManualFallbackOpen(true);
        setErrorMsg('Titolo non trovato su HowLongToBeat. Imposta una stima delle ore qui sotto.');
        return;
      }
      setCandidates(results);
      if (results.length === 1) {
        applyCandidate(results[0]);
      } else {
        setSelectedCandidate(null);
      }
    } catch {
      setCandidates([]);
      setSelectedCandidate(null);
      setManualFallbackOpen(true);
      setErrorMsg('Imposta manualmente una stima delle ore per aggiungere questo titolo.');
    } finally {
      setLoadingSingle(false);
    }
  };

  const handleSingleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) return;

    if (!selectedCandidate && !manualFallbackOpen) {
      await handleSearchSingle();
      return;
    }

    if (selectedCandidate && selectedCandidate.hasPlaytime) {
      const matchedTitle = selectedCandidate.matchedTitle || cleanTitle;
      const [mcScore, coverUrl] = await Promise.all([
        fetchMetacriticScore(matchedTitle),
        fetchGameCoverUrl(matchedTitle),
      ]);
      onAddSingle({
        title: matchedTitle,
        releaseYear: selectedCandidate.releaseYear,
        mainHours: selectedCandidate.mainHours,
        extraHours: selectedCandidate.extraHours,
        completionistHours: selectedCandidate.completionistHours,
        durationMode,
        priority,
        platform: selectedCandidate.platform || 'Console / PC',
        metacriticScore: mcScore ?? undefined,
        coverUrl: coverUrl ?? undefined,
        status: initialStatus,
      });
      resetSingleForm();
      onClose();
      return;
    }

    const parsedManual = parseFloat(manualFallbackHours.replace(',', '.'));
    if (Number.isNaN(parsedManual) || parsedManual <= 0) {
      setErrorMsg('Inserisci una durata valida in ore per aggiungere questo titolo.');
      return;
    }
    const mainHours = Math.round(parsedManual * 10) / 10;
    const extraHours = Math.round(Math.max(mainHours + 1, mainHours * 1.35) * 2) / 2;
    const completionistHours = Math.round(Math.max(mainHours + 2, mainHours * 1.85) * 2) / 2;
    const finalTitle = selectedCandidate?.matchedTitle || cleanTitle;
    const platform = selectedCandidate?.platform || 'Console / PC';
    const [mcScore, coverUrl] = await Promise.all([
      fetchMetacriticScore(finalTitle),
      fetchGameCoverUrl(finalTitle),
    ]);

    saveGameToLocalCatalog({
      title: finalTitle,
      releaseYear: selectedCandidate?.releaseYear,
      mainHours,
      extraHours,
      completionistHours,
      platform,
    });

    onAddSingle({
      title: finalTitle,
      releaseYear: selectedCandidate?.releaseYear,
      mainHours,
      extraHours,
      completionistHours,
      durationMode,
      priority,
      platform,
      metacriticScore: mcScore ?? undefined,
      coverUrl: coverUrl ?? undefined,
      status: initialStatus,
    });
    resetSingleForm();
    onClose();
  };

  const completionOptions: Array<{
    mode: DurationMode;
    label: string;
    hours?: number;
  }> = [
    {
      mode: 'main',
      label: 'Main Story',
      hours: selectedCandidate?.mainHours,
    },
    {
      mode: 'extra',
      label: 'Main + Extra',
      hours: selectedCandidate?.extraHours,
    },
    {
      mode: 'completionist',
      label: 'Tutto completo',
      hours: selectedCandidate?.completionistHours,
    },
  ];

  const canSubmitDirect = Boolean(
    (selectedCandidate && selectedCandidate.hasPlaytime) || manualFallbackOpen
  );

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center theme-backdrop backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label="Aggiungi gioco"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 28, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.97 }}
            transition={{ duration: 0.25, ease: SOFT_EASE }}
            className="w-full sm:max-w-lg glass-panel-strong hud-corners max-h-[90vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sm:hidden pt-3 pb-1 flex justify-center">
              <div className="w-12 h-1 rgb-led-strip" />
            </div>

            <div className="relative px-12 py-3.5 border-b theme-border text-center">
              <div>
                <h2 className="font-display text-lg font-bold uppercase tracking-wider theme-text">
                  Aggiungi gioco
                </h2>
                <p className="text-[13px] theme-text-muted">
                  Recupera ore Main, Extra e 100% direttamente da HowLongToBeat
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Chiudi"
                className="absolute top-1/2 -translate-y-1/2 right-2.5 min-h-[44px] min-w-[44px] flex items-center justify-center theme-icon-btn cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1 space-y-4">
              {errorMsg && (
                <div className="p-3 theme-radius-control bg-rose-500/15 border border-rose-500/35 text-[13px] text-rose-400 text-center">
                  {errorMsg}
                </div>
              )}

              {sourceNote && !errorMsg && (
                <p className="text-xs font-semibold rgb-text text-center">{sourceNote}</p>
              )}

              <form onSubmit={handleSingleSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="single-title"
                    className="block font-display text-xs font-bold uppercase tracking-wider theme-text-secondary mb-1.5 text-center"
                  >
                    Nome del videogioco
                  </label>
                  <div className="flex gap-2">
                    <input
                      ref={titleInputRef}
                      id="single-title"
                      type="text"
                      autoFocus
                      enterKeyHint="search"
                      required
                      value={title}
                      onChange={(e) => {
                        setTitle(e.target.value);
                        setSelectedCandidate(null);
                        setManualFallbackOpen(false);
                      }}
                      placeholder="Es. Elden Ring, Hollow Knight..."
                      className="flex-1 min-w-0 min-h-[46px] px-3.5 py-2 theme-input text-sm font-medium"
                    />
                    <button
                      type="button"
                      disabled={loadingSingle || !title.trim()}
                      onClick={handleSearchSingle}
                      className="min-h-[46px] px-4 py-2 glass-btn-soft text-xs font-bold uppercase tracking-wider disabled:opacity-40 inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      {loadingSingle ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <GamingRadarSearchIcon className="w-4 h-4" />
                      )}
                      <span>Cerca</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 mt-2 text-center">
                    <p className="text-xs theme-text-muted">
                      Connessione diretta a HowLongToBeat dal dispositivo.
                    </p>
                    {!manualFallbackOpen && (
                      <button
                        type="button"
                        onClick={() => {
                          setManualFallbackOpen(true);
                          setErrorMsg(null);
                        }}
                        className="text-xs font-semibold theme-accent hover:underline cursor-pointer shrink-0"
                      >
                        Inserisci ore a mano
                      </button>
                    )}
                  </div>
                </div>

                {/* Multi-edition Candidate Selector */}
                {candidates.length > 0 && (
                  <div className="glass-well overflow-hidden">
                    <div className="px-3.5 py-2 border-b theme-border text-center">
                      <span className="font-display text-xs font-bold uppercase tracking-wider theme-text-secondary">
                        {candidates.length === 1
                          ? 'Gioco trovato'
                          : `Seleziona il titolo (${candidates.length} trovati)`}
                      </span>
                    </div>
                    <div className="max-h-52 overflow-y-auto theme-divide">
                      {candidates.map((item, idx) => {
                        const isSelected =
                          selectedCandidate?.gameId
                            ? selectedCandidate.gameId === item.gameId
                            : selectedCandidate?.matchedTitle === item.matchedTitle &&
                              selectedCandidate?.releaseYear === item.releaseYear;

                        return (
                          <button
                            key={`${item.gameId ?? item.matchedTitle}-${idx}`}
                            type="button"
                            onClick={() => applyCandidate(item)}
                            className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                              isSelected ? 'theme-row-selected' : 'theme-row-hover'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-baseline gap-1.5 flex-wrap">
                                <span className="font-display text-xs sm:text-sm font-bold theme-text">
                                  {item.matchedTitle}
                                </span>
                                {item.releaseYear && (
                                  <span className="font-mono text-xs font-semibold rgb-text">
                                    ({item.releaseYear})
                                  </span>
                                )}
                              </div>
                              <div className="text-xs theme-text-muted mt-0.5 flex items-center gap-2 flex-wrap">
                                <span>{item.platform || 'Console / PC'}</span>
                                {item.hasPlaytime && (
                                  <span className="font-mono font-semibold theme-text-secondary">
                                    · ~{formatHoursShort(item.mainHours)}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div
                              className={`w-6 h-6 theme-radius-small flex items-center justify-center shrink-0 transition-colors ${
                                isSelected
                                  ? 'rgb-active-chip'
                                  : 'glass-well text-transparent'
                              }`}
                            >
                              <GamingQuestDoneIcon className="w-3.5 h-3.5" />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 3-mode Completion Style Selector */}
                {selectedCandidate && selectedCandidate.hasPlaytime && (
                  <div className="space-y-2">
                    <span className="block font-display text-xs font-bold uppercase tracking-wider theme-text-secondary text-center">
                      Come vuoi completarlo?
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      {completionOptions.map((opt) => {
                        const active = durationMode === opt.mode;
                        return (
                          <button
                            key={opt.mode}
                            type="button"
                            onClick={() => setDurationMode(opt.mode)}
                            className={`min-h-[62px] p-2.5 theme-radius-control text-center transition-all cursor-pointer flex flex-col items-center justify-between ${
                              active
                                ? 'rgb-active-chip'
                                : 'glass-well theme-text-secondary hover:opacity-90'
                            }`}
                          >
                            <span className="font-display text-[11px] font-bold uppercase tracking-wide leading-tight">
                              {opt.label}
                            </span>
                            <span
                              className={`font-mono tabular-nums text-sm font-bold mt-1 ${
                                active ? 'opacity-95' : 'theme-text'
                              }`}
                            >
                              {formatHoursShort(opt.hours ?? 0)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Manual hours fallback / custom preset buttons */}
                {manualFallbackOpen && (!selectedCandidate || !selectedCandidate.hasPlaytime) && (
                  <div className="space-y-2.5 text-center">
                    <label
                      htmlFor="single-fallback-hours"
                      className="block font-display text-xs font-bold uppercase tracking-wider theme-text-secondary text-center"
                    >
                      Ore stimate per completarlo
                    </label>
                    <div className="flex flex-wrap justify-center gap-1.5">
                      {QUICK_DURATION_PRESETS.map((preset) => {
                        const active = manualFallbackHours === String(preset.hours);
                        return (
                          <button
                            key={preset.hours}
                            type="button"
                            onClick={() => setManualFallbackHours(String(preset.hours))}
                            className={`min-h-[36px] px-3 py-1 theme-radius-small font-display text-xs font-bold uppercase tracking-wide cursor-pointer transition-colors ${
                              active
                                ? 'rgb-active-chip'
                                : 'glass-btn-soft theme-text-secondary'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                    <input
                      id="single-fallback-hours"
                      type="number"
                      min="0.5"
                      max="300"
                      step="0.5"
                      required
                      value={manualFallbackHours}
                      onChange={(e) => setManualFallbackHours(e.target.value)}
                      placeholder="Es. 12"
                      className="w-full min-h-[44px] px-3 py-2 theme-input font-mono text-sm font-bold text-center"
                    />
                  </div>
                )}

                {/* Priority selector */}
                <div>
                  <span className="block font-display text-xs font-bold uppercase tracking-wider theme-text-secondary mb-1.5 text-center">
                    Priorità nel backlog
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'alta', label: 'Alta' },
                        { id: 'media', label: 'Media' },
                        { id: 'bassa', label: 'Bassa' },
                      ] as const
                    ).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setPriority(p.id)}
                        className={`min-h-[44px] px-3 py-2 theme-radius-control font-display text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
                          priority === p.id
                            ? 'rgb-active-chip'
                            : 'glass-well theme-text-secondary hover:opacity-90'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Collection State selector */}
                <div className="space-y-1.5">
                  <span className="block font-display text-xs font-bold uppercase tracking-wider theme-text-secondary text-center">
                    Dove vuoi inserirlo?
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'collection', label: 'Solo collezione' },
                        { id: 'backlog', label: 'Nel backlog' },
                        { id: 'completed', label: 'Completato' },
                        { id: 'dropped', label: 'Droppato' },
                      ] as const
                    ).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setInitialStatus(s.id)}
                        className={`min-h-[44px] px-2.5 py-2 theme-radius-control font-display text-xs font-bold uppercase tracking-wider transition-all whitespace-nowrap cursor-pointer ${
                          initialStatus === s.id
                            ? 'rgb-active-chip'
                            : 'glass-well theme-text-secondary hover:opacity-90'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                  {initialStatus === 'collection' && (
                    <p className="text-xs theme-text-muted text-center">
                      Resta in collezione senza entrare subito nel backlog. Potrai inserirlo quando vuoi.
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={
                    loadingSingle ||
                    !title.trim() ||
                    (candidates.length > 1 && !selectedCandidate && !manualFallbackOpen)
                  }
                  className="w-full min-h-[50px] glass-btn-primary text-sm font-bold uppercase tracking-wider disabled:opacity-45 inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {loadingSingle && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {loadingSingle
                      ? 'Ricerca su HowLongToBeat...'
                      : canSubmitDirect
                        ? initialStatus === 'collection'
                          ? 'Aggiungi alla collezione'
                          : initialStatus === 'completed'
                            ? 'Aggiungi ai completati'
                            : initialStatus === 'dropped'
                              ? 'Aggiungi ai droppati'
                              : 'Aggiungi al backlog'
                        : candidates.length > 1
                          ? 'Seleziona un gioco sopra'
                          : 'Cerca titolo'}
                  </span>
                </button>
              </form>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
