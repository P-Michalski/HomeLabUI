import {AppTheme, PaletteStep} from './app-themes';

// Keep in sync with tailwind.config.js, which declares these variables with Tailwind's own colours.
const STEPS: Exclude<PaletteStep, '0'>[] = ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950'];
const NEUTRALS = ['slate', 'gray', 'zinc', 'neutral', 'stone'];
const DARK_NEUTRAL: Record<string, PaletteStep> = {
  '50': '800', '100': '950', '200': '700', '300': '600', '400': '500', '500': '400',
  '600': '300', '700': '200', '800': '100', '900': '50', '950': '0'
};
const DARK_HUE: Record<string, PaletteStep> = {
  '50': '950', '100': '900', '200': '800', '300': '700', '400': '600', '500': '500',
  '600': '400', '700': '300', '800': '200', '900': '100', '950': '50'
};

function channels(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
}

/**
 * The CSS variables that recolour Tailwind's gray and blue utilities and `bg-white` for a theme.
 * Grays follow the theme surface and blues follow the theme accent. Other hues (red, green, amber…)
 * keep their meaning as status colours and only mirror in dark mode, which tailwind.config.js handles.
 */
export function themeCssVariables(theme: AppTheme): Record<string, string> {
  if (theme.keepTailwindColors) return {};
  const dark = theme.mode === 'dark';
  const vars: Record<string, string> = {'--hl-card': channels(theme.surface[dark ? '900' : '0'])};
  for (const step of STEPS) {
    const surface = channels(theme.surface[dark ? DARK_NEUTRAL[step] : step]);
    for (const family of NEUTRALS) vars[`--hl-${family}-${step}`] = surface;
    vars[`--hl-blue-${step}`] = channels(theme.primary[dark ? DARK_HUE[step] : step]);
  }
  return vars;
}

let appliedVariables: string[] = [];

/** Puts the theme on <html>: the dark class, `data-theme` for the special looks, and the colour variables. */
export function applyThemeToDocument(root: HTMLElement, mode: 'light' | 'dark', theme: AppTheme | undefined) {
  root.classList.toggle('dark', mode === 'dark');
  if (theme) root.dataset['theme'] = theme.id;
  else delete root.dataset['theme'];

  for (const name of appliedVariables) root.style.removeProperty(name);
  const vars = theme ? themeCssVariables(theme) : {};
  for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
  appliedVariables = Object.keys(vars);
}
