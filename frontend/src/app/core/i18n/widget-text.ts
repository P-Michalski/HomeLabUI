import {signal} from '@angular/core';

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

/**
 * The Polish dictionary, read with loadWidgetLanguage('pl'). The dictionaries are large, so each language is a
 * separate file the browser downloads only when that language is chosen; English needs none.
 */
let WIDGET_TEXT_PL: Record<string, string> = {};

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
  'device': ['urządzenie', 'urządzenia', 'urządzeń'],
  'port': ['port', 'porty', 'portów'],
  'test': ['test', 'testy', 'testów'],
  'disk': ['dysk', 'dyski', 'dysków'],
  'snapshot': ['snapshot', 'snapshoty', 'snapshotów'],
  'group': ['grupa', 'grupy', 'grup'],
  'client': ['klient', 'klienci', 'klientów'],
  'computer': ['komputer', 'komputery', 'komputerów'],
  'cloud sandbox': ['piaskownica w chmurze', 'piaskownice w chmurze', 'piaskownic w chmurze'],
  'file': ['plik', 'pliki', 'plików'],
  'changed file': ['zmieniony plik', 'zmienione pliki', 'zmienionych plików'],
  'turn': ['tura', 'tury', 'tur'],
};
const PLURAL_NOUNS: Record<string, string> = {
  'PRs': 'PR', 'containers': 'container', 'feeds': 'feed', 'folders': 'folder', 'grabs': 'grab', 'indexers': 'indexer',
  'issues': 'issue', 'items': 'item', 'libraries': 'library', 'messages': 'message', 'models': 'model', 'paths': 'path',
  'queries': 'query', 'repositories': 'repository', 'resources': 'resource', 'routers': 'router', 'rules': 'rule',
  'services': 'service', 'songs': 'song', 'targets': 'target', 'torrents': 'torrent', 'updates': 'update', 'watches': 'watch',
  'workflows': 'workflow', 'movies': 'movie', 'artists': 'artist', 'hosts': 'host', 'users': 'user', 'address rules': 'address rule',
  'cores': 'core', 'comments': 'comment', 'photos': 'photo', 'videos': 'video', 'errors': 'error', 'days': 'day', 'CPUs': 'CPU',
  'devices': 'device', 'ports': 'port', 'tests': 'test', 'disks': 'disk', 'snapshots': 'snapshot', 'groups': 'group', 'clients': 'client',
  'computers': 'computer', 'cloud sandboxes': 'cloud sandbox', 'files': 'file', 'changed files': 'changed file', 'turns': 'turn',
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
  // Proxmox, TrueNAS and AdGuard Home
  [/^([\d.]+)% used$/, m => `zajęte ${m[1]}%`],
  [/^([\d.]+)% frag$/, m => `fragmentacja ${m[1]}%`],
  [/^([\d.]+)% life$/, m => `żywotność ${m[1]}%`],
  [/^([\d.]+)% of (\d+)$/, m => `${m[1]}% z ${m[2]}`],
  [/^up ((?:\d+[dhm] ?)+)$/, m => `działa ${m[1]}`],
  [/^((?:\d+[dhm] ?)+) ago$/, m => `${m[1]} temu`],
  [/^(VM|Container) (\d+) on (.+)$/, m => `${WIDGET_TEXT_PL[m[1]] ?? m[1]} ${m[2]} na ${m[3]}`],
  [/^(\d+) threads$/, m => `wątki: ${m[1]}`],
  [/^of ([\d.]+ [KMGT]iB)$/, m => `z ${m[1]}`],
  [/^(.+) out, since start$/, m => `wysłane ${m[1]} od startu`],
  [/^(.+) written, since start$/, m => `zapisane ${m[1]} od startu`],
  [/^([\d.]+ [KMGT]?i?B) used$/, m => `zajęte ${m[1]}`],
  [/^([\d.]+ [KMGT]?i?B) free$/, m => `wolne ${m[1]}`],
  [/^(\d+) from Proxmox$/, m => `z Proxmoxa: ${m[1]}`],
  [/^Gateway (.+)$/, m => `Brama ${m[1]}`],
  [/^Highest in the last week: (.+)$/, m => `Najwyższa w ostatnim tygodniu: ${m[1]}`],
  [/^(Start|Shut down|Force stop|Reboot) failed for (.+)\. Check that the API token has the VM\.PowerMgmt permission\.$/, m => `Nie udało się: ${WIDGET_TEXT_PL[m[1]] ?? m[1]} (${m[2]}). Sprawdź, czy token API ma uprawnienie VM.PowerMgmt.`],
  // Google Antigravity
  [/^Used (\d{2} [A-Z][a-z]{2}, \d{2}:\d{2})$/, m => `Używane ${m[1]}`],
  [/^Created (\d{2} [A-Z][a-z]{2}, \d{2}:\d{2})$/, m => `Utworzone ${m[1]}`],
  [/^Stop the agent working on (.+)\?$/, m => `Zatrzymać agenta pracującego nad ${m[1]}?`],
  [/^Accept the work on (.+)\?$/, m => `Zaakceptować pracę nad ${m[1]}?`],
  [/^Reject the work on (.+)\?$/, m => `Odrzucić pracę nad ${m[1]}?`],
  [/^Remove (.+)\? Its cloud sandbox and the files in it are deleted\.$/, m => `Usunąć ${m[1]}? Jego piaskownica w chmurze i pliki w niej zostaną usunięte.`],
  [/^Remove (.+) from the list\? The files on the computer stay\.$/, m => `Usunąć ${m[1]} z listy? Pliki na komputerze zostaną.`],
  [/^Disconnect (.+)\? Its key stops working and local tasks cannot use it any more\.$/, m => `Odłączyć ${m[1]}? Jego klucz przestanie działać i zadania lokalne nie będą mogły go używać.`],
  [/^Delete the sandbox of (.+)\? Its files are gone afterwards\.$/, m => `Usunąć piaskownicę zadania ${m[1]}? Jej pliki znikną.`],
  [/^(\d+) of (\d+) queues working$/, m => `pracujące kolejki: ${m[1]} z ${m[2]}`],
  [/^(\d+) of (\d+) up$/, m => `działa: ${m[1]} z ${m[2]}`],
  [/^(\d+)% battery$/, m => `bateria ${m[1]}%`],
  [/^(\d+)% load$/, m => `obciążenie ${m[1]}%`],
  [/^(\d+) UPS$/, m => `zasilacze: ${m[1]}`],
  [/^Every (.+)$/, m => `Co ${m[1]}`],
  [/^(.+) will be full in about (\d+) days$/, m => `${m[1]} zapełni się za około ${m[2]} dni`],
  [/^Lasted (\d+) min$/, m => `Trwał ${m[1]} min`],
  [/^Lasted (\d+) h (\d+) min$/, m => `Trwał ${m[1]} h ${m[2]} min`],
  [/^Lasted (\d+) days$/, m => `Trwał ${m[1]} dni`],
  [/^(\d+) packages$/, m => `pakiety: ${m[1]}`],
  [/^(\d+) Proxmox packages$/, m => `pakiety Proxmoxa: ${m[1]}`],
  [/^Cannot reach (.+)\.$/, m => `Brak połączenia z ${m[1]}.`],
  [/^Failed \(exit (\d+)\)$/, m => `Błąd (kod ${m[1]})`],
  [/^(\d+)\/(\d+) running$/, m => `działa ${m[1]}/${m[2]}`],
  [/^(\d+) of (\d+) running$/, m => `działa: ${m[1]} z ${m[2]}`],
  [/^(\d+) security$/, m => `w tym bezpieczeństwa: ${m[1]}`],
  [/^(\d+) packages to update$/, m => `pakiety do aktualizacji: ${m[1]}`],
  [/^(\d+) CVEs$/, m => `CVE: ${m[1]}`],
  [/^(\d+) without a fix yet$/, m => `bez poprawki: ${m[1]}`],
  [/^Packages of (.+) are not checked$/, m => `Pakiety systemu ${m[1]} nie są sprawdzane`],
  [/^Last scrub (.+)$/, m => `Ostatni scrub ${m[1]}`],
  [/^Last resilver (.+)$/, m => `Ostatni resilver ${m[1]}`],
  [/^(\d+)\/(\d+)\/(\d+) errors$/, m => `błędy: ${m[1]}/${m[2]}/${m[3]}`],
  [/^(\d+) reallocated sectors$/, m => `realokowane sektory: ${m[1]}`],
  [/^(\d+) pending sectors$/, m => `oczekujące sektory: ${m[1]}`],
  [/^(\d+) uncorrectable errors$/, m => `nienaprawialne błędy: ${m[1]}`],
  [/^(\d+) media errors$/, m => `błędy nośnika: ${m[1]}`],
  [/^(\d+)% of its rated life used$/, m => `zużyto ${m[1]}% przewidzianej żywotności`],
  [/^Serial (.+)$/, m => `Numer seryjny ${m[1]}`],
  [/^Powered on (\d+) days$/, m => `Włączony przez ${m[1]} dni`],
  [/^(\d+) applications$/, m => `aplikacje: ${m[1]}`],
  [/^(\d+) providers$/, m => `dostawcy: ${m[1]}`],
  [/^(\d+) of (\d+) firing$/, m => `aktywne: ${m[1]} z ${m[2]}`],
  [/^(\d+) dashboards$/, m => `dashboardy: ${m[1]}`],
  [/^Detecting (.+)\/s$/, m => `Wykrywanie ${m[1]}/s`],
  [/^(\d+) reconnects in the last hour$/, m => `ponowne połączenia w ostatniej godzinie: ${m[1]}`],
  [/^(\d+) retained$/, m => `zachowane: ${m[1]}`],
  [/^Key expires (.+)$/, m => `Klucz wygasa ${m[1]}`],
  [/^Seen (.+)$/, m => `Widziany ${m[1]}`],
  [/^Disable (.+)\? It will not be able to connect\.$/, m => `Wyłączyć ${m[1]}? Nie będzie mógł się połączyć.`],
  [/^Enable (.+)\?$/, m => `Włączyć ${m[1]}?`],
  [/^(\d+) retained topics$/, m => `tematy z zachowaną wiadomością: ${m[1]}`],
  [/^Binary, (.+)$/, m => `Dane binarne, ${m[1]}`],
  [/^Last active (.+)$/, m => `Ostatnio aktywny ${m[1]}`],
  [/^(.+) \(outdated\)$/, m => `${m[1]} (nieaktualna)`],
  [/^Restart (.+)\?$/, m => `Uruchomić ponownie ${m[1]}?`],
  [/^Last seen (.+)$/, m => `Ostatnio widziany ${m[1]}`],
  [/^(\d+) in the inbox$/, m => `w skrzynce: ${m[1]}`],
  [/^(\d+) movies$/, m => `filmy: ${m[1]}`],
  [/^(\d+) series$/, m => `seriale: ${m[1]}`],
  [/^Seasons (.+)$/, m => `Sezony ${m[1]}`],
  [/^Season (.+)$/, m => `Sezon ${m[1]}`],
  [/^Movie, 4K$/, () => 'Film, 4K'],
  [/^Take (.+) out of the inbox\?$/, m => `Wyjąć ${m[1]} ze skrzynki?`],
  [/^Dismiss (.+) from the list\?$/, m => `Usunąć ${m[1]} z listy?`],
  [/^Approve (.+)\?$/, m => `Zatwierdzić ${m[1]}?`],
  [/^Decline (.+)\?$/, m => `Odrzucić ${m[1]}?`],
  [/^Added (\d.+)$/, m => `Dodano ${m[1]}`],
  [/^Self-test: (.+)$/, m => `Autotest: ${WIDGET_TEXT_PL[m[1]] ?? m[1]}`],
  [/^Last ping (.+)$/, m => `Ostatni ping ${m[1]}`],
  [/^Next ping (.+)$/, m => `Następny ping ${m[1]}`],
  [/^Pause (.+)\? It will not alert until it is resumed or pinged\.$/, m => `Wstrzymać ${m[1]}? Nie wyśle alertu, dopóki nie zostanie wznowione lub nie dostanie pingu.`],
  [/^Resume (.+)\?$/, m => `Wznowić ${m[1]}?`],
  [/^(\d+) of (\d+) online$/, m => `włączone: ${m[1]} z ${m[2]}`],
  [/^(\d+) of (\d+) healthy$/, m => `sprawne: ${m[1]} z ${m[2]}`],
  [/^Raw (.+)$/, m => `Surowa ${m[1]}`],
  [/^Garbage collection (.+)$/, m => `Czyszczenie ${m[1]}`],
  [/^Full around (.+)$/, m => `Zapełni się około ${m[1]}`],
  [/^(\d+) on WiFi$/, m => `przez WiFi: ${m[1]}`],
  [/^(\d+) disconnected$/, m => `rozłączone: ${m[1]}`],
  [/^Firmware (.+)$/, m => `Firmware ${m[1]}`],
  [/^(.+) used at most$/, m => `najwyżej ${m[1]} zajęte`],
  [/^Start garbage collection on (.+)\?$/, m => `Uruchomić czyszczenie na ${m[1]}?`],
  [/^Verify all backups on (.+)\?$/, m => `Zweryfikować wszystkie kopie na ${m[1]}?`],
  [/^(\d+)\/(\d+) ports$/, m => `porty: ${m[1]}/${m[2]}`],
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
  [/^Expires (\d{4}-\d{2}-\d{2})$/, m => `Wygasa ${m[1]}`],
  [/^Expired (\d{4}-\d{2}-\d{2})$/, m => `Wygasł ${m[1]}`],
  [/^Due (\d{4}-\d{2}-\d{2})$/, m => `Termin ${m[1]}`],
  [/^(\d+) locations$/, m => `miejsca: ${m[1]}`],
  [/^(\d+) with warranty$/, m => `z gwarancją: ${m[1]}`],
  [/^In (\d+) days$/, m => `Za ${m[1]} dni`],
  [/^(\d+) days ago$/, m => `${m[1]} dni temu`],
  [/^Bought (.+)$/, m => `Kupiony ${m[1]}`],
  [/^(\d+) down$/, m => `niedostępne: ${m[1]}`],
  [/^(\d+) events$/, m => `zdarzenia: ${m[1]}`],
  [/^(\d+) failed$/, m => `nieudane: ${m[1]}`],
  [/^(\d+) paused$/, m => `wstrzymane: ${m[1]}`],
  [/^Disk (.+)$/, m => `Dysk ${m[1]}`],
  [/^For (\d+) min$/, m => `Przez ${m[1]} min`],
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
  [/^Wake (.+)\?$/, m => `Wybudzić ${m[1]}?`],
  [/^Shut down (.+)\?$/, m => `Wyłączyć ${m[1]}?`],
  [/^Reboot (.+)\?$/, m => `Uruchomić ponownie ${m[1]}?`],
  [/^Put (.+) to sleep\?$/, m => `Uśpić ${m[1]}?`],
  [/^(.+) (open|closed)$/, m => `${m[1]} ${m[2] === 'open' ? 'otwarty' : 'zamknięty'}`],
];

