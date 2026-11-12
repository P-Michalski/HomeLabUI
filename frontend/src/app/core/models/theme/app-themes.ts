import {ThemeMode} from './theme.model';

export type PaletteStep = '0' | '50' | '100' | '200' | '300' | '400' | '500' | '600' | '700' | '800' | '900' | '950';
export type Palette = Record<PaletteStep, string>;

export type AppThemeId = 'default' | 'glacier' | 'sand' | 'lavender'
  | 'blossom'
  | 'graphite' | 'midnight' | 'forest' | 'mocha' | 'moss'
  | 'terminal' | 'neon' | 'newsprint' | 'blueprint' | 'bauhaus';

export type AppThemeGroup = 'light' | 'dark' | 'special';

export interface AppTheme {
  id: AppThemeId;
  name: string;
  /** Shown on the Appearance page, which is in Polish. */
  description: string;
  group: AppThemeGroup;
  mode: ThemeMode;
  /**
   * The accent: buttons, links, focus rings and every `blue-*` utility in the templates. Accents stay
   * clear of red, orange and amber, so an accent never reads as a warning or an error.
   */
  primary: Palette;
  /** Backgrounds, cards, borders and text: every `gray-*`, `slate-*` and `bg-white` utility. */
  surface: Palette;
  /**
   * Overrides the accent steps used for filled buttons and similar surfaces. Dark themes normally use
   * the light 400 step with dark text; a deep accent sets a darker step with white text instead, while
   * links and other accent text keep the lighter steps so they stay readable.
   */
  accentFill?: { color: PaletteStep; hover: PaletteStep; active: PaletteStep; contrast: string };
  /** Sharp corners everywhere, for the themes that want a printed or terminal look. */
  square?: boolean;
  /**
   * Keeps Tailwind's own grays and blues. Only the default theme sets this, so it looks exactly like
   * the app did before themes existed.
   */
  keepTailwindColors?: boolean;
}

const palette = (values: string[]): Palette => {
  const steps: PaletteStep[] = ['0', '50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950'];
  return Object.fromEntries(steps.map((step, i) => [step, values[i]])) as Palette;
};

// Tailwind palettes used as accents and surfaces. The first value is surface 0, the lightest colour.
const SLATE = palette(['#ffffff', '#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1', '#94a3b8', '#64748b', '#475569', '#334155', '#1e293b', '#0f172a', '#020617']);
const ZINC = palette(['#ffffff', '#fafafa', '#f4f4f5', '#e4e4e7', '#d4d4d8', '#a1a1aa', '#71717a', '#52525b', '#3f3f46', '#27272a', '#18181b', '#09090b']);
const STONE = palette(['#ffffff', '#fafaf9', '#f5f5f4', '#e7e5e4', '#d6d3d1', '#a8a29e', '#78716c', '#57534e', '#44403c', '#292524', '#1c1917', '#0c0a09']);
const EMERALD = palette(['#ffffff', '#ecfdf5', '#d1fae5', '#a7f3d0', '#6ee7b7', '#34d399', '#10b981', '#059669', '#047857', '#065f46', '#064e3b', '#022c22']);
const BLUE = palette(['#ffffff', '#eff6ff', '#dbeafe', '#bfdbfe', '#93c5fd', '#60a5fa', '#3b82f6', '#2563eb', '#1d4ed8', '#1e40af', '#1e3a8a', '#172554']);
const VIOLET = palette(['#ffffff', '#f5f3ff', '#ede9fe', '#ddd6fe', '#c4b5fd', '#a78bfa', '#8b5cf6', '#7c3aed', '#6d28d9', '#5b21b6', '#4c1d95', '#2e1065']);
const INDIGO = palette(['#ffffff', '#eef2ff', '#e0e7ff', '#c7d2fe', '#a5b4fc', '#818cf8', '#6366f1', '#4f46e5', '#4338ca', '#3730a3', '#312e81', '#1e1b4b']);
const CYAN = palette(['#ffffff', '#ecfeff', '#cffafe', '#a5f3fc', '#67e8f9', '#22d3ee', '#06b6d4', '#0891b2', '#0e7490', '#155e75', '#164e63', '#083344']);
const LIME = palette(['#ffffff', '#f7fee7', '#ecfccb', '#d9f99d', '#bef264', '#a3e635', '#84cc16', '#65a30d', '#4d7c0f', '#3f6212', '#365314', '#1a2e05']);
const FUCHSIA = palette(['#ffffff', '#fdf4ff', '#fae8ff', '#f5d0fe', '#f0abfc', '#e879f9', '#d946ef', '#c026d3', '#a21caf', '#86198f', '#701a75', '#4a044e']);

