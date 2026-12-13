import React, { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BellOff, Download, Moon, Sun, Upload, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import {
  GamingAlertBellIcon,
  GamingDeviceIcon,
  GamingQuestDoneIcon,
  GamingRankStarIcon,
  GamingSaveCartIcon,
  GamingThemeCoreIcon,
} from './GamingIcons';
import { BacklogBackupPayload, parseBackupFile } from '../utils/backup';
import {
  NotificationSettings,
  getNotificationPermissionState,
  requestNotificationPermission,
} from '../utils/notifications';
import { SystemThemeSnapshot } from '../utils/systemTheme';
import {
  ACCENT_PRESETS,
  ColorMode,
  ThemeSettings,
  ThemeStyle,
  resolveDynamicSeedColor,
  resolveEffectiveMode,
} from '../utils/theme';

interface SettingsModalProps {
  isOpen: boolean;
  settings: ThemeSettings;
  systemThemeSnap?: SystemThemeSnapshot | null;
  notificationSettings: NotificationSettings;
  gamesCount: number;
  onChange: (next: ThemeSettings) => void;
  onChangeNotifications: (next: NotificationSettings) => void;
  onTestNotification: () => Promise<{ ok: boolean; error?: string }>;
  onExportBackup: () => void;
  onImportBackup: (payload: BacklogBackupPayload) => void;
  onClose: () => void;
}

const SOFT_EASE = [0.22, 1, 0.36, 1] as const;

const THEME_STYLE_OPTIONS: Array<{
  id: ThemeStyle;
  label: string;
  desc: string;
}> = [
  {
    id: 'rgb',
    label: 'RGB',
    desc: 'Vetro gaming con LED animati',
  },
  {
    id: 'minimal',
    label: 'Minimal',
    desc: 'Solo nero o bianco e accento',
  },
  {
    id: 'monet',
    label: 'Monet',
    desc: 'Toni morbidi personalizzati',
  },
  {
    id: 'dynamic',
    label: 'Dinamico',
    desc: 'Segue il tema del telefono',
  },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  settings,
  systemThemeSnap,
  notificationSettings,
  gamesCount,
  onChange,
  onChangeNotifications,
  onTestNotification,
  onExportBackup,
  onImportBackup,
  onClose,
}) => {
  const { isInstallable, isInstalled, isAndroidBrowser, isIOS, install } = usePWAInstall();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [installFeedback, setInstallFeedback] = useState<string | null>(null);
  const [backupFeedback, setBackupFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [notifFeedback, setNotifFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [isTestingNotif, setIsTestingNotif] = useState(false);

  const handleInstallClick = async () => {
    setInstallFeedback(null);
    const accepted = await install();
    if (accepted) {
      setInstallFeedback('App aggiunta alla schermata Home.');
    }
  };

  const handleToggleNotifications = async () => {
    setNotifFeedback(null);
    if (notificationSettings.enabled) {
      onChangeNotifications({ ...notificationSettings, enabled: false });
      setNotifFeedback({
        type: 'success',
        text: 'Promemoria disattivati.',
      });
      return;
    }

    let perm = await getNotificationPermissionState();
    if (perm === 'prompt') {
      perm = await requestNotificationPermission();
    }

    if (perm === 'unsupported') {
      setNotifFeedback({
        type: 'error',
        text: 'Notifiche non supportate in questo browser; funzioneranno nell’app Android.',
      });
      return;
    }

    if (perm !== 'granted') {
      setNotifFeedback({
        type: 'error',
        text: 'Permesso notifiche negato. Abilitalo dalle impostazioni di sistema.',
      });
      return;
    }

    onChangeNotifications({ ...notificationSettings, enabled: true });
    setNotifFeedback({
      type: 'success',
      text: `Promemoria giornaliero attivo alle ${notificationSettings.reminderTime}.`,
    });
  };

  const handleTestNotifClick = async () => {
    setNotifFeedback(null);
    setIsTestingNotif(true);
    try {
      const res = await onTestNotification();
      if (res.ok) {
        setNotifFeedback({
          type: 'success',
          text: 'Notifica di prova inviata.',
        });
      } else {
        setNotifFeedback({
          type: 'error',
          text: res.error ?? 'Impossibile inviare la notifica di prova.',
        });
      }
    } finally {
      setIsTestingNotif(false);
    }
  };

  const setStyle = (style: ThemeStyle) =>
    onChange({
      ...settings,
      style,
      mode: style === 'dynamic' ? 'system' : settings.mode,
    });
  const setMode = (mode: ColorMode) => onChange({ ...settings, mode });
  const setAccentColor = (accentColor: string) => onChange({ ...settings, accentColor });

  const effectiveMode = resolveEffectiveMode(settings.mode, systemThemeSnap);
  const dynamicSeedColor = resolveDynamicSeedColor(settings, systemThemeSnap);
  const hasNativeOrWebSystemColor = Boolean(
    systemThemeSnap?.monetSupported || systemThemeSnap?.webAccentHex
  );

  const isCustomColor = !ACCENT_PRESETS.some(
    (p) => p.hex.toLowerCase() === settings.accentColor.toLowerCase()
  );

  const handleExportClick = () => {
    onExportBackup();
    setBackupFeedback({
      type: 'success',
      text: `Backup esportato (${gamesCount} giochi).`,
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const payload = parseBackupFile(text);
      onImportBackup(payload);
      setBackupFeedback({
        type: 'success',
        text: `Backup ripristinato: ${payload.games.length} giochi caricati.`,
      });
    } catch (err) {
      setBackupFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Impossibile leggere il file di backup.',
      });
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center theme-backdrop backdrop-blur-md p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Impostazioni tema e backup"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.97 }}
            transition={{ duration: 0.24, ease: SOFT_EASE }}
            className="w-full sm:max-w-md glass-panel-strong hud-corners max-h-[90vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sm:hidden pt-3 pb-1 flex justify-center">
              <div className="w-12 h-1 rgb-led-strip" />
            </div>

            <div className="relative px-12 py-3.5 border-b theme-border text-center">
              <div>
                <h2 className="font-display text-lg font-bold uppercase tracking-wider theme-text">
                  Impostazioni
                </h2>
                <p className="text-[13px] theme-text-muted">
                  Tema, notifiche di sessione e backup dati
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Chiudi impostazioni"
                className="absolute top-1/2 -translate-y-1/2 right-2.5 min-h-[44px] min-w-[44px] flex items-center justify-center theme-icon-btn cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5 text-center">
              {/* Theme Style Selector */}
              <div className="space-y-2">
                <span className="font-display text-xs font-bold uppercase tracking-wider theme-text-secondary block text-center">
                  Stile tema
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {THEME_STYLE_OPTIONS.map((opt) => {
                    const active = settings.style === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setStyle(opt.id)}
                        className={`min-h-[72px] p-3 text-center flex flex-col items-center justify-between transition-all cursor-pointer theme-radius-control ${
                          active
                            ? 'rgb-active-chip'
                            : 'glass-well theme-text hover:opacity-90'
                        }`}
                      >
                        <span className="font-display text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1">
                          <span>{opt.label}</span>
                          {opt.id === 'rgb' && <GamingRankStarIcon className="w-3.5 h-3.5 shrink-0" />}
                          {opt.id === 'dynamic' && <GamingDeviceIcon className="w-3.5 h-3.5 shrink-0" />}
                        </span>
                        <span
                          className={`text-[11px] leading-snug mt-1 ${
                            active ? 'opacity-90' : 'theme-text-muted'
                          }`}
                        >
                          {opt.desc}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Light / Dark / System Mode Selector */}
              <div className="space-y-2">
                <span className="font-display text-xs font-bold uppercase tracking-wider theme-text-secondary block text-center">
                  Aspetto ({settings.style === 'minimal' ? 'Nero, Bianco o Sistema' : 'Chiaro, Scuro o Sistema'})
                </span>
                <div className="grid grid-cols-3 gap-1.5 p-1 glass-well">
                  <button
                    type="button"
                    onClick={() => setMode('dark')}
                    className={`min-h-[42px] px-2 py-2 theme-radius-small font-display text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      settings.mode === 'dark'
                        ? 'rgb-active-chip'
                        : 'theme-text-muted hover:theme-text'
                    }`}
                  >
                    <Moon className="w-3.5 h-3.5 shrink-0" />
                    <span>{settings.style === 'minimal' ? 'Nero' : 'Scuro'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('light')}
                    className={`min-h-[42px] px-2 py-2 theme-radius-small font-display text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      settings.mode === 'light'
                        ? 'rgb-active-chip'
                        : 'theme-text-muted hover:theme-text'
                    }`}
                  >
                    <Sun className="w-3.5 h-3.5 shrink-0" />
                    <span>{settings.style === 'minimal' ? 'Bianco' : 'Chiaro'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('system')}
                    className={`min-h-[42px] px-2 py-2 theme-radius-small font-display text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      settings.mode === 'system'
                        ? 'rgb-active-chip'
                        : 'theme-text-muted hover:theme-text'
                    }`}
                  >
                    <GamingDeviceIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>Sistema</span>
                  </button>
                </div>
              </div>

              {/* Dynamic System Monet Status (Dinamico only) */}
              {settings.style === 'dynamic' && (
                <div className="p-3.5 glass-well space-y-2.5 text-center">
                  <div className="flex items-center justify-center gap-2">
                    <span
                      className="w-4 h-4 rounded-full border border-black/20 shrink-0"
                      style={{ backgroundColor: dynamicSeedColor }}
                      aria-hidden="true"
                    />
                    <span className="font-display text-xs font-bold uppercase tracking-wider theme-text">
                      Monet Dinamico attivo
                    </span>
                  </div>
                  <p className="text-[11px] theme-text-muted leading-relaxed">
                    {systemThemeSnap?.monetSupported
                      ? 'Palette e modalità chiaro/scuro sincronizzate automaticamente con il tema del telefono (Material You).'
                      : systemThemeSnap?.webAccentHex
                        ? 'Colore rilevato dal sistema operativo. Su Android si adatta automaticamente al colore impostato sul telefono.'
                        : 'Su Android si aggiorna automaticamente al colore impostato sul telefono (es. rosso, blu, verde). Qui puoi provare un colore di anteprima:'}
                  </p>
                </div>
              )}

              {/* Accent Color Picker (Minimal, Monet, or Browser Fallback Preview for Dynamic) */}
              {(settings.style === 'minimal' ||
                settings.style === 'monet' ||
                (settings.style === 'dynamic' && !hasNativeOrWebSystemColor)) && (
                <div className="space-y-2.5">
                  <div className="space-y-0.5 text-center">
                    <span className="font-display text-xs font-bold uppercase tracking-wider theme-text-secondary block">
                      {settings.style === 'dynamic' ? 'Colore di anteprima (browser)' : 'Colore accento'}
                    </span>
                    <span className="text-[11px] theme-text-muted block">
                      {settings.style === 'monet' || settings.style === 'dynamic'
                        ? 'Genera la palette Monet'
                        : 'Colore dettagli Minimal'}
                    </span>
                  </div>

                  <div className="grid grid-cols-5 gap-2">
                    {ACCENT_PRESETS.map((preset) => {
                      const active =
                        settings.accentColor.toLowerCase() === preset.hex.toLowerCase();
                      const swatchBg =
                        preset.hex === '#ffffff' && effectiveMode === 'light'
                          ? '#09090b'
                          : preset.hex;
                      return (
                        <button
                          key={preset.hex}
                          type="button"
                          onClick={() => setAccentColor(preset.hex)}
                          aria-label={`Accento ${preset.label}`}
                          title={preset.label}
                          className={`min-h-[44px] p-1.5 theme-radius-small border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                            active
                              ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)]'
                              : 'theme-border glass-well hover:opacity-90'
                          }`}
                        >
                          <span
                            className="w-5 h-5 rounded-full border border-black/20 flex items-center justify-center"
                            style={{ backgroundColor: swatchBg }}
                          >
                            {active && (
                              <span
                                className="flex items-center justify-center"
                                style={{
                                  color:
                                    swatchBg.toLowerCase() === '#ffffff' ? '#09090b' : '#ffffff',
                                }}
                              >
                                <GamingQuestDoneIcon className="w-3 h-3" />
                              </span>
                            )}
                          </span>
                          <span className="text-[10px] font-semibold theme-text-secondary truncate max-w-full">
                            {preset.label}
                          </span>
                        </button>
                      );
                    })}

                    <label
                      className={`min-h-[44px] p-1.5 theme-radius-small border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                        isCustomColor
                          ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)]'
                          : 'theme-border glass-well hover:opacity-90'
                      }`}
                      title="Scegli colore personalizzato"
                    >
                      <span
                        className="w-5 h-5 rounded-full border border-black/20 flex items-center justify-center"
                        style={{
                          backgroundColor: isCustomColor ? settings.accentColor : 'transparent',
                          color: isCustomColor ? '#ffffff' : 'var(--app-text)',
                        }}
                      >
                        <GamingThemeCoreIcon className="w-3.5 h-3.5" />
                      </span>
                      <span className="text-[10px] font-semibold theme-text-secondary">
                        Altro
                      </span>
                      <input
                        type="color"
                        value={settings.accentColor}
                        onChange={(e) => setAccentColor(e.target.value)}
                        aria-label="Scegli colore accento personalizzato"
                        className="sr-only"
                      />
                    </label>
                  </div>
                </div>
              )}

              {/* Notifications & Reminders Section */}
              <div className="pt-4 border-t theme-border space-y-3 text-center">
                <div className="flex flex-col items-center gap-2">
                  <div>
                    <span className="font-display text-xs font-bold uppercase tracking-wider theme-text-secondary block">
                      Notifiche sessione
                    </span>
                    <span className="text-xs theme-text-muted block mt-0.5">
                      Promemoria giornaliero per la tua sessione di gioco
                    </span>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={notificationSettings.enabled}
                    onClick={handleToggleNotifications}
                    className={`min-h-[42px] px-4 py-2 theme-radius-control font-display text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-all ${
                      notificationSettings.enabled ? 'rgb-active-chip' : 'glass-btn-soft'
                    }`}
                  >
                    {notificationSettings.enabled ? (
                      <>
                        <GamingAlertBellIcon className="w-4 h-4" />
                        <span>Attive</span>
                      </>
                    ) : (
                      <>
                        <BellOff className="w-4 h-4" />
                        <span>Disattive</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="p-3 glass-well space-y-2.5">
                  <div className="flex items-center justify-center gap-3 flex-wrap">
                    <label
                      htmlFor="notif-reminder-time"
                      className="text-xs font-semibold theme-text-secondary"
                    >
                      Orario promemoria
                    </label>
                    <input
                      id="notif-reminder-time"
                      type="time"
                      value={notificationSettings.reminderTime}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (/^\d{2}:\d{2}$/.test(val)) {
                          onChangeNotifications({ ...notificationSettings, reminderTime: val });
                        }
                      }}
                      className="min-h-[40px] px-3 py-1.5 theme-input font-mono text-sm font-bold text-center"
                    />
                  </div>

                  <div className="flex justify-center">
                    <button
                      type="button"
                      disabled={isTestingNotif}
                      onClick={handleTestNotifClick}
                      className="min-h-[38px] px-4 py-1.5 glass-btn-soft font-display text-[11px] font-bold uppercase tracking-wider cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      {isTestingNotif ? 'Invio...' : 'Invia prova'}
                    </button>
                  </div>
                </div>

                {notifFeedback && (
                  <p
                    role="status"
                    className={`text-xs font-semibold text-center ${
                      notifFeedback.type === 'error' ? 'text-rose-400' : 'rgb-text'
                    }`}
                  >
                    {notifFeedback.text}
                  </p>
                )}
              </div>

              {/* Android App Install Section (hidden when already installed or native) */}
              {!isInstalled && (isInstallable || isAndroidBrowser || isIOS) && (
                <div className="pt-4 border-t theme-border space-y-2.5 text-center">
                  <div className="flex items-center justify-center gap-2">
                    <GamingDeviceIcon className="w-4 h-4 theme-accent" />
                    <span className="font-display text-xs font-bold uppercase tracking-wider theme-text-secondary">
                      App Android
                    </span>
                  </div>

                  {isInstallable ? (
                    <>
                      <p className="text-xs theme-text-muted leading-relaxed">
                        Installa Backlog Trimmer su Android per usarla a schermo intero, offline e
                        con l’icona dedicata nella schermata Home.
                      </p>
                      <button
                        type="button"
                        onClick={() => void handleInstallClick()}
                        className="w-full min-h-[44px] px-4 py-2 glass-btn-primary text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <GamingDeviceIcon className="w-4 h-4" />
                        <span>Installa app Android</span>
                      </button>
                    </>
                  ) : isAndroidBrowser ? (
                    <p className="text-xs theme-text-muted leading-relaxed">
                      Su Android Chrome apri il menu ⋮ in alto a destra e tocca{' '}
                      <strong className="theme-text">Installa app</strong> (o «Aggiungi a schermata
                      Home») per avviarla come app standalone.
                    </p>
                  ) : (
                    <p className="text-xs theme-text-muted leading-relaxed">
                      Tocca Condividi nel browser e scegli{' '}
                      <strong className="theme-text">Aggiungi alla schermata Home</strong>.
                    </p>
                  )}

                  {installFeedback && (
                    <p role="status" className="text-xs font-semibold rgb-text text-center">
                      {installFeedback}
                    </p>
                  )}
                </div>
              )}

              {/* Backup & Restore Section */}
              <div className="pt-4 border-t theme-border space-y-2.5 text-center">
                <div className="flex items-center justify-center gap-2 flex-wrap">
                  <GamingSaveCartIcon className="w-4 h-4 theme-accent" />
                  <span className="font-display text-xs font-bold uppercase tracking-wider theme-text-secondary">
                    Backup e ripristino
                  </span>
                  <span className="theme-text-muted" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-[11px] font-mono tabular-nums theme-text-muted">
                    {gamesCount} giochi salvati
                  </span>
                </div>

                <p className="text-xs theme-text-muted leading-relaxed">
                  Esporta un file con tutto il backlog, le ore giocate e i completati per non
                  perdere i dati o spostarli su un altro dispositivo.
                </p>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleExportClick}
                    className="min-h-[44px] px-3 py-2 glass-btn-soft font-display text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <span>Esporta</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[44px] px-3 py-2 glass-btn-soft font-display text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Upload className="w-4 h-4 shrink-0" />
                    <span>Ripristina</span>
                  </button>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleFileChange}
                    aria-label="Seleziona file di backup JSON"
                    className="sr-only"
                  />
                </div>

                {backupFeedback && (
                  <p
                    role="status"
                    className={`text-xs font-semibold text-center ${
                      backupFeedback.type === 'error' ? 'text-rose-400' : 'rgb-text'
                    }`}
                  >
                    {backupFeedback.text}
                  </p>
                )}
              </div>
            </div>

            <div className="p-4 border-t theme-border">
              <button
                type="button"
                onClick={onClose}
                className="w-full min-h-[46px] glass-btn-primary text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                Fatto
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
