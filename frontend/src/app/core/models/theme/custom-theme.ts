import {AppTheme, themeFromColors} from './app-themes';
import {CustomTheme, ThemeMode, ThemePreset} from './theme.model';
import {normalizeHex, suggestedSurfaces} from './color-utils';
import {findUiStyle} from './ui-styles';
import {findBackground} from './backgrounds';

export const DEFAULT_CUSTOM_THEME: CustomTheme = {
  mode: 'light',
  preset: 'Aura',
  style: 'smooth',
  accent: '#10b981',
  page: '#f1f5f9',
  card: '#ffffff',
  text: '#1e293b',
  tint: '#64748b',
  background: null,
  patternColor: '#10b981',
  patternOpacity: 12,
  patternScale: 100
};

const PRESETS: ThemePreset[] = ['Aura', 'Lara', 'Nora', 'Material'];

// The 500 step of the named colours the custom theme used to offer, so an old custom theme keeps its look.
const LEGACY_ACCENTS: Record<string, string> = {
  noir: '#27272a', emerald: '#10b981', green: '#22c55e', lime: '#84cc16', orange: '#f97316', amber: '#f59e0b',
  yellow: '#eab308', teal: '#14b8a6', cyan: '#06b6d4', sky: '#0ea5e9', blue: '#3b82f6', indigo: '#6366f1',
  violet: '#8b5cf6', purple: '#a855f7', fuchsia: '#d946ef', pink: '#ec4899', rose: '#f43f5e'
};
const LEGACY_SURFACES: Record<string, string> = {
  slate: '#64748b', gray: '#6b7280', zinc: '#71717a', neutral: '#737373', stone: '#78716c',
  soho: '#6f6f87', viva: '#7c7069', ocean: '#5b7a99'
};

const clamp = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : fallback;

/** A complete, valid custom theme from whatever was saved; unknown or broken values fall back to defaults. */
export function normalizeCustomTheme(raw: Partial<CustomTheme> | null | undefined): CustomTheme {
  const d = DEFAULT_CUSTOM_THEME;
  const value = raw ?? {};
  return {
    mode: value.mode === 'dark' ? 'dark' : 'light',
    preset: PRESETS.includes(value.preset as ThemePreset) ? value.preset as ThemePreset : d.preset,
    style: findUiStyle(value.style).id,
    accent: normalizeHex(value.accent, d.accent),
    page: normalizeHex(value.page, d.page),
    card: normalizeHex(value.card, d.card),
    text: normalizeHex(value.text, d.text),
    tint: normalizeHex(value.tint, d.tint),
    background: findBackground(value.background) ? value.background! : null,
    patternColor: normalizeHex(value.patternColor, normalizeHex(value.accent, d.patternColor)),
    patternOpacity: clamp(value.patternOpacity, 0, 100, d.patternOpacity),
    patternScale: clamp(value.patternScale, 25, 300, d.patternScale)
  };
}

/** The custom theme of a config saved before custom themes had their own colours (named accent and surface). */
export function customThemeFromLegacy(saved: { mode?: string; preset?: string; accent?: string; surface?: string }): CustomTheme {
  const mode: ThemeMode = saved.mode === 'dark' ? 'dark' : 'light';
  const tint = LEGACY_SURFACES[saved.surface ?? ''] ?? DEFAULT_CUSTOM_THEME.tint;
  const accent = LEGACY_ACCENTS[saved.accent ?? ''] ?? DEFAULT_CUSTOM_THEME.accent;
  return normalizeCustomTheme({
    mode, preset: saved.preset as ThemePreset, accent, tint, patternColor: accent, ...suggestedSurfaces(tint, mode)
  });
}

/** A ready-made theme as a starting point for the custom one: same colours, shape and background. */
export function customThemeFrom(theme: AppTheme): CustomTheme {
  const s = theme.surface;
  const darkMode = theme.mode === 'dark';
  const accent = theme.primary[theme.accentFill?.color ?? (darkMode ? '400' : '500')];
  return normalizeCustomTheme({
    mode: theme.mode,
    preset: theme.preset ?? 'Aura',
    style: theme.style ?? 'smooth',
    accent,
    page: darkMode ? s['950'] : s['100'],
    card: darkMode ? s['900'] : s['0'],
    text: theme.text ?? (darkMode ? s['50'] : s['800']),
    tint: s['500'],
    background: theme.background?.key ?? null,
    patternColor: theme.background?.color ?? accent,
    patternOpacity: theme.background?.opacity ?? DEFAULT_CUSTOM_THEME.patternOpacity,
    patternScale: theme.background?.scale ?? DEFAULT_CUSTOM_THEME.patternScale
  });
}

/** The custom theme as a theme like the ready-made ones, so the rest of the app treats them the same. */
export function buildCustomTheme(custom: CustomTheme): AppTheme {
  return {
    id: 'custom',
    name: 'Custom',
    category: 'special',
    preset: custom.preset,
    style: custom.style,
    ...themeFromColors(custom.mode, custom),
    background: custom.background
      ? {key: custom.background, color: custom.patternColor, opacity: custom.patternOpacity, scale: custom.patternScale}
      : undefined
  };
}
