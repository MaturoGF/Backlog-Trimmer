import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { GameItem } from '../types';
import { formatHoursLabel, getRemainingHours } from './scheduler';

export const NOTIFICATIONS_STORAGE_KEY = 'lunatic_notifications_v1';
const REMINDER_NOTIFICATION_ID = 101;
const TEST_NOTIFICATION_ID = 999;
const ANDROID_CHANNEL_ID = 'lunatic-session-reminders';

export interface NotificationSettings {
  enabled: boolean;
  reminderTime: string; // HH:MM
}

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  enabled: false,
  reminderTime: '21:00',
};

export type NotificationPermissionState = 'granted' | 'denied' | 'prompt' | 'unsupported';

let webReminderTimer: number | null = null;
let androidChannelReady = false;

export function loadNotificationSettings(): NotificationSettings {
  try {
    const raw = localStorage.getItem(NOTIFICATIONS_STORAGE_KEY);
    if (!raw) return DEFAULT_NOTIFICATION_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<NotificationSettings>;
    const validTime =
      typeof parsed.reminderTime === 'string' && /^\d{2}:\d{2}$/.test(parsed.reminderTime)
        ? parsed.reminderTime
        : DEFAULT_NOTIFICATION_SETTINGS.reminderTime;
    return {
      enabled: Boolean(parsed.enabled),
      reminderTime: validTime,
    };
  } catch {
    return DEFAULT_NOTIFICATION_SETTINGS;
  }
}

export function isNativePlatform(): boolean {
  return Capacitor.isNativePlatform();
}

export async function getNotificationPermissionState(): Promise<NotificationPermissionState> {
  if (Capacitor.isNativePlatform()) {
    try {
      const status = await LocalNotifications.checkPermissions();
      if (status.display === 'granted') return 'granted';
      if (status.display === 'denied') return 'denied';
      return 'prompt';
    } catch {
      return 'unsupported';
    }
  }

  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  return 'prompt';
}

export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
  if (Capacitor.isNativePlatform()) {
    try {
      const status = await LocalNotifications.requestPermissions();
      if (status.display === 'granted') return 'granted';
      if (status.display === 'denied') return 'denied';
      return 'prompt';
    } catch {
      return 'unsupported';
    }
  }

  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const res = await Notification.requestPermission();
    if (res === 'granted') return 'granted';
    if (res === 'denied') return 'denied';
    return 'prompt';
  } catch {
    return 'unsupported';
  }
}

async function ensureAndroidChannel(): Promise<void> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android' || androidChannelReady) {
    return;
  }
  try {
    await LocalNotifications.createChannel({
      id: ANDROID_CHANNEL_ID,
      name: 'Promemoria sessioni',
      description: 'Promemoria per continuare le tue sessioni di gioco in Backlog Trimmer',
      importance: 4,
      visibility: 1,
      vibration: true,
    });
    androidChannelReady = true;
  } catch {
    // ignore channel creation errors on older Android versions
  }
}

function parseReminderTime(reminderTime: string): { hour: number; minute: number } {
  const [hStr, mStr] = reminderTime.split(':');
  const hour = Math.min(23, Math.max(0, Number.parseInt(hStr ?? '21', 10) || 21));
  const minute = Math.min(59, Math.max(0, Number.parseInt(mStr ?? '0', 10) || 0));
  return { hour, minute };
}

export function buildReminderContent(
  activeGames: GameItem[]
): { title: string; body: string } {
  const primary = activeGames[0];
  if (primary) {
    const remaining = getRemainingHours(primary);
    return {
      title: `Sessione pronta: ${primary.title}`,
      body:
        remaining > 0
          ? `Mancano ${formatHoursLabel(remaining)} per finirlo. È il momento di una sessione!`
          : `Riprendi ${primary.title} dal tuo backlog.`,
    };
  }

  return {
    title: 'Backlog Trimmer · Tempo di giocare?',
    body: 'Apri la tua libreria o prova il consiglio combo per iniziare una nuova sessione.',
  };
}

function clearWebTimer(): void {
  if (webReminderTimer !== null) {
    window.clearTimeout(webReminderTimer);
    webReminderTimer = null;
  }
}

export async function syncScheduledReminder(
  settings: NotificationSettings,
  activeGames: GameItem[]
): Promise<void> {
  clearWebTimer();

  if (Capacitor.isNativePlatform()) {
    try {
      await LocalNotifications.cancel({
        notifications: [{ id: REMINDER_NOTIFICATION_ID }],
      });
    } catch {
      // ignore if nothing pending
    }

    if (!settings.enabled) return;

    const permission = await getNotificationPermissionState();
    if (permission !== 'granted') return;

    await ensureAndroidChannel();
    const { hour, minute } = parseReminderTime(settings.reminderTime);
    const { title, body } = buildReminderContent(activeGames);

    try {
      await LocalNotifications.schedule({
        notifications: [
          {
            id: REMINDER_NOTIFICATION_ID,
            title,
            body,
            channelId: ANDROID_CHANNEL_ID,
            schedule: {
              on: { hour, minute },
              repeats: true,
              allowWhileIdle: true,
            },
            autoCancel: true,
          },
        ],
      });
    } catch {
      // ignore schedule errors if device restricts alarms
    }
    return;
  }

  if (!settings.enabled || typeof window === 'undefined' || !('Notification' in window)) {
    return;
  }
  if (Notification.permission !== 'granted') return;

  const { hour, minute } = parseReminderTime(settings.reminderTime);
  const now = new Date();
  const nextTrigger = new Date();
  nextTrigger.setHours(hour, minute, 0, 0);
  if (nextTrigger.getTime() <= now.getTime()) {
    nextTrigger.setDate(nextTrigger.getDate() + 1);
  }
  const delayMs = nextTrigger.getTime() - now.getTime();
  if (delayMs > 0 && delayMs < 2_147_000_000) {
    webReminderTimer = window.setTimeout(() => {
      const { title, body } = buildReminderContent(activeGames);
      try {
        new Notification(title, {
          body,
          tag: 'lunatic-backlog-daily',
        });
      } catch {
        // ignore if browser blocks background Notification constructor
      }
      void syncScheduledReminder(settings, activeGames);
    }, delayMs);
  }
}

export async function sendTestNotification(
  activeGames: GameItem[]
): Promise<{ ok: boolean; error?: string }> {
  let perm = await getNotificationPermissionState();
  if (perm === 'prompt') {
    perm = await requestNotificationPermission();
  }

  if (perm === 'unsupported') {
    return {
      ok: false,
      error: 'Le notifiche non sono supportate in questo browser o ambiente.',
    };
  }
  if (perm !== 'granted') {
    return {
      ok: false,
      error: 'Permesso notifiche negato. Abilitalo dalle impostazioni del dispositivo o browser.',
    };
  }

  const { title, body } = buildReminderContent(activeGames);

  if (Capacitor.isNativePlatform()) {
    await ensureAndroidChannel();
    await LocalNotifications.schedule({
      notifications: [
        {
          id: TEST_NOTIFICATION_ID,
          title,
          body,
          channelId: ANDROID_CHANNEL_ID,
          schedule: { at: new Date(Date.now() + 1200) },
          autoCancel: true,
        },
      ],
    });
    return { ok: true };
  }

  try {
    new Notification(title, {
      body,
      tag: 'lunatic-backlog-test',
    });
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'Il browser ha bloccato la notifica di anteprima (su Android nativo funzionerà dal sistema).',
    };
  }
}
