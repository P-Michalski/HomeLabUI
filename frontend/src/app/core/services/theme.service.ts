import {effect, inject, Inject, Injectable, signal, untracked} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {DOCUMENT} from '@angular/common';
import {definePreset, usePreset} from '@primeng/themes';
import Aura from '@primeng/themes/aura';
import {CustomTheme, ThemeConfig, ThemeMode, ThemePreset} from '../models/theme/theme.model';
import {AppTheme, AppThemeId, DEFAULT_THEME_ID, findAppTheme} from '../models/theme/app-themes';
import {buildCustomTheme, customThemeFrom, customThemeFromLegacy, DEFAULT_CUSTOM_THEME, normalizeCustomTheme} from '../models/theme/custom-theme';
import {suggestedSurfaces} from '../models/theme/color-utils';
import {findUiStyle} from '../models/theme/ui-styles';
import {applyThemeToDocument} from '../models/theme/theme-css';
import {PrimeNG} from 'primeng/config';
import {AuthService} from './auth/auth.service';
import {UserResponse} from '../models/user/user.model';
import {environment} from '../../../environments/environment';

const STORAGE_KEY = 'app-theme-config';

export const DEFAULT_CONFIG: ThemeConfig = {
  theme: DEFAULT_THEME_ID,
  custom: DEFAULT_CUSTOM_THEME,
  rtl: false,
  ripple: true
};

/** The theme in use: a ready-made one, or the custom theme built from its picked colours. */
export function activeAppTheme(config: ThemeConfig): AppTheme {
  if (config.theme === 'custom') return buildCustomTheme(config.custom);
  return findAppTheme(config.theme) ?? findAppTheme(DEFAULT_THEME_ID)!;
}

export function effectiveMode(config: ThemeConfig): ThemeMode {
  return activeAppTheme(config).mode;
}