type Rule = [RegExp, (m: RegExpMatchArray) => string | null];

/**
 * A language other than Polish, described as data. Polish has its own rules above because of its three
 * plural forms and the "działa: 5" word order; the other languages fit this simpler shape.
 */
export interface WidgetLanguage {
  /** Used for dates and numbers that pages format themselves. */
  locale: string;
  /** English text → translation, for whole texts. */
  texts: Record<string, string>;
  /**
   * Texts built from numbers or names: an English regular expression (without ^ and $) → a template.
   * $1, $2 are the captured parts as they are; {1}, {2} are the captured parts translated with texts.
   */
  rules: [string, string][];
  /** "5 containers": singular and plural of each counted noun, keyed by the English singular. */
  nouns: Record<string, [one: string, other: string]>;
  /** "5 running": a template with $n for the number. */
  states: Record<string, string>;
  /** French also uses the singular for 0. */
  singularZero?: boolean;
  /** Short month names for "11 Nov, 09:43". */
  months: Record<string, string>;
  /** Thousands separator for "12,345". */
  thousands: string;
}

/** The data-described languages read so far, by code. */
const LANGUAGES: Record<string, WidgetLanguage> = {};

const LOADERS: Record<string, () => Promise<void>> = {
  pl: () => import('../../../assets/i18n/pl/widget-text').then(m => { WIDGET_TEXT_PL = m.WIDGET_TEXT_PL; }),
  de: () => import('../../../assets/i18n/de/widget-text').then(m => { LANGUAGES['de'] = m.WIDGET_LANGUAGE_DE; }),
  fr: () => import('../../../assets/i18n/fr/widget-text').then(m => { LANGUAGES['fr'] = m.WIDGET_LANGUAGE_FR; }),
  es: () => import('../../../assets/i18n/es/widget-text').then(m => { LANGUAGES['es'] = m.WIDGET_LANGUAGE_ES; }),
  it: () => import('../../../assets/i18n/it/widget-text').then(m => { LANGUAGES['it'] = m.WIDGET_LANGUAGE_IT; }),
  pt: () => import('../../../assets/i18n/pt/widget-text').then(m => { LANGUAGES['pt'] = m.WIDGET_LANGUAGE_PT; }),
};
const loading = new Map<string, Promise<void>>();

