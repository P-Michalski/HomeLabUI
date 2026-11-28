/**
 * Matching for the command palette. Pure functions, tested on their own: a query is split into words, and every
 * word has to be found in the item's name or in its keywords (other names, synonyms, the service it belongs to).
 * Matches in the name count more than matches in the keywords, and the start of a word more than its middle.
 */

export type CommandGroup = 'action' | 'command' | 'board' | 'widget' | 'integration' | 'machine' | 'page';

export interface CommandItem {
  /** Stable across openings, so the recent list can remember it. */
  id: string;
  group: CommandGroup;
  label: string;
  /** Shown under the label: where the item lives (board, service, machine). */
  detail?: string;
  /** A PrimeIcons class without the "pi " prefix, such as "pi-server". */
  icon: string;
  /** Other words the item is found by: synonyms, its English name, the service, IP addresses. */
  keywords?: string[];
  /** For quick actions: the question asked before running it. Commands without it run at once. */
  confirm?: string;
  danger?: boolean;
  run: () => void | Promise<unknown>;
}

export interface ScoredItem {
  item: CommandItem;
  score: number;
}

/** Lower case, without accents ("Włącz" → "wlacz"), so Polish and other words match typed without diacritics. */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ł/g, 'l')
    .replace(/Ł/g, 'l')
    .toLowerCase()
    .trim();
}

function words(text: string): string[] {
  return normalize(text).split(/[\s\-_./:·,()]+/).filter(Boolean);
}

/** True when the letters of `needle` appear in `haystack` in order ("jlf" in "jellyfin"). */
function isSubsequence(needle: string, haystack: string): boolean {
  let at = 0;
  for (const char of haystack) {
    if (char === needle[at]) at++;
    if (at === needle.length) return true;
  }
  return false;
}

/** How well one query word fits one text; 0 when it does not. */
function wordScore(term: string, text: string, textWords: string[]): number {
  if (!text) return 0;
  if (text === term) return 100;
  if (textWords.some(word => word === term)) return 90;
  if (text.startsWith(term)) return 80;
  if (textWords.some(word => word.startsWith(term))) return 70;
  if (text.includes(term)) return 45;
  // Initials: "ps" finds "Problem log" only through the subsequence below, "ul" finds "Uptime log".
  if (term.length >= 2 && textWords.map(word => word[0]).join('').startsWith(term)) return 40;
  if (term.length >= 3 && isSubsequence(term, text.replace(/\s+/g, ''))) return 15;
  return 0;
}

/** The item's score for the query, or 0 when some word of the query is found nowhere. */
export function scoreItem(item: CommandItem, query: string): number {
  const terms = words(query);
  if (!terms.length) return 1;
  const label = normalize(item.label);
  const labelWords = words(item.label);
  const detail = normalize(item.detail ?? '');
  const detailWords = words(item.detail ?? '');
  const keywords = (item.keywords ?? []).map(keyword => ({text: normalize(keyword), words: words(keyword)}));

  let total = 0;
  for (const term of terms) {
    const inLabel = wordScore(term, label, labelWords);
    const inDetail = wordScore(term, detail, detailWords) * 0.6;
    const inKeywords = Math.max(0, ...keywords.map(keyword => wordScore(term, keyword.text, keyword.words))) * 0.75;
    const best = Math.max(inLabel, inDetail, inKeywords);
    if (best === 0) return 0;
    total += best;
  }
  // The whole query at the start of the name is what people type most often ("restart jel").
  if (label.startsWith(normalize(query))) total += 30;
  // Short names that match are closer to what was typed than long ones.
  return total - Math.min(label.length, 60) * 0.1;
}

/** The items that match, best first; ties keep the order they were given in. */
export function searchItems(items: CommandItem[], query: string, limit = 50): ScoredItem[] {
  return items
    .map((item, index) => ({item, score: scoreItem(item, query), index}))
    .filter(entry => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, limit)
    .map(({item, score}) => ({item, score}));
}

/**
 * Other words for what an action does, in English and Polish, so "reboot", "uruchom ponownie" or "zatrzymaj"
 * find the Restart and Stop buttons of every widget.
 */
export const ACTION_SYNONYMS: Record<string, string[]> = {
  restart: ['reboot', 'reload', 'restartuj', 'zrestartuj', 'uruchom ponownie', 'przeladuj', 'neustart', 'redemarrer', 'reiniciar', 'riavvia'],
  reboot: ['restart', 'restartuj', 'zrestartuj', 'uruchom ponownie', 'neustart', 'redemarrer', 'reiniciar', 'riavvia'],
  start: ['run', 'launch', 'power on', 'turn on', 'uruchom', 'wlacz', 'odpal', 'starten', 'demarrer', 'iniciar', 'avvia'],
  stop: ['kill', 'halt', 'turn off', 'zatrzymaj', 'wylacz', 'stoppen', 'arreter', 'detener', 'ferma'],
  shutdown: ['power off', 'turn off', 'halt', 'wylacz', 'zamknij', 'herunterfahren', 'eteindre', 'apagar', 'spegni'],
  wake: ['wake on lan', 'wol', 'power on', 'turn on', 'obudz', 'wybudz', 'wlacz', 'aufwecken', 'reveiller', 'despertar'],
  sleep: ['suspend', 'uspij', 'usypiaj', 'uspienie', 'schlafen', 'veille', 'suspender'],
  pause: ['wstrzymaj', 'pauza', 'pausieren', 'pausar', 'pausa'],
  resume: ['continue', 'unpause', 'wznow', 'kontynuuj', 'fortsetzen', 'reprendre', 'reanudar', 'riprendi'],
  enable: ['turn on', 'activate', 'wlacz', 'aktywuj', 'aktivieren', 'activer', 'activar', 'attiva'],
  disable: ['turn off', 'deactivate', 'wylacz', 'dezaktywuj', 'deaktivieren', 'desactiver', 'desactivar', 'disattiva'],
  run: ['start', 'trigger', 'execute', 'uruchom', 'wykonaj', 'odpal', 'ausfuhren', 'executer', 'ejecutar', 'esegui'],
  update: ['upgrade', 'aktualizuj', 'zaktualizuj', 'aktualisieren', 'mettre a jour', 'actualizar', 'aggiorna'],
  delete: ['remove', 'usun', 'skasuj', 'loschen', 'supprimer', 'eliminar', 'elimina'],
  check: ['test', 'sprawdz', 'prufen', 'verifier', 'comprobar', 'controlla'],
  silence: ['mute', 'wycisz', 'stumm', 'silencieux', 'silenciar', 'silenzia'],
  block: ['ban', 'zablokuj', 'blokuj', 'blockieren', 'bloquer', 'bloquear', 'blocca'],
  approve: ['accept', 'zatwierdz', 'akceptuj', 'genehmigen', 'approuver', 'aprobar', 'approva'],
};

/** The synonyms of every word of an action's label ("Restart all" → reboot, uruchom ponownie, …). */
export function actionSynonyms(label: string): string[] {
  return words(label).flatMap(word => ACTION_SYNONYMS[word] ?? []);
}
