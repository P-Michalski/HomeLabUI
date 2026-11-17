import {Injectable} from '@angular/core';
import {
  TranslateLoader,
  TranslationObject
} from '@ngx-translate/core';
import {Observable, of} from 'rxjs';

import en from './en';
import pl from './pl';
import de from './de';
import fr from './fr';
import es from './es';
import it from './it';
import pt from './pt';

const translations: Record<string, TranslationObject> = {
  en,
  pl,
  de,
  fr,
  es,
  it,
  pt
};

@Injectable()
export class StaticTranslateLoader implements TranslateLoader {
  getTranslation(language: string): Observable<TranslationObject> {
    return of(translations[language] ?? translations['en']);
  }
}