/**
 * Downloads a language's widget dictionary once; English and unknown codes resolve at once. Set
 * widgetTextLanguage only after it resolves, so widgets switch language in one step instead of half-translated.
 */
export function loadWidgetLanguage(code: string): Promise<void> {
  const loader = LOADERS[code];
  if (!loader) return Promise.resolve();
  let promise = loading.get(code);
  if (!promise) {
    promise = loader().catch(error => {
      // A failed download (for example while offline) can be tried again on the next switch.
      loading.delete(code);
      throw error;
    });
    loading.set(code, promise);
  }
  return promise;
}

/** Locales by language code; kept here, not in the dictionaries, so pages can format before one is read. */
const LOCALES: Record<string, string> = {pl: 'pl-PL', de: 'de-DE', fr: 'fr-FR', es: 'es-ES', it: 'it-IT', pt: 'pt-PT'};

/** The rules of a data-described language, compiled once. */
const compiled = new Map<string, Rule[]>();

function rulesOf(code: string, language: WidgetLanguage): Rule[] {
  let rules = compiled.get(code);
  if (rules) return rules;
  const fill = (template: string, m: RegExpMatchArray) => template
    .replace(/\{(\d)\}/g, (_, i) => language.texts[m[Number(i)]] ?? m[Number(i)])
    .replace(/\$(\d)/g, (_, i) => m[Number(i)]);
  rules = [
    [/^([\d][\d,.\s]*) (.+)$/, m => {
      const noun = language.nouns[m[2]] ? m[2] : PLURAL_NOUNS[m[2]];
      const forms = noun ? language.nouns[noun] : undefined;
      if (forms) {
        const n = count(m[1]);
        return `${m[1]} ${n === 1 || (language.singularZero && n === 0) ? forms[0] : forms[1]}`;
      }
      return language.states[m[2]] ? language.states[m[2]].replace('$n', m[1]) : null;
    }],
    ...language.rules.map(([pattern, template]): Rule => [new RegExp(`^${pattern}$`), m => fill(template, m)]),
    // Widget titles such as "Proxmox: Cluster Overview": the service name stays, the widget name is translated.
    [/^([^:]{1,40}): (.+)$/, m => language.texts[m[2]] ? `${m[1]}: ${language.texts[m[2]]}` : null],
  ];
  compiled.set(code, rules);
  return rules;
}

