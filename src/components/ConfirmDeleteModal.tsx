import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Trash2, X } from 'lucide-react';

interface ConfirmDeleteModalProps {
  titles: string[];
  onConfirm: () => void;
  onCancel: () => void;
}

const SOFT_EASE = [0.22, 1, 0.36, 1] as const;

export const ConfirmDeleteModal: React.FC<ConfirmDeleteModalProps> = ({
  titles,
  onConfirm,
  onCancel,
}) => {
  const isOpen = titles.length > 0;
  const isSingle = titles.length === 1;

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onCancel]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center theme-backdrop backdrop-blur-md p-3 sm:p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="confirm-delete-title"
          aria-describedby="confirm-delete-desc"
          onClick={onCancel}
        >
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ duration: 0.22, ease: SOFT_EASE }}
            className="w-full sm:max-w-sm glass-panel-strong hud-corners overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-[2.5px] w-full rgb-led-strip" aria-hidden="true" />

            <div className="p-5 space-y-4 text-center relative">
              <button
                type="button"
                onClick={onCancel}
                aria-label="Annulla eliminazione"
                className="absolute top-3 right-3 min-h-[38px] min-w-[38px] flex items-center justify-center theme-icon-btn cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="w-11 h-11 mx-auto theme-radius-control bg-rose-500/15 border border-rose-500/35 text-rose-400 flex items-center justify-center">
                <Trash2 className="w-5 h-5" />
              </div>

              <div className="space-y-1.5">
                <h2
                  id="confirm-delete-title"
                  className="font-display text-lg font-bold uppercase tracking-wide theme-text"
                >
                  {isSingle ? 'Eliminare questo gioco?' : `Eliminare ${titles.length} giochi?`}
                </h2>

                <p id="confirm-delete-desc" className="text-[13px] theme-text-muted leading-relaxed">
                  {isSingle ? (
                    <>
                      Stai per rimuovere{' '}
                      <strong className="theme-text">{titles[0]}</strong> dalla tua libreria.
                    </>
                  ) : (
                    <>
                      Stai per rimuovere definitivamente{' '}
                      <strong className="theme-text">
                        {titles.slice(0, 3).join(', ')}
                        {titles.length > 3 ? ` e altri ${titles.length - 3}` : ''}
                      </strong>
                      .
                    </>
                  )}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onCancel}
                  className="min-h-[46px] px-4 py-2 glass-btn-soft font-display text-xs font-bold uppercase tracking-wider cursor-pointer"
                >
                  Annulla
                </button>
                <button
                  type="button"
                  onClick={onConfirm}
                  className="min-h-[46px] px-4 py-2 theme-radius-control bg-rose-600 hover:bg-rose-500 text-white border border-rose-400/40 font-display text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer"
                >
                  Elimina
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
