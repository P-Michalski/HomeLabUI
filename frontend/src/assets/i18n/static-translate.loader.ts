import {Injectable} from '@angular/core';
import {
  TranslateLoader,
  TranslationObject
} from '@ngx-translate/core';
import {Observable, of} from 'rxjs';

import en from './en';
import pl from './pl';

const translations: Record<string, TranslationObject> = {
  en,
  pl
};

@Injectable()
export class StaticTranslateLoader implements TranslateLoader {
  getTranslation(language: string): Observable<TranslationObject> {
    return of(translations[language] ?? translations['en']);
  }
}
