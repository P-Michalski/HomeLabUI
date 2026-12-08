import {ThemeMode, ThemePreset} from './theme.model';
import {UiStyleId} from './ui-styles';
import {accentPalette, readableOn, surfacePalette} from './color-utils';

export type PaletteStep = '0' | '50' | '100' | '200' | '300' | '400' | '500' | '600' | '700' | '800' | '900' | '950';
export type Palette = Record<PaletteStep, string>;

export type AppThemeId = string;

export type AppThemeCategory = 'light' | 'dark' | 'pastel' | 'nature' | 'special' | 'dogs';

/** The order of the categories on the Appearance page. */
export const THEME_CATEGORIES: AppThemeCategory[] = ['light', 'dark', 'pastel', 'nature', 'special', 'dogs'];

/** A repeating background tile behind the pages; see backgrounds.ts. */
export interface ThemeBackground {
  /** `pattern:<id>` or `image:<id>`, see backgroundKey(). */
  key: string;
  /** Colour of a pattern's shapes; the accent when left out. Images keep their own colours. */
  color?: string;
  /** 0–100. */
  opacity?: number;
  /** Tile size in percent of the background's own size. */
  scale?: number;
}

export interface AppTheme {
  id: AppThemeId;
  name: string;
  category: AppThemeCategory;
  mode: ThemeMode;
  /**
   * The accent: buttons, links, focus rings and every `blue-*` utility in the templates. Accents mostly stay
   * clear of red, orange and amber, so an accent does not read as a warning or an error.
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
  /** Main text colour; the preset's own surface step when left out. */
  text?: string;
  /** Shape of the interface: corners, shadows, frosted glass…; see ui-styles.ts. Smooth when left out. */
  style?: UiStyleId;
  background?: ThemeBackground;
  /** PrimeNG component family. Aura when left out. */
  preset?: ThemePreset;
  /**
   * Keeps Tailwind's own grays and blues. Only the default theme sets this, so it looks exactly like
   * the app did before themes existed.
   */
  keepTailwindColors?: boolean;
}

export interface ThemeColors {
  page: string;
  card: string;
  text: string;
  /** Hue of the borders and muted text between the page and the text colour. */
  tint: string;
  accent: string;
}

/**
 * A theme built from five colours, the way a custom theme is: the accent becomes a full scale with the
 * picked colour at 500, and the surface scale runs from the page and card colours to the text colour.
 */
export function themeFromColors(mode: ThemeMode, colors: ThemeColors): Pick<AppTheme, 'mode' | 'primary' | 'surface' | 'text' | 'accentFill'> {
  const primary = accentPalette(colors.accent);
  const fill: PaletteStep = mode === 'light' ? '500' : '400';
  return {
    mode,
    primary,
    surface: surfacePalette(mode, colors.page, colors.card, colors.text, colors.tint),
    text: colors.text,
    accentFill: mode === 'light'
      ? {color: '500', hover: '600', active: '700', contrast: readableOn(primary[fill])}
      : {color: '400', hover: '300', active: '200', contrast: readableOn(primary[fill])}
  };
}

const light = (colors: ThemeColors) => themeFromColors('light', colors);
const dark = (colors: ThemeColors) => themeFromColors('dark', colors);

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

