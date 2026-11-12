import {AppThemeId} from './app-themes';

export type ThemeMode = 'light' | 'dark';

export type ThemePreset = 'Aura' | 'Lara' | 'Nora' | 'Material';

export type ThemeAccent = 'noir' | 'emerald' | 'green' | 'lime' | 'orange' |
  'amber' | 'yellow' | 'teal' | 'cyan' | 'sky' | 'blue' | 'indigo' |
  'violet' | 'purple' | 'fuchsia' | 'pink' | 'rose';

export type ThemeSurface = 'slate' | 'gray' | 'zinc' | 'neutral' | 'stone' |
  'soho' | 'viva' | 'ocean';

export interface ThemeConfig {
  /** One of the ready-made themes, or 'custom' to use the mode, preset, accent and surface below. */
  theme: AppThemeId | 'custom';
  mode: ThemeMode;
  preset: ThemePreset;
  accent: ThemeAccent;
  surface: ThemeSurface;
  rtl: boolean;
  ripple: boolean;
}
