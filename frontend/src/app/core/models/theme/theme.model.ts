import type {AppThemeId} from './app-themes';
import type {UiStyleId} from './ui-styles';

export type ThemeMode = 'light' | 'dark';

/** PrimeNG's built-in component families. */
export type ThemePreset = 'Aura' | 'Lara' | 'Nora' | 'Material';

/** The user's own theme: every colour picked by hand, plus a shape style and an optional background. */
export interface CustomTheme {
  mode: ThemeMode;
  preset: ThemePreset;
  style: UiStyleId;
  /** Buttons, links, focus rings, selections. */
  accent: string;
  /** Behind everything: the page around the cards. */
  page: string;
  /** Cards, widgets, dialogs and the side menu. */
  card: string;
  text: string;
  /** Hue of the borders and muted text. */
  tint: string;
  /** `pattern:<id>` or `image:<id>` from backgrounds.ts, or null for none. */
  background: string | null;
  patternColor: string;
  /** 0–100. */
  patternOpacity: number;
  /** Percent of the background's own tile size. */
  patternScale: number;
}

export interface ThemeConfig {
  /** One of the ready-made themes, or 'custom' for the user's own. */
  theme: AppThemeId | 'custom';
  custom: CustomTheme;
  rtl: boolean;
  ripple: boolean;
}
