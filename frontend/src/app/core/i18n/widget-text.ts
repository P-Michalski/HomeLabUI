import {signal} from '@angular/core';
import {WIDGET_TEXT_PL} from '../../../assets/i18n/pl/widget-text';

/**
 * Translates the texts shown inside widgets and in the widget catalogue.
 *
 * Widget content comes from many presenters and dedicated components written in English. Rather than
 * threading translation keys through all of them, the English text itself is the key: whatever a widget
 * renders goes through translateWidgetText, which looks it up in WIDGET_TEXT_PL and, for texts built
 * from numbers ("3 targets", "Checked 11 Nov"), in the rules below. Anything else, such as host names
 * or other data from the services, is shown unchanged.
 */
export const widgetTextLanguage = signal<string>('en');

type Forms = [one: string, few: string, many: string];

/** Polish plural: 1 cel, 2–4 cele (but 12–14 celów), 5+ celów. */
function plural(count: number, [one, few, many]: Forms): string {
  if (count === 1) return one;
  const lastDigit = count % 10;
  const lastTwo = count % 100;
  return lastDigit >= 2 && lastDigit <= 4 && (lastTwo < 12 || lastTwo > 14) ? few : many;
}

const NOUNS: Record<string, Forms> = {
  'PR': ['PR', 'PR-y', 'PR-ów'],
  'container': ['kontener', 'kontenery', 'kontenerów'],
  'feed': ['kanał', 'kanały', 'kanałów'],
  'folder': ['folder', 'foldery', 'folderów'],
  'grab': ['pobranie', 'pobrania', 'pobrań'],
  'indexer': ['indekser', 'indeksery', 'indekserów'],
  'issue': ['zgłoszenie', 'zgłoszenia', 'zgłoszeń'],
  'item': ['element', 'elementy', 'elementów'],
  'library': ['biblioteka', 'biblioteki', 'bibliotek'],
  'message': ['wiadomość', 'wiadomości', 'wiadomości'],
  'model': ['model', 'modele', 'modeli'],
  'path': ['ścieżka', 'ścieżki', 'ścieżek'],
  'query': ['zapytanie', 'zapytania', 'zapytań'],
  'repository': ['repozytorium', 'repozytoria', 'repozytoriów'],
  'resource': ['zasób', 'zasoby', 'zasobów'],
  'router': ['router', 'routery', 'routerów'],
  'rule': ['reguła', 'reguły', 'reguł'],
  'service': ['usługa', 'usługi', 'usług'],
  'song': ['utwór', 'utwory', 'utworów'],
  'target': ['cel', 'cele', 'celów'],
  'torrent': ['torrent', 'torrenty', 'torrentów'],
  'update': ['aktualizacja', 'aktualizacje', 'aktualizacji'],
  'watch': ['obserwacja', 'obserwacje', 'obserwacji'],
  'workflow': ['przepływ', 'przepływy', 'przepływów'],
  'movie': ['film', 'filmy', 'filmów'],
  'artist': ['wykonawca', 'wykonawcy', 'wykonawców'],
  'host': ['host', 'hosty', 'hostów'],
  'user': ['użytkownik', 'użytkownicy', 'użytkowników'],
  'address rule': ['reguła adresu', 'reguły adresu', 'reguł adresu'],
  'core': ['rdzeń', 'rdzenie', 'rdzeni'],
  'comment': ['komentarz', 'komentarze', 'komentarzy'],
  'photo': ['zdjęcie', 'zdjęcia', 'zdjęć'],
  'video': ['film', 'filmy', 'filmów'],
  'error': ['błąd', 'błędy', 'błędów'],
  'day': ['dzień', 'dni', 'dni'],
  'CPU': ['CPU', 'CPU', 'CPU'],
};
const PLURAL_NOUNS: Record<string, string> = {
  'PRs': 'PR', 'containers': 'container', 'feeds': 'feed', 'folders': 'folder', 'grabs': 'grab', 'indexers': 'indexer',
  'issues': 'issue', 'items': 'item', 'libraries': 'library', 'messages': 'message', 'models': 'model', 'paths': 'path',
  'queries': 'query', 'repositories': 'repository', 'resources': 'resource', 'routers': 'router', 'rules': 'rule',
  'services': 'service', 'songs': 'song', 'targets': 'target', 'torrents': 'torrent', 'updates': 'update', 'watches': 'watch',
  'workflows': 'workflow', 'movies': 'movie', 'artists': 'artist', 'hosts': 'host', 'users': 'user', 'address rules': 'address rule',
  'cores': 'core', 'comments': 'comment', 'photos': 'photo', 'videos': 'video', 'errors': 'error', 'days': 'day', 'CPUs': 'CPU',
};

/** "5 running" reads badly with Polish grammar, so these become "działa: 5". */
const STATES: Record<string, string> = {
  'running': 'działa', 'stopped': 'zatrzymane', 'unread': 'nieprzeczytane', 'failed': 'nieudane', 'disabled': 'wyłączone',
  'enabled': 'włączone', 'monitored': 'monitorowane', 'downloading': 'pobiera się', 'missing': 'brakuje', 'private': 'prywatne',
  'down': 'nie działa', 'active today': 'aktywni dziś', 'no password': 'bez hasła', 'active': 'aktywne', 'waiting': 'czeka',
  'updates available': 'dostępne aktualizacje', 'monitored systems': 'monitorowane systemy',
};

