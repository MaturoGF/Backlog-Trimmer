import {
  DurationMode,
  GameItem,
  GamePriority,
  GameStatus,
  SortStrategy,
} from '../types';
import {
  ColorMode,
  DEFAULT_THEME_SETTINGS,
  ThemeSettings,
  ThemeStyle,
} from './theme';
import {
  DEFAULT_NOTIFICATION_SETTINGS,
  NotificationSettings,
} from './notifications';

export interface BackupPrefs {
  preferredSessionHours: number;
  weeklyBudgetHours?: number;
  strategy: SortStrategy;
  acceptedGameIds: string[];
}

export interface BacklogBackupPayload {
  version: 1;
  exportedAt: string;
  appName: 'Backlog Trimmer';
  games: GameItem[];
  prefs: BackupPrefs;
  theme?: ThemeSettings;
  notifications?: NotificationSettings;
}

const VALID_PRIORITIES: GamePriority[] = ['alta', 'media', 'bassa'];
const VALID_STATUSES: GameStatus[] = ['backlog', 'playing', 'completed', 'dropped', 'collection'];
const VALID_DURATIONS: DurationMode[] = ['main', 'extra', 'completionist'];
const VALID_STRATEGIES: SortStrategy[] = ['quick_wins', 'balanced', 'priority'];