export const APP_THEMES: AppTheme[] = [
  {
    id: 'default', name: 'Default', group: 'light', mode: 'light',
    description: 'Pierwotny wygląd: szmaragd na chłodnej bieli.',
    primary: EMERALD, surface: SLATE, keepTailwindColors: true
  },
  {
    id: 'glacier', name: 'Glacier', group: 'light', mode: 'light',
    description: 'Rześki niebieskoszary z niebieskim akcentem.',
    primary: BLUE,
    surface: palette(['#ffffff', '#f4f8fc', '#e8f0f8', '#d3e1ef', '#b0c6dc', '#8099b5', '#5e7896', '#4a6079', '#3c4e63', '#2c3a4b', '#1e2836', '#121a24'])
  },
  {
    id: 'sand', name: 'Sand', group: 'light', mode: 'light',
    description: 'Ciepły kamień z głębokim morskim akcentem.',
    primary: palette(['#ffffff', '#f0fdfa', '#ccfbf1', '#99f6e4', '#5eead4', '#2dd4bf', '#0d9488', '#0f766e', '#115e59', '#134e4a', '#042f2e', '#022020']),
    surface: STONE
  },
  {
    id: 'lavender', name: 'Lavender', group: 'light', mode: 'light',
    description: 'Delikatny liliowy z fioletowym akcentem.',
    primary: VIOLET,
    surface: palette(['#ffffff', '#f8f7fc', '#f0eef8', '#e1ddf0', '#c8c1e1', '#a198c6', '#7e74a6', '#655b8a', '#514971', '#3d3757', '#2a253e', '#1a1628'])
  },
  {
    id: 'blossom', name: 'Blossom', group: 'light', mode: 'light',
    description: 'Pudrowy róż ze śliwkowym akcentem.',
    primary: palette(['#ffffff', '#fdf4fb', '#fae8f6', '#f3cdeb', '#e8a6d9', '#d575bd', '#b94ea0', '#9c3a86', '#80306d', '#692a5a', '#57264b', '#35102c']),
    surface: palette(['#ffffff', '#fcf8fa', '#f7eff3', '#ecdde5', '#dbc3cf', '#b89dab', '#957a88', '#76606c', '#5e4c56', '#453840', '#2f262c', '#1d171b'])
  },
  {
    id: 'graphite', name: 'Graphite', group: 'dark', mode: 'dark',
    description: 'Neutralna ciemna szarość z indygo.',
    primary: INDIGO, surface: ZINC
  },
  {
    id: 'midnight', name: 'Midnight', group: 'dark', mode: 'dark',
    description: 'Głęboki granat z cyjanowym akcentem.',
    primary: CYAN,
    surface: palette(['#ffffff', '#f1f4fa', '#dfe5f1', '#bfcbe2', '#93a6c8', '#6a80a8', '#4d6289', '#3a4c6e', '#2b3a57', '#1d2942', '#131c31', '#0b1222'])
  },
  {
    id: 'forest', name: 'Forest', group: 'dark', mode: 'dark',
    description: 'Ciemna zieleń sosny z limonkowym akcentem.',
    primary: LIME,
    surface: palette(['#ffffff', '#f3f7f4', '#e2ebe4', '#c4d6c9', '#9db8a4', '#74957d', '#567660', '#435d4b', '#344a3b', '#25362b', '#18251d', '#0e1712'])
  },
  {
    id: 'mocha', name: 'Mocha', group: 'dark', mode: 'dark',
    description: 'Ciepły brąz węgla z fioletowym akcentem.',
    primary: VIOLET, surface: STONE
  },
  {
    id: 'moss', name: 'Moss', group: 'dark', mode: 'dark',
    description: 'Ciepły brąz węgla z ciemnozielonym akcentem.',
    primary: palette(['#ffffff', '#eef6f0', '#d5eadb', '#a9d3b5', '#78b98c', '#4f9e6a', '#3a8455', '#2f6e46', '#275b3a', '#1f4a2f', '#183a25', '#0d2215']),
    surface: STONE,
    accentFill: {color: '500', hover: '600', active: '700', contrast: '#ffffff'}
  },
  {
    id: 'terminal', name: 'Terminal', group: 'special', mode: 'dark', square: true,
    description: 'Zielony luminofor na czerni, czcionka maszynowa i delikatne linie kineskopu.',
    primary: palette(['#ffffff', '#ecffef', '#ccffd5', '#9dffae', '#66ff85', '#33ff66', '#1fe052', '#15b03f', '#128833', '#116a2b', '#0f5725', '#033112']),
    surface: palette(['#c8ffc8', '#b4f0b4', '#9ce09c', '#7ccc7c', '#5bb35b', '#43944a', '#33763b', '#265a2d', '#1a4120', '#112c15', '#08180b', '#030b05'])
  },
  {
    id: 'neon', name: 'Neon 84', group: 'special', mode: 'dark',
    description: 'Noc w stylu synthwave: fioletowe niebo, siatka na horyzoncie i neonowa poświata.',
    primary: FUCHSIA,
    surface: palette(['#fdf4ff', '#f6f1fd', '#e9dcfa', '#d2b9f2', '#b08ee3', '#8a66c9', '#6a4aa5', '#523882', '#3d2a63', '#2a1d47', '#1c1233', '#110a22'])
  },
  {
    id: 'newsprint', name: 'Newsprint', group: 'special', mode: 'light', square: true,
    description: 'Tusz na papierze: szeryfowa czcionka, liniatura i cienie jak z druku.',
    primary: palette(['#ffffff', '#f6f4ef', '#e9e5db', '#d3cbb9', '#b3a78c', '#8c7f63', '#5b513e', '#3f382b', '#2e2920', '#241f17', '#1a160f', '#0f0c08']),
    surface: palette(['#fffdf7', '#faf6ec', '#f3ecdc', '#e4dac3', '#cdbf9f', '#a8997a', '#857759', '#675b43', '#4e4533', '#383124', '#241f17', '#14110c'])
  },
  {
    id: 'blueprint', name: 'Blueprint', group: 'special', mode: 'dark', square: true,
    description: 'Plan techniczny: biała siatka na granatowym papierze i nagłówki jak opisy rysunku.',
    primary: palette(['#ffffff', '#f0f9ff', '#e0f2fe', '#bae6fd', '#7dd3fc', '#38bdf8', '#0ea5e9', '#0284c7', '#0369a1', '#075985', '#0c4a6e', '#082f49']),
    surface: palette(['#f0f7ff', '#dcebfb', '#c0d9f5', '#94bdec', '#6a9fd9', '#4a82c2', '#3567a6', '#285189', '#1f3f6e', '#183258', '#12274a', '#0b1c38'])
  },
  {
    id: 'bauhaus', name: 'Bauhaus', group: 'special', mode: 'light', square: true,
    description: 'Geometria: kremowe tło, grube czarne ramki, kobaltowy akcent i kolorowe znaczniki.',
    primary: palette(['#ffffff', '#eef3ff', '#dbe5ff', '#b7caff', '#88a6fb', '#5a7ff0', '#1f4fd1', '#1a41b0', '#17368f', '#152e73', '#13285d', '#0b173a']),
    surface: palette(['#fffcf2', '#fbf6e8', '#f4ecd6', '#e6dabb', '#cfbf98', '#a89a76', '#82765a', '#625944', '#4a4334', '#332e24', '#1f1b15', '#12100c'])
  }
];

export const DEFAULT_THEME_ID: AppThemeId = 'default';

export function findAppTheme(id: string | undefined): AppTheme | undefined {
  return APP_THEMES.find(theme => theme.id === id);
}
