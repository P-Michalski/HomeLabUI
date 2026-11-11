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
    expect(document.documentElement.dataset['theme']).toBeUndefined();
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
