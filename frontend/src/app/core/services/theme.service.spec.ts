import {TestBed} from '@angular/core/testing';

import {effectiveMode, loadThemeConfig, ThemeService} from './theme.service';

describe('ThemeService', () => {
  let service: ThemeService;

  beforeEach(() => {
    localStorage.removeItem('app-theme-config');
    TestBed.configureTestingModule({});
    service = TestBed.inject(ThemeService);
  });

  afterEach(() => localStorage.removeItem('app-theme-config'));

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('saves the picked theme and applies its mode', () => {
    service.setTheme('forest');
    expect(JSON.parse(localStorage.getItem('app-theme-config')!).theme).toBe('forest');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.dataset['theme']).toBe('forest');

    service.setTheme('custom');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(document.documentElement.dataset['theme']).toBeUndefined();
  });
});

describe('loadThemeConfig', () => {
  afterEach(() => localStorage.removeItem('app-theme-config'));

  it('starts on the default theme', () => {
    localStorage.removeItem('app-theme-config');
    expect(loadThemeConfig().theme).toBe('default');
  });

  it('keeps colours saved before themes existed as the custom theme', () => {
    localStorage.setItem('app-theme-config', JSON.stringify({mode: 'dark', preset: 'Aura', accent: 'rose', surface: 'zinc'}));
    const config = loadThemeConfig();
    expect(config.theme).toBe('custom');
    expect(effectiveMode(config)).toBe('dark');
  });

  it('treats an untouched old config as the default theme', () => {
    localStorage.setItem('app-theme-config', JSON.stringify({mode: 'light', preset: 'Aura', accent: 'emerald', surface: 'slate'}));
    expect(loadThemeConfig().theme).toBe('default');
  });

  it('falls back to the default theme for an unknown name', () => {
    localStorage.setItem('app-theme-config', JSON.stringify({theme: 'retired-theme'}));
    expect(effectiveMode(loadThemeConfig())).toBe('light');
  });
});
