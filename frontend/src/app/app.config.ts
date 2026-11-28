import {
  ApplicationConfig, importProvidersFrom,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners
} from '@angular/core';
import {provideRouter} from '@angular/router';

import {routes} from './app.routes';
import {providePrimeNG} from 'primeng/config';
import {provideHttpClient, withInterceptors} from '@angular/common/http';
import {authInterceptor} from './core/interceptors/auth.interceptor';
import {AuthService} from './core/services/auth/auth.service';
import {lastValueFrom} from 'rxjs';
import {MessageService} from 'primeng/api';
import {TranslateLoader, TranslateModule} from '@ngx-translate/core';
import {applyInitialTheme, getInitialThemePreset, ThemeService} from './core/services/theme.service';
import {LanguageService} from './core/services/language.service';
import {StaticTranslateLoader} from '../assets/i18n/static-translate.loader';

applyInitialTheme();

export const appConfig: ApplicationConfig = {
  providers: [
    MessageService,
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideHttpClient(
      withInterceptors([authInterceptor])
    ),
    importProvidersFrom(
      TranslateModule.forRoot({
        defaultLanguage: 'en',
        loader: {
          provide: TranslateLoader,
          useClass: StaticTranslateLoader
        }
      })
    ),
    providePrimeNG({
      theme: {
        preset: getInitialThemePreset(),
        options: {
          darkModeSelector: '.dark',
          cssLayer: {
            name: 'primeng',
            order: 'tailwind-base, primeng, tailwind-utilities'
          }
        }
      }
    }),
    provideAppInitializer(() => {
      // Applies the saved direction and ripple setting on every page, not only on the options page.
      inject(ThemeService);
      // Picks the language before the first page renders, on every page, not only where the picker is, and waits
      // for its texts, which are downloaded separately for every language but English.
      return inject(LanguageService).ready;
    }),
    provideAppInitializer(async () => {
      const authService = inject(AuthService);
      const accessToken = localStorage.getItem('access_token');

      if (accessToken) {
        try {
          if (authService.isTokenExpired(accessToken)) {
            await lastValueFrom(authService.refreshToken());
          }

          await lastValueFrom(authService.fetchCurrentUser());
        } catch (error) {
          console.error('Failed to fetch user data:', error);
          localStorage.removeItem('access_token');
          authService.isAuthenticated.set(false);
          authService.currentUser.set(null);
        }
      }
    })
  ]
};