function buildThemePreset(theme: AppTheme, basePreset: any = Aura) {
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
  const text = theme.text ? {text: {color: theme.text, hoverColor: theme.text}} : {};
  const radius = findUiStyle(theme.style).radius;
  const scheme = {surface: theme.surface, ...accent, ...text};
  return definePreset(basePreset, {
    ...(radius ? {primitive: {borderRadius: radius}} : {}),
    semantic: {
      primary,
      colorScheme: {
        light: theme.mode === 'light' ? scheme : {surface: theme.surface},
        dark: theme.mode === 'dark' ? scheme : {surface: theme.surface}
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

/** Needs a base other than Aura only for a theme with another preset; see loadBasePreset. */
export function needsBasePreset(config: ThemeConfig): boolean {
  return (activeAppTheme(config).preset ?? 'Aura') !== 'Aura';
}

export function buildAppPreset(config: ThemeConfig, basePreset: any = Aura) {
  return buildThemePreset(activeAppTheme(config), basePreset);
}

/**
 * A complete config from whatever was saved. Configs from before ready-made themes have no `theme`; configs
 * from before custom colours keep a named accent and surface. Both keep their look as the custom theme,
 * unless they never changed the old defaults.
 */
export function normalizeThemeConfig(raw: unknown): ThemeConfig {
  const parsed = (raw && typeof raw === 'object' ? raw : {}) as Partial<ThemeConfig> & {
    mode?: string; preset?: string; accent?: string; surface?: string;
  };
  const legacy = !parsed.custom && (parsed.accent !== undefined || parsed.surface !== undefined || parsed.mode !== undefined);
  const custom = legacy ? customThemeFromLegacy(parsed) : normalizeCustomTheme(parsed.custom);
  let theme = typeof parsed.theme === 'string' ? parsed.theme : undefined;
  if (!theme) {
    const untouched = (parsed.mode ?? 'light') === 'light' && (parsed.preset ?? 'Aura') === 'Aura'
      && (parsed.accent ?? 'emerald') === 'emerald' && (parsed.surface ?? 'slate') === 'slate';
    theme = untouched ? DEFAULT_THEME_ID : 'custom';
  }
  return {
    theme,
    custom,
    rtl: parsed.rtl === true,
    ripple: parsed.ripple !== false
  };
}

/** Reads the theme saved in this browser. */
export function loadThemeConfig(): ThemeConfig {
  if (typeof localStorage === 'undefined') return {...DEFAULT_CONFIG};
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) return {...DEFAULT_CONFIG};
  try {
    return normalizeThemeConfig(JSON.parse(saved));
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
  private presetFrame?: number;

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

  /** Changes the custom theme and switches to it, so every edit shows in the whole app at once. */
  public updateCustom(changes: Partial<CustomTheme>) {
    this.updateState({theme: 'custom', custom: normalizeCustomTheme({...this.config().custom, ...changes})});
  }

  /** Starts the custom theme from a ready-made one. */
  public customizeFrom(themeId: AppThemeId) {
    const theme = findAppTheme(themeId);
    if (theme) this.updateState({theme: 'custom', custom: customThemeFrom(theme)});
  }

  /** Light or dark for the custom theme. The page, card and text colours are suggested again for that mode. */
  public setMode(mode: ThemeMode) {
    const custom = this.config().custom;
    if (custom.mode === mode && this.config().theme === 'custom') return;
    this.updateCustom({mode, ...suggestedSurfaces(custom.tint, mode)});
  }

  public toggleMode() {
    this.setMode(effectiveMode(this.config()) === 'dark' ? 'light' : 'dark');
  }

  public setPreset(preset: ThemePreset) {
    this.updateCustom({preset});
  }

  public toggleRtl() {
    this.updateState({rtl: !this.config().rtl});
  }

  public toggleRipple() {
    this.updateState({ripple: !this.config().ripple});
  }

  public setFullConfig(newConfig: ThemeConfig) {
    this.updateState(normalizeThemeConfig(newConfig));
  }

  private updateState(partialConfig: Partial<ThemeConfig>, saveToAccount = true) {
    const newConfig = {...this.config(), ...partialConfig};
    this.config.set(newConfig);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(newConfig));
    } catch {
      // Private mode or full storage: the theme still applies and is saved on the account.
    }
    if (saveToAccount) this.saveToAccount(newConfig);

    this.applyThemeDOM(newConfig);
    this.schedulePreset(newConfig);
  }

  private adoptAccountTheme(user: UserResponse | null) {
    if (!user) return;
    if (!user.themeConfig) {
      // First sign-in since themes moved to the account: keep what this browser already had.
      this.saveToAccount(this.config());
      return;
    }
    try {
      const saved = normalizeThemeConfig(JSON.parse(user.themeConfig));
      if (JSON.stringify(saved) !== JSON.stringify(this.config())) this.updateState(saved, false);
    } catch {
      console.error('Ignoring an unreadable theme saved on the account.');
    }
  }

  /** Saves shortly after the last change, so dragging a colour picker sends one request. */
  private saveToAccount(config: ThemeConfig) {
    if (!this.auth.currentUser()) return;
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      this.http.put<UserResponse>(`${environment.apiUrl}/users/me/theme`, config).subscribe({
        error: () => console.error('Could not save the theme to the account; it is kept in this browser.')
      });
    }, 600);
  }

  /**
   * Rebuilding PrimeNG's styles takes a moment, and a colour picker reports every step of a drag, so the
   * preset is rebuilt at most once a frame. The colour variables above apply at once.
   */
  private schedulePreset(config: ThemeConfig) {
    const view = this.document.defaultView;
    if (!view?.requestAnimationFrame) {
      void this.applyPreset(config);
      return;
    }
    if (this.presetFrame !== undefined) view.cancelAnimationFrame(this.presetFrame);
    this.presetFrame = view.requestAnimationFrame(() => {
      this.presetFrame = undefined;
      void this.applyPreset(this.config());
    });
  }

  private async applyPreset(config: ThemeConfig) {
    const base = needsBasePreset(config) ? await loadBasePreset(activeAppTheme(config).preset!) : Aura;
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
