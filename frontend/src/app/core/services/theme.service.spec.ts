import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {provideRouter} from '@angular/router';
import {AuthService} from './auth/auth.service';
import {UserResponse} from '../models/user/user.model';

import {effectiveMode, loadThemeConfig, ThemeService} from './theme.service';

describe('ThemeService', () => {
  let service: ThemeService;

  beforeEach(() => {
    localStorage.removeItem('app-theme-config');
    TestBed.configureTestingModule({providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]});
    service = TestBed.inject(ThemeService);
  });

  afterEach(() => {
    vi.useRealTimers();
    localStorage.removeItem('app-theme-config');
  });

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
    expect(document.documentElement.dataset['theme']).toBe('custom');
  });

  it('applies custom colours, shape and background to the whole page at once', () => {
    service.updateCustom({accent: '#ff00aa', page: '#101010', card: '#202020', text: '#eeeeee', mode: 'dark',
      style: 'brutal', background: 'pattern:bones', patternOpacity: 30});
    const root = document.documentElement;
    expect(service.config().theme).toBe('custom');
    expect(root.classList.contains('dark')).toBe(true);
    expect(root.dataset['uiStyle']).toBe('brutal');
    expect(root.dataset['bg']).toBe('pattern');
    expect(root.style.getPropertyValue('--hl-card')).toBe('32 32 32');
    expect(root.style.getPropertyValue('--hl-gray-100')).toBe('16 16 16');
    expect(root.style.getPropertyValue('--hl-bg-image')).toContain('pattern-bones.png');
    expect(root.style.getPropertyValue('--hl-bg-opacity')).toBe('0.3');

    service.updateCustom({background: null});
    expect(root.dataset['bg']).toBeUndefined();
    expect(root.style.getPropertyValue('--hl-bg-image')).toBe('');
  });

  it('suggests page, card and text colours when the custom mode changes', () => {
    service.setMode('dark');
    const custom = service.config().custom;
    expect(custom.mode).toBe('dark');
    expect(custom.card).not.toBe('#ffffff');
    service.setMode('light');
    expect(service.config().custom.card).toBe('#ffffff');
  });

  it('starts the custom theme from a ready-made one', () => {
    service.customizeFrom('husky');
    const custom = service.config().custom;
    expect(service.config().theme).toBe('custom');
    expect(custom.mode).toBe('dark');
    expect(custom.page).toBe('#111a24');
    expect(custom.text).toBe('#e6eef7');
    expect(custom.background).toBe('pattern:dog-faces');
  });

  it('takes the theme saved on the account when the user signs in, and saves changes back', () => {
    vi.useFakeTimers();
    const http = TestBed.inject(HttpTestingController);
    const auth = TestBed.inject(AuthService);
    auth.currentUser.set({username: 'admin', themeConfig: JSON.stringify({theme: 'neon'})} as UserResponse);
    TestBed.tick();
    expect(service.config().theme).toBe('neon');
    expect(document.documentElement.dataset['theme']).toBe('neon');
    http.expectNone(r => r.url.endsWith('/users/me/theme'));

    service.setTheme('sand');
    service.setTheme('moss');
    vi.advanceTimersByTime(700);
    const saved = http.expectOne(r => r.url.endsWith('/users/me/theme'));
    expect(saved.request.method).toBe('PUT');
    expect(saved.request.body.theme).toBe('moss');
    http.verify();
  });

  it('copies the browser theme to an account that has none yet', () => {
    vi.useFakeTimers();
    const http = TestBed.inject(HttpTestingController);
    service.setTheme('forest');
    TestBed.inject(AuthService).currentUser.set({username: 'admin', themeConfig: null} as UserResponse);
    TestBed.tick();
    vi.advanceTimersByTime(700);
    expect(http.expectOne(r => r.url.endsWith('/users/me/theme')).request.body.theme).toBe('forest');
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
    expect(config.custom.accent).toBe('#f43f5e');
  });

  it('turns a named accent of an old custom theme into its colour', () => {
    localStorage.setItem('app-theme-config', JSON.stringify({theme: 'custom', mode: 'light', preset: 'Lara', accent: 'sky', surface: 'stone'}));
    const config = loadThemeConfig();
    expect(config.custom.accent).toBe('#0ea5e9');
    expect(config.custom.preset).toBe('Lara');
    expect(config.custom.mode).toBe('light');
  });

  it('repairs broken custom values', () => {
    localStorage.setItem('app-theme-config', JSON.stringify({theme: 'custom', custom: {accent: 'red', style: 'wobbly', background: 'image:nope', patternOpacity: 900}}));
    const custom = loadThemeConfig().custom;
    expect(custom.accent).toBe('#10b981');
    expect(custom.style).toBe('smooth');
    expect(custom.background).toBeNull();
    expect(custom.patternOpacity).toBe(100);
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
