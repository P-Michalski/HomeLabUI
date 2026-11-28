import {Injectable} from '@angular/core';
import {
  TranslateLoader,
  TranslationObject
} from '@ngx-translate/core';
import {from, Observable, of} from 'rxjs';

import en from './en';

/**
 * English is part of the app, as the default and the fallback for missing keys. Every other language is a
 * separate file the browser downloads only when that language is chosen, so the first page does not carry
 * all seven.
 */
const LOADERS: Record<string, () => Promise<{default: TranslationObject}>> = {
  pl: () => import('./pl'),
  de: () => import('./de'),
  fr: () => import('./fr'),
  es: () => import('./es'),
  it: () => import('./it'),
  pt: () => import('./pt'),
};

@Injectable()
export class StaticTranslateLoader implements TranslateLoader {
  getTranslation(language: string): Observable<TranslationObject> {
    const loader = LOADERS[language];
    if (!loader) return of(en);
    return from(loader().then(module => module.default));
  }
}
