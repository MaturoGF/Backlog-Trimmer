import { Capacitor, registerPlugin } from '@capacitor/core';
import type { PluginListenerHandle } from '@capacitor/core';

export interface AndroidMonetPalette {
  accentSeed?: string;
  accent1_100?: string;
  accent1_200?: string;
  accent1_300?: string;
  accent1_500?: string;
  accent1_600?: string;
  accent1_700?: string;
  accent1_800?: string;
  accent1_900?: string;
  accent2_100?: string;
  accent2_200?: string;
  accent2_700?: string;
  accent2_800?: string;
  neutral1_10?: string;
  neutral1_50?: string;
  neutral1_100?: string;
  neutral1_200?: string;
  neutral1_700?: string;
  neutral1_800?: string;
  neutral1_900?: string;
  neutral1_1000?: string;
  neutral2_100?: string;
  neutral2_200?: string;
  neutral2_700?: string;
  neutral2_800?: string;
  neutral2_900?: string;
}

export interface SystemThemeSnapshot {
  isDark: boolean;
  monetSupported: boolean;
  sdkInt: number;
  palette?: AndroidMonetPalette;
  webAccentHex?: string | null;
}

interface SystemThemePlugin {
  getSystemTheme(): Promise<SystemThemeSnapshot>;
  addListener(
    eventName: 'systemThemeChanged',
    listenerFunc: (snapshot: SystemThemeSnapshot) => void
  ): Promise<PluginListenerHandle>;
}

const SystemTheme = registerPlugin<SystemThemePlugin>('SystemTheme');

function rgbStringToHex(rgb: string): string | null {
  const match = rgb.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (!match) return null;
  const r = Math.max(0, Math.min(255, Number(match[1])));
  const g = Math.max(0, Math.min(255, Number(match[2])));
  const b = Math.max(0, Math.min(255, Number(match[3])));
  // Ignore pure grayscale/black/white defaults so we don't accidentally treat default text color as an accent
  const spread = Math.max(r, g, b) - Math.min(r, g, b);
  if (spread < 18) return null;
  const toHex = (n: number) => n.toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function detectWebSystemDark(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return true;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function probeBrowserAccentColor(): string | null {
  if (typeof document === 'undefined' || typeof window === 'undefined') return null;
  try {
    if (!window.CSS?.supports?.('color', 'AccentColor')) return null;
    const probe = document.createElement('span');
    probe.style.color = 'AccentColor';
    probe.style.position = 'fixed';
    probe.style.visibility = 'hidden';
    probe.style.pointerEvents = 'none';
    document.body?.appendChild(probe);
    const computed = window.getComputedStyle(probe).color;
    probe.remove();
    return rgbStringToHex(computed);
  } catch {
    return null;
  }
}

export async function fetchSystemThemeSnapshot(): Promise<SystemThemeSnapshot> {
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    try {
      const nativeSnap = await SystemTheme.getSystemTheme();
      return {
        ...nativeSnap,
        webAccentHex: nativeSnap.palette?.accentSeed ?? null,
      };
    } catch {
      // Fallback below
    }
  }

  return {
    isDark: detectWebSystemDark(),
    monetSupported: false,
    sdkInt: 0,
    webAccentHex: probeBrowserAccentColor(),
  };
}

export function subscribeSystemThemeChanges(
  onUpdate: (snapshot: SystemThemeSnapshot) => void
): () => void {
  let disposed = false;
  let nativeHandle: PluginListenerHandle | null = null;

  const notifyWebUpdate = () => {
    if (disposed) return;
    void fetchSystemThemeSnapshot().then((snap) => {
      if (!disposed) onUpdate(snap);
    });
  };

  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    void SystemTheme.addListener('systemThemeChanged', (snap) => {
      if (!disposed) {
        onUpdate({
          ...snap,
          webAccentHex: snap.palette?.accentSeed ?? null,
        });
      }
    })
      .then((handle) => {
        if (disposed) {
          void handle.remove();
        } else {
          nativeHandle = handle;
        }
      })
      .catch(() => {
        // Ignore listener registration errors in web fallback
      });
  }

  const mql =
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)')
      : null;
  const handleMediaChange = () => notifyWebUpdate();
  mql?.addEventListener?.('change', handleMediaChange);

  const handleVisibility = () => {
    if (document.visibilityState === 'visible') {
      notifyWebUpdate();
    }
  };
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibility);
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('focus', notifyWebUpdate);
  }

  return () => {
    disposed = true;
    if (nativeHandle) {
      void nativeHandle.remove();
    }
    mql?.removeEventListener?.('change', handleMediaChange);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibility);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('focus', notifyWebUpdate);
    }
  };
}
