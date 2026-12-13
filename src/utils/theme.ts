import { SystemThemeSnapshot, detectWebSystemDark } from './systemTheme';

export type ThemeStyle = 'rgb' | 'minimal' | 'monet' | 'dynamic';
export type ColorMode = 'dark' | 'light' | 'system';

export interface ThemeSettings {
  style: ThemeStyle;
  mode: ColorMode;
  accentColor: string;
}

export const DEFAULT_THEME_SETTINGS: ThemeSettings = {
  style: 'rgb',
  mode: 'dark',
  accentColor: '#8b5cf6',
};

export const THEME_STORAGE_KEY = 'backlogpace_theme_v1';

export const ACCENT_PRESETS: Array<{ label: string; hex: string }> = [
  { label: 'Mono', hex: '#ffffff' },
  { label: 'Viola', hex: '#8b5cf6' },
  { label: 'Ciano', hex: '#06b6d4' },
  { label: 'Verde', hex: '#10b981' },
  { label: 'Blu', hex: '#3b82f6' },
  { label: 'Rosa', hex: '#ec4899' },
  { label: 'Ambra', hex: '#f59e0b' },
  { label: 'Rosso', hex: '#ef4444' },
];

function parseHexRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '').trim();
  const normalized =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(normalized, 16);
  if (Number.isNaN(num)) return { r: 139, g: 92, b: 246 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const { r: r255, g: g255, b: b255 } = parseHexRgb(hex);
  const r = r255 / 255;
  const g = g255 / 255;
  const b = b255 / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }

  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

function getContrastText(hex: string): string {
  const { r, g, b } = parseHexRgb(hex);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#09090b' : '#ffffff';
}

function hexWithAlpha(hex: string, alpha: number): string {
  const { r, g, b } = parseHexRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function resolveEffectiveMode(
  mode: ColorMode,
  systemSnap?: SystemThemeSnapshot | null
): 'dark' | 'light' {
  if (mode === 'dark' || mode === 'light') return mode;
  if (systemSnap) return systemSnap.isDark ? 'dark' : 'light';
  return detectWebSystemDark() ? 'dark' : 'light';
}

export function resolveDynamicSeedColor(
  settings: ThemeSettings,
  systemSnap?: SystemThemeSnapshot | null
): string {
  const nativeSeed = systemSnap?.palette?.accentSeed || systemSnap?.palette?.accent1_500;
  if (nativeSeed && /^#[0-9a-fA-F]{6}$/.test(nativeSeed)) {
    return nativeSeed;
  }
  if (systemSnap?.webAccentHex && /^#[0-9a-fA-F]{6}$/.test(systemSnap.webAccentHex)) {
    return systemSnap.webAccentHex;
  }
  return settings.accentColor;
}

export function loadThemeSettings(): ThemeSettings {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (!raw) return DEFAULT_THEME_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ThemeSettings>;
    const style: ThemeStyle =
      parsed.style === 'rgb' ||
      parsed.style === 'minimal' ||
      parsed.style === 'monet' ||
      parsed.style === 'dynamic'
        ? parsed.style
        : DEFAULT_THEME_SETTINGS.style;
    const mode: ColorMode =
      parsed.mode === 'light' || parsed.mode === 'dark' || parsed.mode === 'system'
        ? parsed.mode
        : DEFAULT_THEME_SETTINGS.mode;
    const accentColor =
      typeof parsed.accentColor === 'string' && /^#[0-9a-fA-F]{3,6}$/.test(parsed.accentColor)
        ? parsed.accentColor
        : DEFAULT_THEME_SETTINGS.accentColor;
    return { style, mode, accentColor };
  } catch {
    return DEFAULT_THEME_SETTINGS;
  }
}

