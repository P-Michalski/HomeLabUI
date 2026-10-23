import {inject, Injectable, signal} from '@angular/core';
import {TranslateService} from '@ngx-translate/core';
import {AppLanguage} from '../models/app-language.model';

@Injectable({
  providedIn: 'root',
})
export class LanguageService {
  private translate = inject(TranslateService);

  readonly availableLanguages: AppLanguage[] = [
    {code: 'en', name: 'English', flagUrl: 'https://flagcdn.com/w40/gb.png'},
    {code: 'pl', name: 'Polski', flagUrl: 'https://flagcdn.com/w40/pl.png'}
  ];

  currentLanguage = signal<string>(this.getInitialLanguage());

  constructor() {
    this.translate.addLangs(this.availableLanguages.map(lang => lang.code));
    this.translate.setDefaultLang('en');

    this.setLanguage(this.currentLanguage());
  }

  setLanguage(languageCode: string) {
    this.translate.use(languageCode);
    this.currentLanguage.set(languageCode);
    localStorage.setItem('app_language', languageCode);
  }

  private getInitialLanguage(): string {
    const savedLanguage = localStorage.getItem('app_language');
    if (savedLanguage && this.availableLanguages.some(l => l.code === savedLanguage)) return savedLanguage;

    const browserLanguage = this.translate.getBrowserLang();
    return browserLanguage && this.availableLanguages.some(l => l.code === browserLanguage) ? browserLanguage : 'en';
  }
}
