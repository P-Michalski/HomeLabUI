import {Inject, Injectable, signal} from '@angular/core';
import {DOCUMENT} from '@angular/common';
import {usePreset, definePreset} from '@primeng/themes';
import Aura from '@primeng/themes/aura';
import Lara from '@primeng/themes/lara';
import Nora from '@primeng/themes/nora';
import Material from '@primeng/themes/material';
import {ThemeAccent, ThemeConfig, ThemeMode, ThemePreset, ThemeSurface} from '../models/theme/theme.model';
import {PrimeNG} from 'primeng/config';

export const DEFAULT_CONFIG: ThemeConfig = {
  mode: 'light',
  preset: 'Aura',
  accent: 'emerald',
  surface: 'slate',
  rtl: false,
  ripple: true
};

export function buildAppPreset(config: ThemeConfig) {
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

  let basePreset;
  switch (config.preset) {
    case 'Lara':
      basePreset = Lara;
      break;
    case 'Nora':
      basePreset = Nora;
      break;
    case 'Material':
      basePreset = Material;
      break;
    case 'Aura':
    default:
      basePreset = Aura;
      break;
  }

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

export function getInitialThemePreset() {
  let config = {...DEFAULT_CONFIG};
  if (typeof window !== 'undefined') {
    const saved = localStorage.getItem('app-theme-config');
    if (saved) {
      try {
        config = {...config, ...JSON.parse(saved)};
      } catch (e) {
        console.error('Błąd parsowania motywu:', e);
      }
    }
  }
  return buildAppPreset(config);
}

@Injectable({
  providedIn: 'root'
})
export class ThemeService {
  public config = signal<ThemeConfig>({...DEFAULT_CONFIG});

  constructor(
    @Inject(DOCUMENT) private document: Document,
    private primengConfig: PrimeNG
  ) {
    this.initTheme();
  }

  private initTheme() {
    const savedConfig = localStorage.getItem('app-theme-config');
    if (savedConfig) {
      try {
        const parsed = JSON.parse(savedConfig) as ThemeConfig;
        this.config.set(parsed);
      } catch (error) {
        console.error('Error parsing app theme.', error);
      }
    }
    this.applyThemeDOM(this.config());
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

  private updateState(partialConfig: Partial<ThemeConfig>) {
    const newConfig = {...this.config(), ...partialConfig};
    this.config.set(newConfig);
    localStorage.setItem('app-theme-config', JSON.stringify(newConfig));

    const newPreset = buildAppPreset(newConfig);
    usePreset(newPreset);

    this.applyThemeDOM(newConfig);
  }

  private applyThemeDOM(config: ThemeConfig) {
    const htmlTag = this.document.querySelector('html');
    if (!htmlTag) return;

    if (config.mode === 'dark') {
      htmlTag.classList.add('dark');
    } else {
      htmlTag.classList.remove('dark');
    }

    htmlTag.setAttribute('dir', config.rtl ? 'rtl' : 'ltr');
    this.primengConfig.ripple.set(config.ripple);
  }
}