function buildHslMonetVars(seedHex: string, isDark: boolean): Record<string, string> {
  const parsed = hexToHsl(seedHex);
  const hue = parsed.s < 10 ? 262 : parsed.h;

  if (isDark) {
    const primary = `hsl(${hue}, 74%, 78%)`;
    const onPrimary = `hsl(${hue}, 48%, 14%)`;
    return {
      '--app-bg-color': `hsl(${hue}, 24%, 7%)`,
      '--app-bg-image': `radial-gradient(ellipse 90% 45% at 50% 0%, hsla(${hue}, 55%, 36%, 0.22) 0%, transparent 70%)`,
      '--app-text': `hsl(${hue}, 28%, 95%)`,
      '--app-text-secondary': `hsl(${hue}, 18%, 82%)`,
      '--app-text-muted': `hsl(${hue}, 14%, 64%)`,
      '--app-surface': `hsl(${hue}, 22%, 12%)`,
      '--app-surface-strong-bg': `hsl(${hue}, 26%, 16%)`,
      '--app-well': `hsl(${hue}, 20%, 9%)`,
      '--app-border': `hsla(${hue}, 32%, 78%, 0.14)`,
      '--app-border-top': `hsla(${hue}, 40%, 84%, 0.18)`,
      '--app-divider': `hsla(${hue}, 28%, 76%, 0.12)`,
      '--app-header-bg': `hsla(${hue}, 24%, 9%, 0.88)`,
      '--app-nav-bg': `hsla(${hue}, 24%, 9%, 0.94)`,
      '--app-btn-soft-bg': `hsl(${hue}, 22%, 18%)`,
      '--app-btn-soft-hover': `hsl(${hue}, 26%, 24%)`,
      '--app-btn-primary-bg': primary,
      '--app-btn-primary-text': onPrimary,
      '--app-chip-active-bg': primary,
      '--app-chip-active-text': onPrimary,
      '--app-accent': primary,
      '--app-accent-soft': `hsla(${hue}, 70%, 72%, 0.16)`,
      '--app-accent-border': `hsla(${hue}, 70%, 78%, 0.50)`,
      '--app-input-bg': `hsl(${hue}, 22%, 8%)`,
      '--app-track-bg': `hsla(${hue}, 24%, 72%, 0.16)`,
      '--app-hover-row': `hsla(${hue}, 35%, 78%, 0.06)`,
      '--app-fab-core': primary,
      '--app-fab-text': onPrimary,
      '--app-backdrop': `hsla(${hue}, 30%, 4%, 0.74)`,
    };
  }

  const primary = `hsl(${hue}, 52%, 38%)`;
  const onPrimary = '#ffffff';
  return {
    '--app-bg-color': `hsl(${hue}, 34%, 95%)`,
    '--app-bg-image': `radial-gradient(ellipse 90% 45% at 50% 0%, hsla(${hue}, 75%, 82%, 0.38) 0%, transparent 70%)`,
    '--app-text': `hsl(${hue}, 30%, 11%)`,
    '--app-text-secondary': `hsl(${hue}, 20%, 26%)`,
    '--app-text-muted': `hsl(${hue}, 14%, 42%)`,
    '--app-surface': `hsl(${hue}, 36%, 98%)`,
    '--app-surface-strong-bg': `hsl(${hue}, 48%, 92%)`,
    '--app-well': `hsl(${hue}, 30%, 91%)`,
    '--app-border': `hsla(${hue}, 28%, 35%, 0.14)`,
    '--app-border-top': `hsla(${hue}, 32%, 100%, 0.90)`,
    '--app-divider': `hsla(${hue}, 26%, 32%, 0.12)`,
    '--app-header-bg': `hsla(${hue}, 36%, 96%, 0.88)`,
    '--app-nav-bg': `hsla(${hue}, 36%, 98%, 0.94)`,
    '--app-btn-soft-bg': `hsl(${hue}, 32%, 93%)`,
    '--app-btn-soft-hover': `hsl(${hue}, 36%, 88%)`,
    '--app-btn-primary-bg': primary,
    '--app-btn-primary-text': onPrimary,
    '--app-chip-active-bg': primary,
    '--app-chip-active-text': onPrimary,
    '--app-accent': primary,
    '--app-accent-soft': `hsla(${hue}, 52%, 45%, 0.12)`,
    '--app-accent-border': `hsla(${hue}, 52%, 42%, 0.45)`,
    '--app-input-bg': `hsl(${hue}, 36%, 99%)`,
    '--app-track-bg': `hsla(${hue}, 28%, 30%, 0.12)`,
    '--app-hover-row': `hsla(${hue}, 36%, 40%, 0.05)`,
    '--app-fab-core': primary,
    '--app-fab-text': onPrimary,
    '--app-backdrop': `hsla(${hue}, 24%, 12%, 0.42)`,
  };
}

