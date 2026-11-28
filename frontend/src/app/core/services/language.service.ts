import {effect, inject, Injectable, signal, untracked} from '@angular/core';
import {DOCUMENT} from '@angular/common';
import {TranslateService} from '@ngx-translate/core';
import {AppLanguage} from '../models/app-language.model';
import {lastValueFrom} from 'rxjs';
import {loadWidgetLanguage, widgetTextLanguage} from '../i18n/widget-text';
import {AuthService} from './auth/auth.service';
import {UserService} from './user/user.service';
import {UserResponse} from '../models/user/user.model';

@Injectable({
  providedIn: 'root',
})
export class LanguageService {
  private translate = inject(TranslateService);
  private auth = inject(AuthService);
  private userService = inject(UserService);
  private document = inject(DOCUMENT);

  readonly availableLanguages: AppLanguage[] = [
    {code: 'en', name: 'English', flagUrl: 'https://flagcdn.com/w40/gb.png'},
    {code: 'pl', name: 'Polski', flagUrl: 'https://flagcdn.com/w40/pl.png'},
    {code: 'de', name: 'Deutsch', flagUrl: 'https://flagcdn.com/w40/de.png'},
    {code: 'fr', name: 'Français', flagUrl: 'https://flagcdn.com/w40/fr.png'},
    {code: 'es', name: 'Español', flagUrl: 'https://flagcdn.com/w40/es.png'},
    {code: 'it', name: 'Italiano', flagUrl: 'https://flagcdn.com/w40/it.png'},
    {code: 'pt', name: 'Português', flagUrl: 'https://flagcdn.com/w40/pt.png'}
  ];

  currentLanguage = signal<string>(this.getInitialLanguage());
  /**
   * Resolves once the first language's texts are downloaded (only English is part of the app), so the app can
   * wait for it before the first page and not show a moment of English. Never rejects: a failed download
   * leaves the English texts.
   */
  readonly ready: Promise<void>;

  constructor() {
    this.translate.addLangs(this.availableLanguages.map(lang => lang.code));
    this.translate.setDefaultLang('en');

    this.ready = this.apply(this.currentLanguage());

    // The language is saved on the account (the profile's locale), so it follows the user to every device.
    // Once the user is known, the account's language wins over the one remembered in this browser.
    effect(() => {
      const user = this.auth.currentUser();
      untracked(() => this.adoptAccountLanguage(user));
    });
  }

  setLanguage(languageCode: string) {
    if (!this.isAvailable(languageCode)) return;
    this.apply(languageCode);
    this.saveToAccount(languageCode);
  }

  /** Switches the language; the returned promise resolves when its texts are downloaded and shown. */
  private apply(languageCode: string): Promise<void> {
    const appTexts = lastValueFrom(this.translate.use(languageCode)).then(() => undefined);
    this.currentLanguage.set(languageCode);
    // Widgets switch only once their dictionary is here, and only if no other language was chosen meanwhile.
    const widgetTexts = loadWidgetLanguage(languageCode).then(() => {
      if (this.currentLanguage() === languageCode) widgetTextLanguage.set(languageCode);
    });
    this.document.documentElement.lang = languageCode;
    try {
      localStorage.setItem('app_language', languageCode);
    } catch {
      // Storage can be blocked; the language still applies to this visit.
    }
    return Promise.all([appTexts, widgetTexts]).then(() => undefined, error => {
      console.error(`Could not download the ${languageCode} texts; English is shown instead.`, error);
    });
  }

  private adoptAccountLanguage(user: UserResponse | null) {
    if (!user) return;
    const accountLanguage = user.locale?.slice(0, 2).toLowerCase();
    if (accountLanguage && this.isAvailable(accountLanguage)) {
      if (accountLanguage !== this.currentLanguage()) this.apply(accountLanguage);
    } else {
      // An account without a language takes the one this browser already uses.
      this.saveToAccount(this.currentLanguage());
    }
  }

  /** The profile endpoint replaces every field, so the current profile is sent back with the new locale. */
  private saveToAccount(languageCode: string) {
    const user = this.auth.currentUser();
    if (!user || user.locale === languageCode) return;
    this.userService.updateProfile({
      firstName: user.firstName,
      lastName: user.lastName,
      avatarUrl: user.avatarUrl,
      description: user.description,
      locale: languageCode
    }).subscribe({
      next: updated => this.auth.currentUser.set({...user, ...updated}),
      error: () => console.error('Could not save the language to the account; it is kept in this browser.')
    });
  }

  private isAvailable(code: string): boolean {
    return this.availableLanguages.some(language => language.code === code);
  }

  private getInitialLanguage(): string {
    let savedLanguage: string | null = null;
    try {
      savedLanguage = localStorage.getItem('app_language');
    } catch {
      // Storage can be blocked; fall back to the browser's language.
    }
    if (savedLanguage && this.isAvailable(savedLanguage)) return savedLanguage;

    const browserLanguage = this.translate.getBrowserLang();
    return browserLanguage && this.isAvailable(browserLanguage) ? browserLanguage : 'en';
  }
}