const CLASSIC_THEMES: AppTheme[] = [
  {
    id: 'default', name: 'Default', category: 'light', mode: 'light',
    primary: EMERALD, surface: SLATE, keepTailwindColors: true
  },
  {
    id: 'glacier', name: 'Glacier', category: 'light', mode: 'light',
    primary: BLUE,
    surface: palette(['#ffffff', '#f4f8fc', '#e8f0f8', '#d3e1ef', '#b0c6dc', '#8099b5', '#5e7896', '#4a6079', '#3c4e63', '#2c3a4b', '#1e2836', '#121a24'])
  },
  {
    id: 'sand', name: 'Sand', category: 'light', mode: 'light',
    primary: palette(['#ffffff', '#f0fdfa', '#ccfbf1', '#99f6e4', '#5eead4', '#2dd4bf', '#0d9488', '#0f766e', '#115e59', '#134e4a', '#042f2e', '#022020']),
    surface: STONE
  },
  {
    id: 'lavender', name: 'Lavender', category: 'light', mode: 'light',
    primary: VIOLET,
    surface: palette(['#ffffff', '#f8f7fc', '#f0eef8', '#e1ddf0', '#c8c1e1', '#a198c6', '#7e74a6', '#655b8a', '#514971', '#3d3757', '#2a253e', '#1a1628'])
  },
  {
    id: 'blossom', name: 'Blossom', category: 'light', mode: 'light',
    primary: palette(['#ffffff', '#fdf4fb', '#fae8f6', '#f3cdeb', '#e8a6d9', '#d575bd', '#b94ea0', '#9c3a86', '#80306d', '#692a5a', '#57264b', '#35102c']),
    surface: palette(['#ffffff', '#fcf8fa', '#f7eff3', '#ecdde5', '#dbc3cf', '#b89dab', '#957a88', '#76606c', '#5e4c56', '#453840', '#2f262c', '#1d171b'])
  },
  {
    id: 'graphite', name: 'Graphite', category: 'dark', mode: 'dark',
    primary: INDIGO, surface: ZINC
  },
  {
    id: 'midnight', name: 'Midnight', category: 'dark', mode: 'dark',
    primary: CYAN,
    surface: palette(['#ffffff', '#f1f4fa', '#dfe5f1', '#bfcbe2', '#93a6c8', '#6a80a8', '#4d6289', '#3a4c6e', '#2b3a57', '#1d2942', '#131c31', '#0b1222'])
  },
  {
    id: 'forest', name: 'Forest', category: 'dark', mode: 'dark',
    primary: LIME,
    surface: palette(['#ffffff', '#f3f7f4', '#e2ebe4', '#c4d6c9', '#9db8a4', '#74957d', '#567660', '#435d4b', '#344a3b', '#25362b', '#18251d', '#0e1712'])
  },
  {
    id: 'mocha', name: 'Mocha', category: 'dark', mode: 'dark',
    primary: VIOLET, surface: STONE
  },
  {
    id: 'moss', name: 'Moss', category: 'dark', mode: 'dark',
    primary: palette(['#ffffff', '#eef6f0', '#d5eadb', '#a9d3b5', '#78b98c', '#4f9e6a', '#3a8455', '#2f6e46', '#275b3a', '#1f4a2f', '#183a25', '#0d2215']),
    surface: STONE,
    accentFill: {color: '500', hover: '600', active: '700', contrast: '#ffffff'}
  },
  {
    id: 'terminal', name: 'Terminal', category: 'special', mode: 'dark', style: 'sharp',
    primary: palette(['#ffffff', '#ecffef', '#ccffd5', '#9dffae', '#66ff85', '#33ff66', '#1fe052', '#15b03f', '#128833', '#116a2b', '#0f5725', '#033112']),
    surface: palette(['#c8ffc8', '#b4f0b4', '#9ce09c', '#7ccc7c', '#5bb35b', '#43944a', '#33763b', '#265a2d', '#1a4120', '#112c15', '#08180b', '#030b05'])
  },
  {
    id: 'neon', name: 'Neon 84', category: 'special', mode: 'dark',
    primary: FUCHSIA,
    surface: palette(['#fdf4ff', '#f6f1fd', '#e9dcfa', '#d2b9f2', '#b08ee3', '#8a66c9', '#6a4aa5', '#523882', '#3d2a63', '#2a1d47', '#1c1233', '#110a22'])
  },
  {
    id: 'newsprint', name: 'Newsprint', category: 'special', mode: 'light', style: 'sharp',
    primary: palette(['#ffffff', '#f6f4ef', '#e9e5db', '#d3cbb9', '#b3a78c', '#8c7f63', '#5b513e', '#3f382b', '#2e2920', '#241f17', '#1a160f', '#0f0c08']),
    surface: palette(['#fffdf7', '#faf6ec', '#f3ecdc', '#e4dac3', '#cdbf9f', '#a8997a', '#857759', '#675b43', '#4e4533', '#383124', '#241f17', '#14110c'])
  },
  {
    id: 'blueprint', name: 'Blueprint', category: 'special', mode: 'dark', style: 'sharp',
    primary: palette(['#ffffff', '#f0f9ff', '#e0f2fe', '#bae6fd', '#7dd3fc', '#38bdf8', '#0ea5e9', '#0284c7', '#0369a1', '#075985', '#0c4a6e', '#082f49']),
    surface: palette(['#f0f7ff', '#dcebfb', '#c0d9f5', '#94bdec', '#6a9fd9', '#4a82c2', '#3567a6', '#285189', '#1f3f6e', '#183258', '#12274a', '#0b1c38'])
  },
  {
    id: 'bauhaus', name: 'Bauhaus', category: 'special', mode: 'light', style: 'sharp',
    primary: palette(['#ffffff', '#eef3ff', '#dbe5ff', '#b7caff', '#88a6fb', '#5a7ff0', '#1f4fd1', '#1a41b0', '#17368f', '#152e73', '#13285d', '#0b173a']),
    surface: palette(['#fffcf2', '#fbf6e8', '#f4ecd6', '#e6dabb', '#cfbf98', '#a89a76', '#82765a', '#625944', '#4a4334', '#332e24', '#1f1b15', '#12100c'])
  }
];


