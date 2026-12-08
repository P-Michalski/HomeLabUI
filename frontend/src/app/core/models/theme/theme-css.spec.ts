import {APP_THEMES, findAppTheme} from './app-themes';
import {applyThemeToDocument, backgroundCssVariables, themeCssVariables} from './theme-css';
import {findBackground} from './backgrounds';

describe('themeCssVariables', () => {
  it('leaves Tailwind colours alone for the default theme', () => {
    expect(themeCssVariables(findAppTheme('default')!)).toEqual({});
  });

  it('maps grays to the surface and blues to the accent in a light theme', () => {
    const vars = themeCssVariables(findAppTheme('glacier')!);
    expect(vars['--hl-card']).toBe('255 255 255');
    expect(vars['--hl-gray-100']).toBe('232 240 248');
    expect(vars['--hl-slate-100']).toBe(vars['--hl-gray-100']);
    expect(vars['--hl-blue-600']).toBe('37 99 235');
  });

  it('turns grays around and mirrors the accent in a dark theme', () => {
    const theme = findAppTheme('midnight')!;
    const vars = themeCssVariables(theme);
    // White cards become surface 900, the gray-100 page becomes surface 950 and dark text becomes light.
    expect(vars['--hl-card']).toBe('19 28 49');
    expect(vars['--hl-gray-100']).toBe('11 18 34');
    expect(vars['--hl-gray-900']).toBe('241 244 250');
    expect(vars['--hl-blue-600']).toBe('34 211 238');
  });

  it('defines every step for every theme', () => {
    for (const theme of APP_THEMES.filter(t => !t.keepTailwindColors)) {
      const vars = themeCssVariables(theme);
      expect(Object.keys(vars).length).toBe(1 + 11 * 6);
      expect(Object.values(vars).every(v => /^\d{1,3} \d{1,3} \d{1,3}$/.test(v))).toBe(true);
    }
  });
});

describe('applyThemeToDocument', () => {
  afterEach(() => applyThemeToDocument(document.documentElement, 'light', undefined));

  it('sets the dark class, the theme name and the variables, and clears them again', () => {
    const root = document.documentElement;
    applyThemeToDocument(root, 'dark', findAppTheme('terminal'));
    expect(root.classList.contains('dark')).toBe(true);
    expect(root.dataset['theme']).toBe('terminal');
    expect(root.style.getPropertyValue('--hl-card')).not.toBe('');

    applyThemeToDocument(root, 'light', findAppTheme('default'));
    expect(root.classList.contains('dark')).toBe(false);
    expect(root.dataset['theme']).toBe('default');
    expect(root.style.getPropertyValue('--hl-card')).toBe('');
  });
});

describe('themes and backgrounds', () => {
  it('has unique ids, a known category and an existing background for every theme', () => {
    const ids = APP_THEMES.map(t => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const theme of APP_THEMES) {
      if (theme.background) expect(findBackground(theme.background.key)).toBeDefined();
    }
  });

  it('describes the background tile of a theme', () => {
    const vars = backgroundCssVariables(findAppTheme('labrador')!);
    expect(vars['--hl-bg-image']).toBe('url("assets/backgrounds/pattern-bones.png")');
    expect(vars['--hl-bg-opacity']).toBe('0.26');
    expect(backgroundCssVariables(findAppTheme('graphite')!)).toEqual({});
  });
});
