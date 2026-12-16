import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUpDown, Check, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { GamePriority } from '../types';
import {
  BacklogStatusFilter,
  GameListSort,
  SORT_OPTIONS,
} from '../utils/gameSort';

interface FilterSortModalProps {
  isOpen: boolean;
  onClose: () => void;
  statusFilter?: BacklogStatusFilter;
  onChangeStatusFilter?: (next: BacklogStatusFilter) => void;
  statusCounts?: {
    active: number;
    playing: number;
    completed: number;
    all: number;
  };
  priorityFilter: 'all' | GamePriority;
  onChangePriorityFilter: (next: 'all' | GamePriority) => void;
  sortBy: GameListSort;
  onChangeSortBy: (next: GameListSort) => void;
  hasActiveFilters: boolean;
  onReset: () => void;
  resultCount: number;
}

const CALM_EASE = [0.25, 0.1, 0.25, 1] as const;

export const FilterSortModal: React.FC<FilterSortModalProps> = ({
  isOpen,
  onClose,
  statusFilter,
  onChangeStatusFilter,
  statusCounts,
  priorityFilter,
  onChangePriorityFilter,
  sortBy,
  onChangeSortBy,
  hasActiveFilters,
  onReset,
  resultCount,
}) => {
  const showStatusSection =
    statusFilter !== undefined && onChangeStatusFilter !== undefined;

  const statusOptions: Array<{ id: BacklogStatusFilter; label: string; count?: number }> = [
    { id: 'active', label: 'Attivi', count: statusCounts?.active },
    { id: 'playing', label: 'In corso', count: statusCounts?.playing },
    { id: 'completed', label: 'Finiti', count: statusCounts?.completed },
    { id: 'all', label: 'Tutti', count: statusCounts?.all },
  ];

  const priorityOptions: Array<{ id: 'all' | GamePriority; label: string }> = [
    { id: 'all', label: 'Tutte' },
    { id: 'alta', label: 'Alta' },
    { id: 'media', label: 'Media' },
    { id: 'bassa', label: 'Bassa' },
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center theme-backdrop backdrop-blur-md p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Filtri e ordinamento"
        >
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.98 }}
            transition={{ duration: 0.18, ease: CALM_EASE }}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md max-h-[88dvh] overflow-y-auto glass-panel-strong hud-corners p-5 space-y-4 relative"
          >
            {/* Mobile Sheet Drag Handle */}
            <div
              aria-hidden="true"
              className="w-10 h-1 rounded-full bg-white/20 mx-auto sm:hidden"
            />

            {/* Header */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 theme-accent shrink-0" />
                <h3 className="font-display text-lg font-bold uppercase tracking-wide theme-text">
                  Filtri e ordine
                </h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Chiudi filtri"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center theme-icon-btn cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Section 1: Stato (Attivi, In corso, Finiti, Tutti) */}
            {showStatusSection && (
              <div className="border-t theme-border pt-3.5 space-y-2">
                <p className="font-display text-xs font-bold uppercase tracking-wider theme-text-muted">
                  Stato
                </p>
                <div className="grid grid-cols-2 gap-2" role="group" aria-label="Filtra per stato">
                  {statusOptions.map((opt) => {
                    const active = statusFilter === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onChangeStatusFilter(opt.id)}
                        className={`min-h-[44px] px-3 py-2 theme-radius-control font-display text-xs font-bold uppercase tracking-wider flex items-center justify-between gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'rgb-active-chip'
                            : 'glass-btn-soft theme-text-secondary hover:theme-text'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {typeof opt.count === 'number' && (
                          <span className="font-mono text-[11px] tabular-nums opacity-85">
                            {opt.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Section 2: Priorità */}
            <div className="border-t theme-border pt-3.5 space-y-2">
              <p className="font-display text-xs font-bold uppercase tracking-wider theme-text-muted">
                Priorità
              </p>
              <div
                className="grid grid-cols-4 gap-1.5"
                role="group"
                aria-label="Filtra per priorità"
              >
                {priorityOptions.map((opt) => {
                  const active = priorityFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onChangePriorityFilter(opt.id)}
                      className={`min-h-[42px] px-2 py-1.5 theme-radius-control font-display text-xs font-bold uppercase tracking-wide flex items-center justify-center transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'rgb-active-chip'
                          : 'glass-btn-soft theme-text-secondary hover:theme-text'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Section 3: Ordina per */}
            <div className="border-t theme-border pt-3.5 space-y-2">
              <div className="flex items-center gap-1.5">
                <ArrowUpDown className="w-3.5 h-3.5 theme-text-muted" />
                <p className="font-display text-xs font-bold uppercase tracking-wider theme-text-muted">
                  Ordina per
                </p>
              </div>
              <div className="grid grid-cols-1 gap-1.5" role="group" aria-label="Ordina lista giochi">
                {SORT_OPTIONS.map((opt) => {
                  const active = sortBy === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onChangeSortBy(opt.id)}
                      className={`min-h-[44px] px-3.5 py-2 theme-radius-control font-display text-xs font-bold uppercase tracking-wider flex items-center justify-between gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'rgb-active-chip'
                          : 'glass-btn-soft theme-text-secondary hover:theme-text'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {active && <Check className="w-4 h-4 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Footer Actions */}
            <div className="border-t theme-border pt-3.5 flex items-center gap-2">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={onReset}
                  className="min-h-[44px] px-3.5 py-2 glass-btn-soft font-display text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Ripristina</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="flex-1 min-h-[44px] px-4 py-2 glass-btn-primary text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center cursor-pointer whitespace-nowrap"
              >
                {resultCount === 1 ? 'Mostra 1 gioco' : `Mostra ${resultCount} giochi`}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