const count = (text: string) => Number(text.replace(/[^\d]/g, ''));

/** A rule returns null when it matched the shape but knows no translation, so later rules still get a turn. */
const RULES: [RegExp, (m: RegExpMatchArray) => string | null][] = [
  [/^([\d][\d,.\s]*) (.+)$/, m => {
    const noun = NOUNS[m[2]] ? m[2] : PLURAL_NOUNS[m[2]];
    if (noun) return `${m[1]} ${plural(count(m[1]), NOUNS[noun])}`;
    if (STATES[m[2]]) return `${STATES[m[2]]}: ${m[1]}`;
    if (m[2] === 'days left') return `zostało dni: ${m[1]}`;
    return null;
  }],
  [/^(\d+) of (\d+) queues working$/, m => `pracujące kolejki: ${m[1]} z ${m[2]}`],
  [/^(.+) left$/, m => `zostało ${m[1]}`],
  [/^(.+) to sync$/, m => `do synchronizacji: ${m[1]}`],
  [/^(.+) of the disk used$/, m => `zajęte ${m[1]} dysku`],
  [/^\+(\d+) more$/, m => `+${m[1]} więcej`],
  [/^Average response (.+)$/, m => `Średnia odpowiedź ${m[1]}`],
  [/^Back on in (.+)$/, m => `Włączy się za ${m[1]}`],
  [/^Blocking is (.+)$/, m => `Blokowanie: ${m[1]}`],
  [/^Changed (.+)$/, m => `Zmieniono ${m[1]}`],
  [/^Checked (.+)$/, m => `Sprawdzono ${m[1]}`],
  [/^Ends (.+)$/, m => `Koniec ${m[1]}`],
  [/^Last login: (.+)$/, m => `Ostatnie logowanie: ${m[1]}`],
  [/^Last seen (.+)$/, m => `Ostatnio widziany ${m[1]}`],
  [/^Last (.+)$/, m => `Ostatnio ${m[1]}`],
  [/^Scanned (.+)$/, m => `Skanowano ${m[1]}`],
  [/^Unloads (.+)$/, m => `Zwolni pamięć ${m[1]}`],
  [/^Updated (.+)$/, m => `Zaktualizowano ${m[1]}`],
  [/^Update to (.+)$/, m => `Aktualizuj do ${m[1]}`],
  [/^Version (.+)$/, m => `Wersja ${m[1]}`],
  [/^Read (.+)$/, m => `Odczyt ${m[1]}`],
  [/^Write (.+)$/, m => `Zapis ${m[1]}`],
  [/^This month (.+)$/, m => `W tym miesiącu ${m[1]}`],
  [/^Total length (.+)$/, m => `Łączna długość ${m[1]}`],
  [/^Running (.+)$/, m => `Działa: ${m[1]}`],
  [/^No (.+) added yet$/, () => 'Jeszcze nic nie dodano'],
  [/^(.+) available$/, m => `Dostępna wersja ${m[1]}`],
  [/^(.+) · restart needed$/, m => `${m[1]} · wymaga restartu`],
  [/^(.+) · no limit$/, m => `${m[1]} · bez limitu`],
  [/^(.+) · ratio (.+)$/, m => `${m[1]} · współczynnik ${m[2]}`],
  [/^Restart (.+)\?$/, m => `Uruchomić ponownie ${m[1]}?`],
  [/^Start (.+)\?$/, m => `Uruchomić ${m[1]}?`],
  [/^Stop (.+)\?$/, m => `Zatrzymać ${m[1]}?`],
  [/^Pause (.+)\?$/, m => `Wstrzymać ${m[1]}?`],
  [/^Resume (.+)\?$/, m => `Wznowić ${m[1]}?`],
  [/^Silence (.+) for an hour\?$/, m => `Wyciszyć ${m[1]} na godzinę?`],
  [/^End the silence "(.+)" now\?$/, m => `Zakończyć wyciszenie „${m[1]}” teraz?`],
  // Widget titles such as "Proxmox: Cluster Overview": the service name stays, the widget name is translated.
  [/^([^:]{1,40}): (.+)$/, m => WIDGET_TEXT_PL[m[2]] ? `${m[1]}: ${WIDGET_TEXT_PL[m[2]]}` : null],
  [/^Turn on "(.+)"\?$/, m => `Włączyć „${m[1]}”?`],
  [/^Turn off "(.+)"\?$/, m => `Wyłączyć „${m[1]}”?`],
  [/^Run "(.+)" now\?$/, m => `Uruchomić „${m[1]}” teraz?`],
];

export function translateWidgetText<T>(text: T): T {
  const language = widgetTextLanguage();
  if (typeof text !== 'string' || !text || language !== 'pl') return text;
  const exact = WIDGET_TEXT_PL[text];
  if (exact) return exact as T;
  // Details joined from several parts ("critical · firing · 11 Nov") are translated part by part.
  if (text.includes(' · ')) {
    return text.split(' · ').map(part => translateWidgetText(part)).join(' · ') as T;
  }
  for (const [pattern, to] of RULES) {
    const match = text.match(pattern);
    const translated = match ? to(match) : null;
    if (translated !== null) return translated as T;
  }
  return text;
}