const MORE_THEMES: AppTheme[] = [
  // Light
  {id: 'mint', name: 'Mint', category: 'light', style: 'soft',
    ...light({page: '#eef7f2', card: '#ffffff', text: '#1f3a2e', tint: '#3fae86', accent: '#16a34a'})},
  {id: 'paper', name: 'Paper', category: 'light', style: 'flat',
    ...light({page: '#f4f1ea', card: '#fffefb', text: '#2b2a27', tint: '#8a7f6a', accent: '#2f4b9c'})},
  {id: 'sky', name: 'Sky', category: 'light', style: 'rounded',
    ...light({page: '#edf3fd', card: '#ffffff', text: '#1f2d4a', tint: '#4f7fd9', accent: '#4f46e5'})},
  {id: 'linen', name: 'Linen', category: 'light', style: 'soft',
    ...light({page: '#f3eee4', card: '#fffdf8', text: '#3a3325', tint: '#a08c6a', accent: '#5f7424'})},

  // Dark
  {id: 'obsidian', name: 'Obsidian', category: 'dark', style: 'flat',
    ...dark({page: '#0a0a0b', card: '#141416', text: '#e7e7ea', tint: '#6b6b75', accent: '#38bdf8'})},
  {id: 'abyss', name: 'Abyss', category: 'dark',
    ...dark({page: '#06161c', card: '#0c2229', text: '#d7eef3', tint: '#0e7490', accent: '#2dd4bf'})},
  {id: 'aubergine', name: 'Aubergine', category: 'dark', style: 'soft',
    ...dark({page: '#1a0f1f', card: '#26162d', text: '#f1e4f5', tint: '#7e4a8c', accent: '#f472b6'})},
  {id: 'dusk', name: 'Dusk', category: 'dark', style: 'rounded',
    ...dark({page: '#0f1420', card: '#18202f', text: '#e2e8f0', tint: '#64748b', accent: '#a78bfa'})},
  {id: 'carbon', name: 'Carbon', category: 'dark', style: 'sharp',
    ...dark({page: '#000000', card: '#0e0e0e', text: '#f2f2f2', tint: '#555555', accent: '#a3e635'})},

  // Pastel
  {id: 'cotton-candy', name: 'Cotton Candy', category: 'pastel', style: 'rounded',
    background: {key: 'pattern:sparkles', color: '#f0a6d8', opacity: 45},
    ...light({page: '#fdf0f7', card: '#ffffff', text: '#4a3357', tint: '#c07ab8', accent: '#d03f9e'})},
  {id: 'mint-cream', name: 'Mint Cream', category: 'pastel', style: 'soft',
    ...light({page: '#eafaf2', card: '#fbfffd', text: '#2c4a3e', tint: '#5fb894', accent: '#0f9a78'})},
  {id: 'peach', name: 'Peach', category: 'pastel', style: 'rounded',
    background: {key: 'pattern:dots', color: '#f2b49a', opacity: 35},
    ...light({page: '#fff1e8', card: '#fffaf6', text: '#5a3b2e', tint: '#d69a7a', accent: '#c94f86'})},
  {id: 'periwinkle', name: 'Periwinkle', category: 'pastel', style: 'rounded',
    ...light({page: '#eef0ff', card: '#ffffff', text: '#2f335c', tint: '#8590e0', accent: '#5563e8'})},
  {id: 'lemon-sorbet', name: 'Lemon Sorbet', category: 'pastel', style: 'soft',
    background: {key: 'pattern:dots', color: '#e7d27a', opacity: 45},
    ...light({page: '#fffae0', card: '#fffef6', text: '#4a4425', tint: '#c9b458', accent: '#0e8f82'})},
  {id: 'baby-blue', name: 'Baby Blue', category: 'pastel', style: 'rounded',
    background: {key: 'pattern:waves', color: '#a9cdf0', opacity: 45},
    ...light({page: '#ecf6ff', card: '#ffffff', text: '#27405c', tint: '#6aa8e0', accent: '#2f74d0'})},

  // Nature
  {id: 'ocean', name: 'Ocean', category: 'nature', style: 'glass',
    background: {key: 'pattern:waves', color: '#22d3ee', opacity: 10},
    ...dark({page: '#04202e', card: '#0a2f42', text: '#dff3fb', tint: '#2a8db3', accent: '#22d3ee'})},
  {id: 'sakura', name: 'Sakura', category: 'nature', style: 'rounded',
    background: {key: 'pattern:sparkles', color: '#f4a3c0', opacity: 40},
    ...light({page: '#fff4f7', card: '#ffffff', text: '#4d2a38', tint: '#e39bb2', accent: '#c93f72'})},
  {id: 'desert', name: 'Desert', category: 'nature', style: 'soft',
    background: {key: 'pattern:triangles', color: '#c49a6c', opacity: 18},
    ...light({page: '#f6ead8', card: '#fffaf2', text: '#4b3726', tint: '#c49a6c', accent: '#3f7d5c'})},
  {id: 'aurora', name: 'Aurora', category: 'nature', style: 'glass',
    background: {key: 'pattern:sparkles', color: '#a78bfa', opacity: 22},
    ...dark({page: '#0b1020', card: '#121a2e', text: '#e3f2ee', tint: '#4c6b8a', accent: '#34d399'})},
  {id: 'autumn', name: 'Autumn', category: 'nature', style: 'soft',
    ...dark({page: '#1c140f', card: '#271c15', text: '#f3e6d8', tint: '#8a6a4f', accent: '#a3b84a'})},
  {id: 'meadow', name: 'Meadow', category: 'nature', style: 'soft',
    background: {key: 'pattern:dots', color: '#9cc27a', opacity: 30},
    ...light({page: '#f1f7ea', card: '#fcfffa', text: '#2f3f24', tint: '#7aa35a', accent: '#4d8b31'})},

  // Special
  {id: 'frost', name: 'Frost Glass', category: 'special', style: 'glass',
    background: {key: 'pattern:hexagons', color: '#a5b4fc', opacity: 9},
    ...dark({page: '#101528', card: '#1b2340', text: '#eef1ff', tint: '#5b6aa8', accent: '#818cf8'})},
  {id: 'brutalist', name: 'Brutalist', category: 'special', style: 'brutal',
    ...light({page: '#fff3c4', card: '#ffffff', text: '#111111', tint: '#777777', accent: '#2442ff'})},
  {id: 'circuit', name: 'Circuit Board', category: 'special', style: 'sharp',
    background: {key: 'pattern:circuit', color: '#10b981', opacity: 14},
    ...dark({page: '#04140c', card: '#0a1f14', text: '#d6f5e3', tint: '#2e7d55', accent: '#10b981'})},
  {id: 'wireframe', name: 'Wireframe', category: 'special', style: 'outline',
    background: {key: 'pattern:grid', color: '#94a3b8', opacity: 18},
    ...light({page: '#ffffff', card: '#ffffff', text: '#111827', tint: '#64748b', accent: '#111827'})},

  // Dog breeds
  {id: 'labrador', name: 'Labrador', category: 'dogs', style: 'soft',
    background: {key: 'pattern:bones', color: '#c8a978', opacity: 26},
    ...light({page: '#f8f1e4', card: '#fffcf6', text: '#3d2b1f', tint: '#c8a978', accent: '#7b4a2a'})},
  {id: 'golden-retriever', name: 'Golden Retriever', category: 'dogs', style: 'rounded',
    background: {key: 'image:paws-cream', opacity: 100},
    ...light({page: '#fbefd5', card: '#fffaf0', text: '#4a3216', tint: '#d9a441', accent: '#8f5a1d'})},
  {id: 'husky', name: 'Husky', category: 'dogs', style: 'soft',
    background: {key: 'pattern:dog-faces', color: '#9fb3c8', opacity: 8},
    ...dark({page: '#111a24', card: '#1a2533', text: '#e6eef7', tint: '#7b8ea6', accent: '#5ec8ff'})},
  {id: 'dalmatian', name: 'Dalmatian', category: 'dogs', style: 'outline',
    background: {key: 'image:dalmatian', opacity: 28},
    ...light({page: '#fbfaf6', card: '#ffffff', text: '#1d1d1f', tint: '#888888', accent: '#1d1d1f'})},
  {id: 'shiba-inu', name: 'Shiba Inu', category: 'dogs', style: 'rounded',
    background: {key: 'pattern:paws', color: '#e2a06a', opacity: 28},
    ...light({page: '#fff3e6', card: '#fffaf5', text: '#4a2a17', tint: '#d98c4f', accent: '#a94f1d'})},
  {id: 'border-collie', name: 'Border Collie', category: 'dogs', style: 'flat',
    background: {key: 'pattern:paws', color: '#ffffff', opacity: 5},
    ...dark({page: '#0f0f10', card: '#1a1a1c', text: '#f4f4f5', tint: '#777777', accent: '#d4d4d8'})},
  {id: 'corgi', name: 'Corgi', category: 'dogs', style: 'rounded',
    background: {key: 'image:toys', opacity: 70},
    ...light({page: '#fff4e8', card: '#ffffff', text: '#46301f', tint: '#e09a5a', accent: '#b8581f'})},
  {id: 'poodle', name: 'Poodle', category: 'dogs', style: 'rounded',
    background: {key: 'pattern:bowls', color: '#e7a3c0', opacity: 35},
    ...light({page: '#fdf1f5', card: '#ffffff', text: '#4a2c3a', tint: '#d98fb0', accent: '#b83c72'})},
  {id: 'dachshund', name: 'Dachshund', category: 'dogs', style: 'soft',
    background: {key: 'pattern:bones', color: '#d2955a', opacity: 8},
    ...dark({page: '#1a120c', card: '#251a12', text: '#f2e4d4', tint: '#8b5e3c', accent: '#d2955a'})},
  {id: 'beagle', name: 'Beagle', category: 'dogs',
    background: {key: 'image:dog-faces', opacity: 40},
    ...light({page: '#f7f0e6', card: '#fffdf9', text: '#3a2a1e', tint: '#b88a5a', accent: '#6b3f22'})},
  {id: 'pug', name: 'Pug', category: 'dogs', style: 'soft',
    background: {key: 'pattern:dog-faces', color: '#2a211b', opacity: 8},
    ...light({page: '#f3e6d3', card: '#fffaf2', text: '#2a211b', tint: '#b59a77', accent: '#2a211b'})},
  {id: 'german-shepherd', name: 'German Shepherd', category: 'dogs', style: 'sharp',
    background: {key: 'pattern:paws', color: '#c8924f', opacity: 7},
    ...dark({page: '#16110c', card: '#211912', text: '#efe3d2', tint: '#7a5a3a', accent: '#c8924f'})},
  {id: 'samoyed', name: 'Samoyed', category: 'dogs', style: 'glass',
    background: {key: 'pattern:dog-mix', color: '#9fb6cf', opacity: 22},
    ...light({page: '#f2f7fc', card: '#ffffff', text: '#2a3646', tint: '#9fb6cf', accent: '#3478bd'})},
  {id: 'doberman', name: 'Doberman', category: 'dogs', style: 'sharp',
    ...dark({page: '#0c0a0a', card: '#171313', text: '#f2e8e4', tint: '#5b4540', accent: '#c06f35'})},
  {id: 'schnauzer', name: 'Schnauzer', category: 'dogs', style: 'flat',
    background: {key: 'pattern:bowls', color: '#8a939c', opacity: 14},
    ...light({page: '#eef0f2', card: '#fbfbfc', text: '#24282d', tint: '#8a939c', accent: '#3f6f8f'})},
  {id: 'bernese', name: 'Bernese Mountain Dog', category: 'dogs', style: 'rounded',
    background: {key: 'pattern:toys', color: '#d08a4e', opacity: 9},
    ...dark({page: '#120f0d', card: '#1d1815', text: '#f5ede6', tint: '#6d5a4c', accent: '#d08a4e'})},
  {id: 'chihuahua', name: 'Chihuahua', category: 'dogs', style: 'rounded',
    background: {key: 'image:bones-peach', opacity: 60},
    ...light({page: '#ffe9dd', card: '#fffaf7', text: '#4b2e22', tint: '#e2a487', accent: '#b8456a'})}
];

export const APP_THEMES: AppTheme[] = [...CLASSIC_THEMES, ...MORE_THEMES];

export const DEFAULT_THEME_ID: AppThemeId = 'default';

export function findAppTheme(id: string | undefined): AppTheme | undefined {
  return APP_THEMES.find(theme => theme.id === id);
}

export function themesIn(category: AppThemeCategory): AppTheme[] {
  return APP_THEMES.filter(theme => theme.category === category);
}
