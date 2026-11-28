import enApp from '../../../assets/i18n/en';
import plApp from '../../../assets/i18n/pl';
import deApp from '../../../assets/i18n/de';
import frApp from '../../../assets/i18n/fr';
import esApp from '../../../assets/i18n/es';
import itApp from '../../../assets/i18n/it';
import ptApp from '../../../assets/i18n/pt';
import {WIDGET_TEXT_PL} from '../../../assets/i18n/pl/widget-text';
import {WIDGET_LANGUAGE_DE} from '../../../assets/i18n/de/widget-text';
import {WIDGET_LANGUAGE_FR} from '../../../assets/i18n/fr/widget-text';
import {WIDGET_LANGUAGE_ES} from '../../../assets/i18n/es/widget-text';
import {WIDGET_LANGUAGE_IT} from '../../../assets/i18n/it/widget-text';
import {WIDGET_LANGUAGE_PT} from '../../../assets/i18n/pt/widget-text';
import {loadWidgetLanguage, localeFor, translateWidgetText, widgetTextLanguage} from './widget-text';
import {StaticTranslateLoader} from '../../../assets/i18n/static-translate.loader';
import {firstValueFrom} from 'rxjs';

/** Every key path of a translation object, such as "APP.MENU.LOGOUT". */
function keys(value: unknown, prefix = ''): string[] {
  if (value === null || typeof value !== 'object') return [prefix];
  return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) => keys(child, prefix ? `${prefix}.${key}` : key)).sort();
}

/** {{name}} placeholders of every text, keyed by its path. */
function placeholders(value: unknown, prefix = ''): Record<string, string> {
  if (typeof value === 'string') return {[prefix]: (value.match(/\{\{\s*\w+\s*\}\}/g) ?? []).sort().join(',')};
  if (value === null || typeof value !== 'object') return {};
  return Object.assign({}, ...Object.entries(value as Record<string, unknown>)
    .map(([key, child]) => placeholders(child, prefix ? `${prefix}.${key}` : key)));
}

const LANGUAGES = {pl: plApp, de: deApp, fr: frApp, es: esApp, it: itApp, pt: ptApp};
const WIDGET_LANGUAGES = {de: WIDGET_LANGUAGE_DE, fr: WIDGET_LANGUAGE_FR, es: WIDGET_LANGUAGE_ES, it: WIDGET_LANGUAGE_IT, pt: WIDGET_LANGUAGE_PT};

describe('Translations', () => {
  beforeAll(() => Promise.all(['pl', 'de', 'fr'].map(loadWidgetLanguage)));
  afterEach(() => widgetTextLanguage.set('en'));

  for (const [code, translation] of Object.entries(LANGUAGES)) {
    it(`${code} has every English key and keeps the placeholders`, () => {
      expect(keys(translation)).toEqual(keys(enApp));
      expect(placeholders(translation)).toEqual(placeholders(enApp));
    });
  }

  for (const [code, language] of Object.entries(WIDGET_LANGUAGES)) {
    it(`${code} translates every widget text Polish does`, () => {
      expect(Object.keys(language.texts).sort()).toEqual(Object.keys(WIDGET_TEXT_PL).sort());
      expect(() => language.rules.forEach(([pattern]) => new RegExp(`^${pattern}$`))).not.toThrow();
    });
  }

  it('translates whole texts, counted nouns, rules and formats', () => {
    widgetTextLanguage.set('de');
    expect(translateWidgetText('Cameras')).toBe('Kameras');
    expect(translateWidgetText('1 container')).toBe('1 Container');
    expect(translateWidgetText('3 disks')).toBe('3 Festplatten');
    expect(translateWidgetText('5 running')).toBe('5 laufen');
    expect(translateWidgetText('Update to 13.3.1')).toBe('Auf 13.3.1 aktualisieren');
    expect(translateWidgetText('Proxmox: Cluster Overview')).toBe('Proxmox: Cluster-Übersicht');
    expect(translateWidgetText('Checked 11 Nov, 09:43')).toBe('Geprüft 11 Nov., 09:43');
    expect(translateWidgetText('12,345 queries')).toBe('12.345 Anfragen');
    expect(translateWidgetText('my-nas.lan')).toBe('my-nas.lan');

    widgetTextLanguage.set('fr');
    expect(translateWidgetText('0 container')).toBe('0 conteneur');
    expect(translateWidgetText('Self-test: Passed')).toBe('Autotest : Réussi');

    widgetTextLanguage.set('pl');
    expect(translateWidgetText('Cameras')).toBe('Kamery');
  });

  it('gives each language its own locale, the same its widget dictionary names', () => {
    expect(['en', 'pl', 'de', 'fr', 'es', 'it', 'pt'].map(localeFor)).toEqual(['en-GB', 'pl-PL', 'de-DE', 'fr-FR', 'es-ES', 'it-IT', 'pt-PT']);
    for (const [code, language] of Object.entries(WIDGET_LANGUAGES)) expect(language.locale).toBe(localeFor(code));
  });

  it('downloads every language but English when it is asked for, and falls back to English', async () => {
    const loader = new StaticTranslateLoader();
    for (const [code, translation] of Object.entries(LANGUAGES)) {
      expect(await firstValueFrom(loader.getTranslation(code))).toBe(translation);
    }
    expect(await firstValueFrom(loader.getTranslation('en'))).toBe(enApp);
    expect(await firstValueFrom(loader.getTranslation('xx'))).toBe(enApp);
  });

  it('leaves widget texts in English for a language whose dictionary is not read', () => {
    widgetTextLanguage.set('xx');
    expect(translateWidgetText('Cameras')).toBe('Cameras');
  });
});