function buildNativeAndroidMonetVars(
  systemSnap: SystemThemeSnapshot,
  isDark: boolean,
  fallbackSeed: string
): Record<string, string> {
  const p = systemSnap.palette;
  if (!p) return buildHslMonetVars(fallbackSeed, isDark);

  const seed = p.accentSeed || p.accent1_500 || fallbackSeed;
  const fallbackVars = buildHslMonetVars(seed, isDark);

  if (isDark) {
    const primary = p.accent1_200 || fallbackVars['--app-accent'];
    const onPrimary = p.accent1_800 || getContrastText(primary);
    const bg = p.neutral1_900 || fallbackVars['--app-bg-color'];
    const surface = p.neutral1_800 || p.neutral2_800 || fallbackVars['--app-surface'];
    const surfaceStrong = p.accent1_900 || p.neutral2_800 || fallbackVars['--app-surface-strong-bg'];
    const well = p.neutral1_900 || fallbackVars['--app-well'];
    const textPrimary = p.neutral1_50 || fallbackVars['--app-text'];
    const textSecondary = p.neutral1_200 || fallbackVars['--app-text-secondary'];
    const textMuted = p.neutral2_200 || fallbackVars['--app-text-muted'];

    return {
      ...fallbackVars,
      '--app-bg-color': bg,
      '--app-bg-image': `radial-gradient(ellipse 90% 45% at 50% 0%, ${hexWithAlpha(seed, 0.25)} 0%, transparent 70%)`,
      '--app-text': textPrimary,
      '--app-text-secondary': textSecondary,
      '--app-text-muted': textMuted,
      '--app-surface': surface,
      '--app-surface-strong-bg': surfaceStrong,
      '--app-well': well,
      '--app-border': hexWithAlpha(textSecondary, 0.16),
      '--app-border-top': hexWithAlpha(textPrimary, 0.18),
      '--app-divider': hexWithAlpha(textSecondary, 0.14),
      '--app-header-bg': hexWithAlpha(bg, 0.88),
      '--app-nav-bg': hexWithAlpha(bg, 0.94),
      '--app-btn-soft-bg': p.neutral2_700 || p.neutral1_700 || fallbackVars['--app-btn-soft-bg'],
      '--app-btn-soft-hover': p.accent2_700 || p.neutral1_700 || fallbackVars['--app-btn-soft-hover'],
      '--app-btn-primary-bg': primary,
      '--app-btn-primary-text': onPrimary,
      '--app-chip-active-bg': primary,
      '--app-chip-active-text': onPrimary,
      '--app-accent': primary,
      '--app-accent-soft': hexWithAlpha(primary, 0.16),
      '--app-accent-border': hexWithAlpha(primary, 0.52),
      '--app-input-bg': bg,
      '--app-track-bg': hexWithAlpha(textSecondary, 0.18),
      '--app-hover-row': hexWithAlpha(primary, 0.08),
      '--app-fab-core': primary,
      '--app-fab-text': onPrimary,
      '--app-backdrop': hexWithAlpha(p.neutral1_1000 || '#000000', 0.74),
    };
  }

  const primary = p.accent1_600 || fallbackVars['--app-accent'];
  const onPrimary = getContrastText(primary);
  const bg = p.neutral1_50 || fallbackVars['--app-bg-color'];
  const surface = p.neutral1_10 || fallbackVars['--app-surface'];
  const surfaceStrong = p.accent1_100 || fallbackVars['--app-surface-strong-bg'];
  const well = p.neutral1_100 || fallbackVars['--app-well'];
  const textPrimary = p.neutral1_900 || fallbackVars['--app-text'];
  const textSecondary = p.neutral1_700 || fallbackVars['--app-text-secondary'];
  const textMuted = p.neutral2_700 || fallbackVars['--app-text-muted'];

  return {
    ...fallbackVars,
    '--app-bg-color': bg,
    '--app-bg-image': `radial-gradient(ellipse 90% 45% at 50% 0%, ${hexWithAlpha(seed, 0.18)} 0%, transparent 70%)`,
    '--app-text': textPrimary,
    '--app-text-secondary': textSecondary,
    '--app-text-muted': textMuted,
    '--app-surface': surface,
    '--app-surface-strong-bg': surfaceStrong,
    '--app-well': well,
    '--app-border': hexWithAlpha(textSecondary, 0.16),
    '--app-border-top': 'rgba(255, 255, 255, 0.92)',
    '--app-divider': hexWithAlpha(textSecondary, 0.14),
    '--app-header-bg': hexWithAlpha(bg, 0.88),
    '--app-nav-bg': hexWithAlpha(surface, 0.94),
    '--app-btn-soft-bg': p.neutral2_100 || well,
    '--app-btn-soft-hover': p.neutral2_200 || p.neutral1_200 || fallbackVars['--app-btn-soft-hover'],
    '--app-btn-primary-bg': primary,
    '--app-btn-primary-text': onPrimary,
    '--app-chip-active-bg': primary,
    '--app-chip-active-text': onPrimary,
    '--app-accent': primary,
    '--app-accent-soft': hexWithAlpha(primary, 0.12),
    '--app-accent-border': hexWithAlpha(primary, 0.45),
    '--app-input-bg': surface,
    '--app-track-bg': hexWithAlpha(textSecondary, 0.14),
    '--app-hover-row': hexWithAlpha(primary, 0.06),
    '--app-fab-core': primary,
    '--app-fab-text': onPrimary,
    '--app-backdrop': hexWithAlpha(p.neutral1_900 || '#0f172a', 0.42),
  };
}

