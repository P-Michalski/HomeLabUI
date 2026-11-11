import {effect, inject, Inject, Injectable, signal, untracked} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {DOCUMENT} from '@angular/common';
import {usePreset, definePreset} from '@primeng/themes';
import Aura from '@primeng/themes/aura';
import {ThemeAccent, ThemeConfig, ThemeMode, ThemePreset, ThemeSurface} from '../models/theme/theme.model';
import {AppTheme, AppThemeId, DEFAULT_THEME_ID, findAppTheme} from '../models/theme/app-themes';
import {applyThemeToDocument} from '../models/theme/theme-css';
import {PrimeNG} from 'primeng/config';
import {AuthService} from './auth/auth.service';
import {UserResponse} from '../models/user/user.model';
import {environment} from '../../../environments/environment';

const STORAGE_KEY = 'app-theme-config';

export const DEFAULT_CONFIG: ThemeConfig = {
  theme: DEFAULT_THEME_ID,
  mode: 'light',
  preset: 'Aura',
  accent: 'emerald',
  surface: 'slate',
  rtl: false,
  ripple: true
};

const SQUARE_CORNERS = {none: '0', xs: '0', sm: '0', md: '0', lg: '0', xl: '0'};

/** The ready-made theme in use, or undefined for the custom theme. */
export function activeAppTheme(config: ThemeConfig): AppTheme | undefined {
  return config.theme === 'custom' ? undefined : findAppTheme(config.theme) ?? findAppTheme(DEFAULT_THEME_ID);
}

export function effectiveMode(config: ThemeConfig): ThemeMode {
  return activeAppTheme(config)?.mode ?? config.mode;
}

function buildThemePreset(theme: AppTheme) {
  const {'0': _, ...primary} = theme.primary;
  const fill = theme.accentFill;
  const accent = fill ? {
    primary: {
      color: `{primary.${fill.color}}`,
      contrastColor: fill.contrast,
      hoverColor: `{primary.${fill.hover}}`,
      activeColor: `{primary.${fill.active}}`
    }
  } : {};
  return definePreset(Aura, {
    ...(theme.square ? {primitive: {borderRadius: SQUARE_CORNERS}} : {}),
    semantic: {
      primary,
      colorScheme: {
        light: {surface: theme.surface, ...(theme.mode === 'light' ? accent : {})},
        dark: {surface: theme.surface, ...(theme.mode === 'dark' ? accent : {})}
      }
    }
  });
}

/**
 * Lara, Nora and Material are only used by the custom theme, so they are loaded on demand rather than
 * shipped in the initial bundle. Aura, which every ready-made theme uses, is always there.
 */
export async function loadBasePreset(preset: ThemePreset): Promise<any> {
  switch (preset) {
    case 'Lara':
      return (await import('@primeng/themes/lara')).default;
    case 'Nora':
      return (await import('@primeng/themes/nora')).default;
    case 'Material':
      return (await import('@primeng/themes/material')).default;
    default:
      return Aura;
  }
}

/** Needs a base other than Aura only for a custom theme with another preset; see loadBasePreset. */
export function needsBasePreset(config: ThemeConfig): boolean {
  return !activeAppTheme(config) && config.preset !== 'Aura';
}

export function buildAppPreset(config: ThemeConfig, basePreset: any = Aura) {
  const theme = activeAppTheme(config);
  if (theme) return buildThemePreset(theme);

  const getPaletteTokens = (colorName: string) => {
    if (colorName === 'noir') {
      return {
        50: '{zinc.50}', 100: '{zinc.100}', 200: '{zinc.200}',
        300: '{zinc.300}', 400: '{zinc.400}', 500: '{zinc.500}',
        600: '{zinc.600}', 700: '{zinc.700}', 800: '{zinc.800}',
        900: '{zinc.900}', 950: '{zinc.950}'
      };
    }
    return {
      50: `{${colorName}.50}`, 100: `{${colorName}.100}`, 200: `{${colorName}.200}`,
      300: `{${colorName}.300}`, 400: `{${colorName}.400}`, 500: `{${colorName}.500}`,
      600: `{${colorName}.600}`, 700: `{${colorName}.700}`, 800: `{${colorName}.800}`,
      900: `{${colorName}.900}`, 950: `{${colorName}.950}`
    };
  };

  const semantic: any = {
    primary: getPaletteTokens(config.accent),
    colorScheme: {
      light: {surface: getPaletteTokens(config.surface)},
      dark: {surface: getPaletteTokens(config.surface)}
    }
  };

  if (config.accent === 'noir') {
    semantic.colorScheme.light.primary = {
      color: '{zinc.950}',
      contrastColor: '#ffffff',
      hoverColor: '{zinc.800}',
      activeColor: '{zinc.700}'
    };
    semantic.colorScheme.dark.primary = {
      color: '{zinc.50}',
      contrastColor: '{zinc.950}',
      hoverColor: '{zinc.200}',
      activeColor: '{zinc.300}'
    };
  }

  return definePreset(basePreset, {semantic});
}