/** The whole-text dictionary of the current language; empty for English. */
export function widgetTexts(): Record<string, string> {
  const language = widgetTextLanguage();
  return language === 'pl' ? WIDGET_TEXT_PL : LANGUAGES[language]?.texts ?? {};
}

export function translateWidgetText<T>(text: T): T {
  const code = widgetTextLanguage();
  if (typeof text !== 'string' || !text || code === 'en') return text;
  const language = LANGUAGES[code];
  if (code !== 'pl' && !language) return text;
  const exact = widgetTexts()[text];
  if (exact) return exact as T;
  // Details joined from several parts ("critical · firing · 11 Nov") are translated part by part.
  if (text.includes(' · ')) {
    return text.split(' · ').map(part => translateWidgetText(part)).join(' · ') as T;
  }
  for (const [pattern, to] of code === 'pl' ? RULES : rulesOf(code, language)) {
    const match = text.match(pattern);
    const translated = match ? to(match) : null;
    if (translated !== null) return localizeFormats(translated) as T;
  }
  return localizeFormats(text) as T;
}

const MONTHS_PL: Record<string, string> = {
  Jan: 'sty', Feb: 'lut', Mar: 'mar', Apr: 'kwi', May: 'maj', Jun: 'cze',
  Jul: 'lip', Aug: 'sie', Sep: 'wrz', Sept: 'wrz', Oct: 'paź', Nov: 'lis', Dec: 'gru',
};

