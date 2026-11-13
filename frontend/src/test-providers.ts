import {provideTranslateService} from '@ngx-translate/core';
import {provideRouter} from '@angular/router';
import {provideHttpClient} from '@angular/common/http';
import {provideHttpClientTesting} from '@angular/common/http/testing';
import {ConfirmationService, MessageService} from 'primeng/api';
import {providePrimeNG} from 'primeng/config';
import Aura from '@primeng/themes/aura';

// jsdom has no matchMedia; the dashboard asks it whether the screen is narrow.
if (typeof window !== 'undefined' && !window.matchMedia) {
  window.matchMedia = (query: string) => ({
    matches: false, media: query, onchange: null,
    addEventListener: () => undefined, removeEventListener: () => undefined,
    addListener: () => undefined, removeListener: () => undefined, dispatchEvent: () => false,
  }) as MediaQueryList;
}

// Nor ResizeObserver, which the dashboard grid and fitted widgets use to follow their size.
if (typeof window !== 'undefined' && !('ResizeObserver' in window)) {
  (window as unknown as {ResizeObserver: unknown}).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

// Providers every unit test gets, matching what app.config.ts provides in the app:
// - TranslateService: without a loader the pipe shows the keys, which is fine for tests;
// - a router that accepts any URL, for components that read the URL or navigate;
// - HttpClient backed by the testing backend, so no test reaches a real server;
// - PrimeNG with the app's theme preset (without it, PrimeNG components sometimes find no theme and fail),
//   and its toast and confirm services.
const testProviders = [
  provideTranslateService({fallbackLang: 'en'}),
  // Any URL matches an empty page, e.g. /login after a failed session check.
  provideRouter([{path: '**', children: []}]),
  provideHttpClient(),
  provideHttpClientTesting(),
  providePrimeNG({theme: {preset: Aura, options: {darkModeSelector: '.dark'}}}),
  MessageService,
  ConfirmationService,
];

export default testProviders;