export function applyThemeToDocument(
  settings: ThemeSettings,
  systemSnap?: SystemThemeSnapshot | null
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const { style, mode, accentColor } = settings;
  const effectiveMode = resolveEffectiveMode(mode, systemSnap);
  const isDark = effectiveMode === 'dark';

  root.setAttribute('data-theme-style', style);
  root.setAttribute('data-color-mode', effectiveMode);
  root.classList.toggle('dark', isDark);

  let vars: Record<string, string> = {};

  if (style === 'rgb') {
    vars['--app-radius-panel'] = '20px 6px 20px 6px';
    vars['--app-radius-strong'] = '22px 6px 22px 6px';
    vars['--app-radius-control'] = '14px 4px 14px 4px';
    vars['--app-radius-small'] = '10px 4px 10px 4px';

    if (isDark) {
      vars['--app-bg-color'] = '#000000';
      vars['--app-bg-image'] = [
        'linear-gradient(180deg, #2d0e54 0%, #1d0838 24%, #0f0420 48%, #05020b 72%, #000000 100%)',
        'repeating-linear-gradient(-45deg, rgba(255, 255, 255, 0.014) 0px, rgba(255, 255, 255, 0.014) 1px, transparent 1px, transparent 12px)',
      ].join(', ');
      vars['--app-text'] = '#ffffff';
      vars['--app-text-secondary'] = '#e4e4e7';
      vars['--app-text-muted'] = '#a1a1aa';
      vars['--app-surface'] =
        'linear-gradient(160deg, rgba(24, 14, 42, 0.64) 0%, rgba(7, 5, 12, 0.82) 100%)';
      vars['--app-surface-strong-bg'] =
        'linear-gradient(155deg, rgba(22, 13, 38, 0.84) 0%, rgba(6, 5, 11, 0.92) 100%)';
      vars['--app-well'] = 'rgba(4, 6, 9, 0.62)';
      vars['--app-border'] = 'rgba(255, 255, 255, 0.12)';
      vars['--app-border-top'] = 'rgba(255, 255, 255, 0.20)';
      vars['--app-divider'] = 'rgba(255, 255, 255, 0.10)';
      vars['--app-header-bg'] = 'rgba(24, 8, 51, 0.72)';
      vars['--app-nav-bg'] = 'rgba(4, 2, 7, 0.90)';
      vars['--app-btn-soft-bg'] =
        'linear-gradient(180deg, rgba(255, 255, 255, 0.08) 0%, rgba(255, 255, 255, 0.03) 100%)';
      vars['--app-btn-soft-hover'] = 'rgba(255, 255, 255, 0.12)';
      vars['--app-btn-primary-bg'] =
        'linear-gradient(180deg, rgba(23, 28, 34, 0.96) 0%, rgba(10, 13, 17, 0.98) 100%)';
      vars['--app-btn-primary-text'] = '#ffffff';
      vars['--app-chip-active-bg'] =
        'linear-gradient(180deg, rgba(24, 31, 38, 0.96) 0%, rgba(11, 14, 19, 0.98) 100%)';
      vars['--app-chip-active-text'] = '#ffffff';
      vars['--app-accent'] = '#22d3ee';
      vars['--app-accent-soft'] = 'rgba(34, 211, 238, 0.12)';
      vars['--app-accent-border'] = 'rgba(0, 245, 212, 0.55)';
      vars['--app-input-bg'] = 'rgba(0, 0, 0, 0.58)';
      vars['--app-track-bg'] = 'rgba(0, 0, 0, 0.55)';
      vars['--app-hover-row'] = 'rgba(255, 255, 255, 0.03)';
      vars['--app-fab-core'] = '#090c10';
      vars['--app-fab-text'] = '#ffffff';
      vars['--app-backdrop'] = 'rgba(0, 0, 0, 0.76)';
    } else {
      vars['--app-bg-color'] = '#f7f8fb';
      vars['--app-bg-image'] = [
        'linear-gradient(180deg, #f5f7fb 0%, #ffffff 100%)',
        'repeating-linear-gradient(-45deg, rgba(15, 23, 42, 0.015) 0px, rgba(15, 23, 42, 0.015) 1px, transparent 1px, transparent 12px)',
      ].join(', ');
      vars['--app-text'] = '#0f172a';
      vars['--app-text-secondary'] = '#334155';
      vars['--app-text-muted'] = '#64748b';
      vars['--app-surface'] =
        'linear-gradient(160deg, rgba(255, 255, 255, 0.88) 0%, rgba(248, 250, 252, 0.94) 100%)';
      vars['--app-surface-strong-bg'] =
        'linear-gradient(155deg, rgba(255, 255, 255, 0.96) 0%, rgba(248, 250, 252, 0.98) 100%)';
      vars['--app-well'] = 'rgba(241, 245, 249, 0.85)';
      vars['--app-border'] = 'rgba(15, 23, 42, 0.10)';
      vars['--app-border-top'] = 'rgba(255, 255, 255, 0.95)';
      vars['--app-divider'] = 'rgba(15, 23, 42, 0.09)';
      vars['--app-header-bg'] = 'rgba(255, 255, 255, 0.84)';
      vars['--app-nav-bg'] = 'rgba(255, 255, 255, 0.94)';
      vars['--app-btn-soft-bg'] =
        'linear-gradient(180deg, rgba(255, 255, 255, 0.96) 0%, rgba(241, 245, 249, 0.92) 100%)';
      vars['--app-btn-soft-hover'] = 'rgba(241, 245, 249, 1)';
      vars['--app-btn-primary-bg'] = 'linear-gradient(180deg, #ffffff 0%, #f1f5f9 100%)';
      vars['--app-btn-primary-text'] = '#0f172a';
      vars['--app-chip-active-bg'] = 'linear-gradient(180deg, #ffffff 0%, #f1f5f9 100%)';
      vars['--app-chip-active-text'] = '#0f172a';
      vars['--app-accent'] = '#4f46e5';
      vars['--app-accent-soft'] = 'rgba(99, 102, 241, 0.10)';
      vars['--app-accent-border'] = 'rgba(99, 102, 241, 0.45)';
      vars['--app-input-bg'] = '#ffffff';
      vars['--app-track-bg'] = 'rgba(15, 23, 42, 0.08)';
      vars['--app-hover-row'] = 'rgba(15, 23, 42, 0.03)';
      vars['--app-fab-core'] = '#ffffff';
      vars['--app-fab-text'] = '#0f172a';
      vars['--app-backdrop'] = 'rgba(15, 23, 42, 0.36)';
    }
  } else if (style === 'minimal') {
    vars['--app-radius-panel'] = '12px';
    vars['--app-radius-strong'] = '12px';
    vars['--app-radius-control'] = '8px';
    vars['--app-radius-small'] = '6px';

    const { s } = hexToHsl(accentColor);
    const isMonochrome = s < 10;

    if (isDark) {
      const effectiveAccent = isMonochrome ? '#ffffff' : accentColor;
      const accentText = getContrastText(effectiveAccent);
      vars['--app-bg-color'] = '#000000';
      vars['--app-bg-image'] = 'none';
      vars['--app-text'] = '#ffffff';
      vars['--app-text-secondary'] = '#f4f4f5';
      vars['--app-text-muted'] = '#a1a1aa';
      vars['--app-surface'] = '#000000';
      vars['--app-surface-strong-bg'] = '#050505';
      vars['--app-well'] = '#0a0a0a';
      vars['--app-border'] = 'rgba(255, 255, 255, 0.18)';
      vars['--app-border-top'] = 'rgba(255, 255, 255, 0.24)';
      vars['--app-divider'] = 'rgba(255, 255, 255, 0.14)';
      vars['--app-header-bg'] = 'rgba(0, 0, 0, 0.96)';
      vars['--app-nav-bg'] = 'rgba(0, 0, 0, 0.98)';
      vars['--app-btn-soft-bg'] = '#0a0a0a';
      vars['--app-btn-soft-hover'] = '#18181b';
      vars['--app-btn-primary-bg'] = effectiveAccent;
      vars['--app-btn-primary-text'] = accentText;
      vars['--app-chip-active-bg'] = effectiveAccent;
      vars['--app-chip-active-text'] = accentText;
      vars['--app-accent'] = effectiveAccent;
      vars['--app-accent-soft'] = hexWithAlpha(effectiveAccent, 0.14);
      vars['--app-accent-border'] = effectiveAccent;
      vars['--app-input-bg'] = '#000000';
      vars['--app-track-bg'] = 'rgba(255, 255, 255, 0.14)';
      vars['--app-hover-row'] = 'rgba(255, 255, 255, 0.04)';
      vars['--app-fab-core'] = effectiveAccent;
      vars['--app-fab-text'] = accentText;
      vars['--app-backdrop'] = 'rgba(0, 0, 0, 0.84)';
    } else {
      const effectiveAccent = isMonochrome ? '#09090b' : accentColor;
      const accentText = getContrastText(effectiveAccent);
      vars['--app-bg-color'] = '#ffffff';
      vars['--app-bg-image'] = 'none';
      vars['--app-text'] = '#09090b';
      vars['--app-text-secondary'] = '#27272a';
      vars['--app-text-muted'] = '#52525b';
      vars['--app-surface'] = '#ffffff';
      vars['--app-surface-strong-bg'] = '#ffffff';
      vars['--app-well'] = '#f4f4f5';
      vars['--app-border'] = 'rgba(0, 0, 0, 0.14)';
      vars['--app-border-top'] = 'rgba(0, 0, 0, 0.16)';
      vars['--app-divider'] = 'rgba(0, 0, 0, 0.10)';
      vars['--app-header-bg'] = 'rgba(255, 255, 255, 0.96)';
      vars['--app-nav-bg'] = 'rgba(255, 255, 255, 0.98)';
      vars['--app-btn-soft-bg'] = '#ffffff';
      vars['--app-btn-soft-hover'] = '#f4f4f5';
      vars['--app-btn-primary-bg'] = effectiveAccent;
      vars['--app-btn-primary-text'] = accentText;
      vars['--app-chip-active-bg'] = effectiveAccent;
      vars['--app-chip-active-text'] = accentText;
      vars['--app-accent'] = effectiveAccent;
      vars['--app-accent-soft'] = hexWithAlpha(effectiveAccent, 0.10);
      vars['--app-accent-border'] = effectiveAccent;
      vars['--app-input-bg'] = '#ffffff';
      vars['--app-track-bg'] = 'rgba(0, 0, 0, 0.10)';
      vars['--app-hover-row'] = 'rgba(0, 0, 0, 0.03)';
      vars['--app-fab-core'] = effectiveAccent;
      vars['--app-fab-text'] = accentText;
      vars['--app-backdrop'] = 'rgba(0, 0, 0, 0.42)';
    }
  } else if (style === 'dynamic') {
    // DINAMICO: Native Android 12+ Material You / Monet system palette, with web OS AccentColor + tonal fallback
    const seed = resolveDynamicSeedColor(settings, systemSnap);
    vars =
      systemSnap?.monetSupported && systemSnap.palette
        ? buildNativeAndroidMonetVars(systemSnap, isDark, seed)
        : buildHslMonetVars(seed, isDark);

    vars['--app-radius-panel'] = '24px';
    vars['--app-radius-strong'] = '28px';
    vars['--app-radius-control'] = '16px';
    vars['--app-radius-small'] = '12px';
  } else {
    // MONET: User-selected seed color tonal harmony
    vars = buildHslMonetVars(accentColor, isDark);
    vars['--app-radius-panel'] = '24px';
    vars['--app-radius-strong'] = '28px';
    vars['--app-radius-control'] = '16px';
    vars['--app-radius-small'] = '12px';
  }

  for (const [key, val] of Object.entries(vars)) {
    root.style.setProperty(key, val);
  }
}