export async function downloadBackupFile(payload: BacklogBackupPayload): Promise<void> {
  const dateStamp = new Date().toISOString().slice(0, 10);
  const fileName = `backlog-trimmer-backup-${dateStamp}.json`;
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });

  const isCapacitorNative =
    typeof window !== 'undefined' &&
    Boolean(
      (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()
    );

  if (isCapacitorNative && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File([blob], fileName, { type: 'application/json' });
      if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: 'Backup Backlog Trimmer',
        });
        return;
      }
      await navigator.share({
        title: 'Backup Backlog Trimmer',
        text: json,
      });
      return;
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return;
      }
    }
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function parseBackupFile(rawText: string): BacklogBackupPayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Il file selezionato non è un JSON valido.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Formato backup non riconosciuto.');
  }

  const obj = parsed as Record<string, unknown>;
  if (!Array.isArray(obj.games)) {
    throw new Error('Il file non contiene una lista di giochi valida.');
  }

  const sanitizedGames: GameItem[] = obj.games.map((raw, idx) => {
    if (!raw || typeof raw !== 'object') {
      throw new Error(`Voce gioco #${idx + 1} non valida.`);
    }
    const g = raw as Record<string, unknown>;
    const title = typeof g.title === 'string' ? g.title.trim() : '';
    if (!title) {
      throw new Error(`Il gioco #${idx + 1} non ha un titolo valido.`);
    }

    const mainHours =
      typeof g.mainHours === 'number' && Number.isFinite(g.mainHours) && g.mainHours > 0
        ? g.mainHours
        : 10;
    const extraHours =
      typeof g.extraHours === 'number' && Number.isFinite(g.extraHours) && g.extraHours > 0
        ? g.extraHours
        : mainHours;
    const completionistHours =
      typeof g.completionistHours === 'number' &&
      Number.isFinite(g.completionistHours) &&
      g.completionistHours > 0
        ? g.completionistHours
        : undefined;

    const playedHours =
      typeof g.playedHours === 'number' && Number.isFinite(g.playedHours) && g.playedHours >= 0
        ? g.playedHours
        : 0;

    const durationMode: DurationMode = VALID_DURATIONS.includes(g.durationMode as DurationMode)
      ? (g.durationMode as DurationMode)
      : 'main';
    const priority: GamePriority = VALID_PRIORITIES.includes(g.priority as GamePriority)
      ? (g.priority as GamePriority)
      : 'media';
    const status: GameStatus = VALID_STATUSES.includes(g.status as GameStatus)
      ? (g.status as GameStatus)
      : 'backlog';

    return {
      id: typeof g.id === 'string' && g.id.trim() ? g.id : `g-imp-${Date.now()}-${idx}`,
      title,
      releaseYear:
        typeof g.releaseYear === 'number' && Number.isFinite(g.releaseYear)
          ? g.releaseYear
          : undefined,
      mainHours,
      extraHours,
      completionistHours,
      durationMode,
      playedHours,
      priority,
      platform: typeof g.platform === 'string' && g.platform.trim() ? g.platform : 'Console / PC',
      status,
      orderIndex:
        typeof g.orderIndex === 'number' && Number.isFinite(g.orderIndex) ? g.orderIndex : idx,
      rating:
        typeof g.rating === 'number' && g.rating >= 1 && g.rating <= 5 ? g.rating : undefined,
      metacriticScore:
        typeof g.metacriticScore === 'number' && g.metacriticScore >= 1 && g.metacriticScore <= 100
          ? Math.round(g.metacriticScore)
          : undefined,
      coverUrl:
        typeof g.coverUrl === 'string' && /^https?:\/\//i.test(g.coverUrl.trim())
          ? g.coverUrl.trim()
          : undefined,
      notes: typeof g.notes === 'string' ? g.notes : undefined,
      completedAt: typeof g.completedAt === 'string' ? g.completedAt : undefined,
      droppedAt: typeof g.droppedAt === 'string' ? g.droppedAt : undefined,
    };
  });

  const rawPrefs =
    obj.prefs && typeof obj.prefs === 'object' ? (obj.prefs as Record<string, unknown>) : {};

  const preferredSessionHours =
    typeof rawPrefs.preferredSessionHours === 'number' &&
    Number.isFinite(rawPrefs.preferredSessionHours) &&
    rawPrefs.preferredSessionHours >= 0.5 &&
    rawPrefs.preferredSessionHours <= 12
      ? rawPrefs.preferredSessionHours
      : 2;

  const weeklyBudgetHours =
    typeof rawPrefs.weeklyBudgetHours === 'number' &&
    Number.isFinite(rawPrefs.weeklyBudgetHours) &&
    rawPrefs.weeklyBudgetHours >= 1 &&
    rawPrefs.weeklyBudgetHours <= 60
      ? Math.round(rawPrefs.weeklyBudgetHours * 10) / 10
      : 8;

  const strategy: SortStrategy = VALID_STRATEGIES.includes(rawPrefs.strategy as SortStrategy)
    ? (rawPrefs.strategy as SortStrategy)
    : 'balanced';

  const gameIds = new Set(sanitizedGames.map((g) => g.id));
  const acceptedGameIds = Array.isArray(rawPrefs.acceptedGameIds)
    ? rawPrefs.acceptedGameIds.filter(
        (id): id is string => typeof id === 'string' && gameIds.has(id)
      )
    : [];

  let theme: ThemeSettings | undefined;
  if (obj.theme && typeof obj.theme === 'object') {
    const t = obj.theme as Record<string, unknown>;
    const style: ThemeStyle =
      t.style === 'rgb' ||
      t.style === 'minimal' ||
      t.style === 'monet' ||
      t.style === 'dynamic'
        ? t.style
        : DEFAULT_THEME_SETTINGS.style;
    const mode: ColorMode =
      t.mode === 'light' || t.mode === 'dark' || t.mode === 'system'
        ? t.mode
        : DEFAULT_THEME_SETTINGS.mode;
    const accentColor =
      typeof t.accentColor === 'string' && /^#[0-9a-fA-F]{3,6}$/.test(t.accentColor)
        ? t.accentColor
        : DEFAULT_THEME_SETTINGS.accentColor;
    theme = { style, mode, accentColor };
  }

  let notifications: NotificationSettings | undefined;
  if (obj.notifications && typeof obj.notifications === 'object') {
    const n = obj.notifications as Record<string, unknown>;
    const reminderTime =
      typeof n.reminderTime === 'string' && /^\d{2}:\d{2}$/.test(n.reminderTime)
        ? n.reminderTime
        : DEFAULT_NOTIFICATION_SETTINGS.reminderTime;
    notifications = {
      enabled: Boolean(n.enabled),
      reminderTime,
    };
  }

  return {
    version: 1,
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
    appName: 'Backlog Trimmer',
    games: sanitizedGames,
    prefs: {
      preferredSessionHours,
      weeklyBudgetHours,
      strategy,
      acceptedGameIds,
    },
    theme,
    notifications,
  };
}
