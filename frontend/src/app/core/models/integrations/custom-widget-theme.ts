import {CustomElementConfig, CustomElementStyle, CustomWidgetSettings, WidgetContainerStyle} from './custom-widget.model';

/**
 * Makes a Widget Studio design follow the app theme.
 *
 * Designs store fixed colours, which were picked on a light page: white cards, slate text, pale tinted
 * backgrounds. On a dark theme those become white boxes or unreadable dark text. Following the theme
 * swaps the neutral colours for the theme's own surfaces and text. Tinted colours stay as designed on light
 * themes and are blended into the theme's colours on dark ones, so a hint of the tint remains. Saturated colours, such as a
 * blue button or a green status dot, are the design's accents and are kept, together with the text on
 * top of them.
 */

const CARD = 'var(--p-content-background)';
const BORDER = 'var(--p-content-border-color)';
const TEXT = 'var(--p-text-color)';
const MUTED = 'var(--p-text-muted-color)';

interface Hsl {
  s: number;
  l: number;
  /** max - min of the RGB channels, 0..1: how far the colour is from grey, independent of lightness. */
  chroma: number;
}

function parseHex(color: string | undefined): Hsl | null {
  if (!color) return null;
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim());
  if (!m) return null;
  const hex = m[1].length === 3 ? m[1].split('').map(c => c + c).join('') : m[1];
  const [r, g, b] = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  return {s, l, chroma: d};
}

/**
 * Greys, including Tailwind's bluish slates. HSL saturation alone calls dark slate "saturated", so dark
 * colours are judged by chroma; light ones also need a low saturation, so pale tints like #eff6ff count
 * as colour.
 */
const isNeutral = (c: Hsl) => c.chroma < 0.16 && (c.l < 0.5 || c.s < 0.35);
/**
 * Blends a design colour into a theme colour. How much of the design colour survives is a CSS variable
 * from styles.scss: all of it on light themes, where the design was made, and a hint on dark ones.
 */
const tint = (color: string, part: 'bg' | 'border' | 'text' | 'hue', base: string) =>
  `color-mix(in srgb, ${color} var(--hl-design-${part}-mix), ${base})`;

/** A background: near-white and near-black become the card, tinted ones keep a hint of their hue. */
export function themedBackground(color: string | undefined): string | undefined {
  const c = parseHex(color);
  if (!c) return color;
  if (c.l < 0.85 && c.l > 0.25) return color;
  return isNeutral(c) ? CARD : tint(color!, 'bg', CARD);
}

/** A border: light and dark greys become the theme border; tinted ones blend into it. */
export function themedBorder(color: string | undefined): string | undefined {
  const c = parseHex(color);
  if (!c) return color ?? BORDER;
  if (isNeutral(c)) return BORDER;
  if (c.l < 0.75 && c.l > 0.25) return color;
  return tint(color!, 'border', BORDER);
}

/**
 * Text on a themed background: greys become the theme's text colours, dark or pale hues blend into it. Strong
 * mid hues (red, violet, blue text of a soft button or a link) stay on light themes and are lifted towards the
 * theme's text on dark ones, where they would be too dark to read.
 */
export function themedText(color: string | undefined): string {
  const c = parseHex(color);
  if (!c) return color ?? TEXT;
  if (isNeutral(c)) return c.l < 0.4 || c.l > 0.9 ? TEXT : MUTED;
  if (c.l < 0.4 || c.l > 0.85) return tint(color!, 'text', TEXT);
  if (c.l < 0.62) return tint(color!, 'hue', TEXT);
  return color!;
}

/** An accent: grey accents (dividers, idle dots) follow the theme, coloured accents stay. */
export function themedAccent(color: string | undefined): string | undefined {
  const c = parseHex(color);
  if (!c || !isNeutral(c)) return color;
  return c.l > 0.6 ? BORDER : MUTED;
}

export function themedElementStyle(style: CustomElementStyle): CustomElementStyle {
  const background = themedBackground(style.backgroundColor);
  // Text sits on the element's background. When that background is a kept accent colour (a filled
  // button), its text was chosen for it, usually white, and stays as designed.
  const keptFill = background === style.backgroundColor && parseHex(style.backgroundColor) !== null;
  return {
    ...style,
    backgroundColor: background,
    textColor: keptFill ? style.textColor : themedText(style.textColor),
    borderColor: themedBorder(style.borderColor),
    accentColor: themedAccent(style.accentColor),
  };
}

export function themedElement(element: CustomElementConfig): CustomElementConfig {
  return {...element, style: themedElementStyle(element.style || {})};
}

export function themedContainer(style: WidgetContainerStyle): WidgetContainerStyle {
  return {...style, backgroundColor: CARD, backgroundGradient: '', borderColor: BORDER};
}

/** Widgets saved before this option existed follow the theme too. */
export function followsAppTheme(settings: Pick<CustomWidgetSettings, 'followAppTheme'>): boolean {
  return settings.followAppTheme !== false;
}

export function themedSettings(settings: CustomWidgetSettings): CustomWidgetSettings {
  if (!followsAppTheme(settings)) return settings;
  return {
    ...settings,
    containerStyle: settings.containerStyle ? themedContainer(settings.containerStyle) : settings.containerStyle,
    elements: settings.elements.map(themedElement),
  };
}