/**
 * Widgets format dates and numbers the British way ("11 Nov, 09:43", "12,345"). In Polish the month
 * becomes "11 lis, 09:43" and thousands are grouped with a space ("12 345"); other languages bring their own
 * month names and separator. Version numbers, addresses and other dotted values are left alone.
 */
function localizeFormats(text: string): string {
  const language = LANGUAGES[widgetTextLanguage()];
  const months = language?.months ?? MONTHS_PL;
  const thousands = language?.thousands ?? ' ';
  return text
    .replace(/\b(\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\b/g, (_, day, month) => `${day} ${months[month] ?? month}`)
    .replace(/(^|[^\d.,])(\d{1,3}(?:,\d{3})+)(?![\d.,])/g, (_, before, number) => `${before}${number.replace(/,/g, thousands)}`);
}

/** The locale for a language code: pages and widgets format their own dates and numbers with it. */
export function localeFor(code: string): string {
  return LOCALES[code] ?? 'en-GB';
}

/** The locale widgets format their own dates and numbers with. */
export function widgetLocale(): string {
  return localeFor(widgetTextLanguage());
}

/** "11 Nov, 09:43" or "11 lis, 09:43", for chart axes and lists that build their own labels. */
export function widgetDateTime(epochSeconds: number): string {
  return new Date(epochSeconds * 1000).toLocaleString(widgetLocale(), {day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'});
}