/**
 * Reads the saved theme. Configs saved before themes existed have no `theme` field. They keep their
 * colours as the custom theme, unless they never changed the old defaults.
 */
export function loadThemeConfig(): ThemeConfig {
  if (typeof localStorage === 'undefined') return {...DEFAULT_CONFIG};
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) return {...DEFAULT_CONFIG};
  try {
    const parsed = JSON.parse(saved) as Partial<ThemeConfig>;
    const config = {...DEFAULT_CONFIG, ...parsed};
    if (!parsed.theme) {
      const untouched = config.mode === DEFAULT_CONFIG.mode && config.preset === DEFAULT_CONFIG.preset
        && config.accent === DEFAULT_CONFIG.accent && config.surface === DEFAULT_CONFIG.surface;
      config.theme = untouched ? DEFAULT_THEME_ID : 'custom';
    }
    return config;
  } catch (e) {
    console.error('Error parsing app theme.', e);
    return {...DEFAULT_CONFIG};
  }
}

export function getInitialThemePreset() {
  return buildAppPreset(loadThemeConfig());
}

/** Runs before Angular starts, so the first paint already has the right colours. */
export function applyInitialTheme() {
  if (typeof document === 'undefined') return;
  const config = loadThemeConfig();
  applyThemeToDocument(document.documentElement, effectiveMode(config), activeAppTheme(config));
}

@Injectable({
  providedIn: 'root'
})
export class ThemeService {
  public config = signal<ThemeConfig>(loadThemeConfig());

  private auth = inject(AuthService);
  private http = inject(HttpClient);
  private saveTimer?: ReturnType<typeof setTimeout>;

  constructor(
    @Inject(DOCUMENT) private document: Document,
    private primengConfig: PrimeNG
  ) {
    this.applyThemeDOM(this.config());
    // The first paint used Aura; switch to the custom theme's own preset once it has loaded.
    if (needsBasePreset(this.config())) void this.applyPreset(this.config());

    // The theme lives on the account so it follows the user to every device. The copy in localStorage only
    // makes the first paint right; once the user is known, the account's theme wins.
    effect(() => {
      const user = this.auth.currentUser();
      untracked(() => this.adoptAccountTheme(user));
    });
  }

  public setTheme(theme: AppThemeId | 'custom') {
    this.updateState({theme});
  }

  public setMode(mode: ThemeMode) {
    this.updateState({mode});
  }

  public toggleMode() {
    this.setMode(this.config().mode === 'dark' ? 'light' : 'dark');
  }

  public setPreset(preset: ThemePreset) {
    this.updateState({preset});
  }

  public setAccent(accent: ThemeAccent) {
    this.updateState({accent});
  }

  public setSurface(surface: ThemeSurface) {
    this.updateState({surface});
  }

  public toggleRtl() {
    this.updateState({rtl: !this.config().rtl});
  }

  public toggleRipple() {
    this.updateState({ripple: !this.config().ripple});
  }

  public setFullConfig(newConfig: ThemeConfig) {
    this.updateState(newConfig);
  }

  private updateState(partialConfig: Partial<ThemeConfig>, saveToAccount = true) {
    const newConfig = {...this.config(), ...partialConfig};
    this.config.set(newConfig);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(newConfig));
    if (saveToAccount) this.saveToAccount(newConfig);

    void this.applyPreset(newConfig);
    this.applyThemeDOM(newConfig);
  }

  private adoptAccountTheme(user: UserResponse | null) {
    if (!user) return;
    if (!user.themeConfig) {
      // First sign-in since themes moved to the account: keep what this browser already had.
      this.saveToAccount(this.config());
      return;
    }
    try {
      const saved = {...DEFAULT_CONFIG, ...JSON.parse(user.themeConfig)} as ThemeConfig;
      if (JSON.stringify(saved) !== JSON.stringify(this.config())) this.updateState(saved, false);
    } catch {
      console.error('Ignoring an unreadable theme saved on the account.');
    }
  }

  /** Saves shortly after the last change, so clicking through themes sends one request. */
  private saveToAccount(config: ThemeConfig) {
    if (!this.auth.currentUser()) return;
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      this.http.put<UserResponse>(`${environment.apiUrl}/users/me/theme`, config).subscribe({
        error: () => console.error('Could not save the theme to the account; it is kept in this browser.')
      });
    }, 600);
  }

  private async applyPreset(config: ThemeConfig) {
    const base = needsBasePreset(config) ? await loadBasePreset(config.preset) : Aura;
    // Ignore a slow load that finished after the user had already picked something else.
    if (this.config() !== config) return;
    usePreset(buildAppPreset(config, base));
  }

  private applyThemeDOM(config: ThemeConfig) {
    const htmlTag = this.document.documentElement;
    if (!htmlTag) return;

    applyThemeToDocument(htmlTag, effectiveMode(config), activeAppTheme(config));
    htmlTag.setAttribute('dir', config.rtl ? 'rtl' : 'ltr');
    this.primengConfig.ripple.set(config.ripple);
  }
}
