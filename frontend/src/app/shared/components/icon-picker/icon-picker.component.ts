import {Component, computed, input, model, output, signal} from '@angular/core';
import {TranslatePipe} from '@ngx-translate/core';
import {ButtonModule} from 'primeng/button';
import {DialogModule} from 'primeng/dialog';
import {NgTemplateOutlet} from '@angular/common';
import {PRIME_ICONS} from './prime-icons';

/** Icons that suit homelab boards, shown first. */
export const SUGGESTED_ICONS: readonly string[] = [
  'server', 'database', 'desktop', 'microchip', 'sitemap', 'wifi', 'globe', 'cloud', 'shield', 'lock', 'key', 'home',
  'video', 'camera', 'image', 'headphones', 'play', 'book', 'folder', 'box', 'warehouse', 'bolt', 'power-off', 'sun',
  'chart-bar', 'chart-line', 'wave-pulse', 'gauge', 'bell', 'envelope', 'send', 'users', 'cog', 'wrench', 'hammer',
  'code', 'github', 'download', 'calendar', 'clock', 'car', 'heart', 'star', 'lightbulb', 'objects-column', 'th-large',
];

/**
 * Words people may type in other languages, for the icons a homelab is likely to need. Icon names themselves are
 * English and are always searched too.
 */
const KEYWORDS: Record<string, string> = {
  server: 'serwer serveur servidor servidore rechner',
  database: 'baza danych datenbank base de données datos dati dados dysk',
  desktop: 'komputer pc computer ordinateur ordenador',
  microchip: 'procesor cpu chip',
  sitemap: 'sieć network netzwerk réseau red rete rede drzewo',
  wifi: 'sieć bezprzewodowa wlan',
  globe: 'internet świat welt monde mundo',
  cloud: 'chmura wolke nuage nube nuvem',
  shield: 'bezpieczeństwo ochrona sicherheit sécurité seguridad sicurezza segurança vpn',
  lock: 'zamek hasło kłódka schloss',
  home: 'dom haus maison casa',
  video: 'kamera monitoring wideo film',
  camera: 'kamera aparat zdjęcia foto',
  image: 'zdjęcia obraz bild photo',
  headphones: 'muzyka audio musik musique música',
  play: 'multimedia odtwarzanie media',
  book: 'książka dokumenty buch livre libro',
  folder: 'pliki katalog ordner dossier carpeta cartella pasta',
  box: 'paczka kontener docker',
  warehouse: 'magazyn lager entrepôt almacén',
  bolt: 'prąd energia zasilanie strom énergie energía',
  'power-off': 'wyłącz zasilanie ups',
  sun: 'słońce pogoda fotowoltaika wetter',
  'chart-bar': 'wykres statystyki diagramm graphique gráfico',
  'chart-line': 'wykres trend',
  'wave-pulse': 'monitoring puls zdrowie',
  bell: 'powiadomienia alarm glocke cloche',
  envelope: 'poczta mail',
  users: 'użytkownicy ludzie benutzer utilisateurs usuarios',
  cog: 'ustawienia narzędzia einstellungen paramètres ajustes',
  wrench: 'narzędzia naprawa werkzeug',
  code: 'programowanie kod',
  download: 'pobieranie torrent',
  calendar: 'kalendarz kalender calendrier',
  clock: 'czas zegar zeit',
  car: 'samochód auto',
  heart: 'ulubione serce',
  lightbulb: 'światło lampa żarówka licht',
};

/**
 * Picks an icon from all PrimeIcons, with a search that also understands common words in the app's other
 * languages. Choosing "first letter" removes the icon.
 */
@Component({
  selector: 'app-icon-picker',
  standalone: true,
  imports: [TranslatePipe, ButtonModule, DialogModule, NgTemplateOutlet],
  templateUrl: './icon-picker.component.html',
})
export class IconPickerComponent {
  visible = model(false);
  /** The current icon, without the "pi-" prefix, or null. */
  current = input<string | null>(null);
  /** The letter shown when there is no icon. */
  letter = input('');
  picked = output<string | null>();

  query = signal('');

  readonly results = computed(() => {
    const words = this.query().toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return null;
    return PRIME_ICONS.filter(name => {
      const text = `${name.replace(/-/g, ' ')} ${KEYWORDS[name] ?? ''}`;
      return words.every(word => text.includes(word));
    });
  });
  readonly suggested = SUGGESTED_ICONS.filter(name => PRIME_ICONS.includes(name));
  readonly all = PRIME_ICONS;

  open() {
    this.query.set('');
    this.visible.set(true);
  }

  choose(icon: string | null) {
    this.picked.emit(icon);
    this.visible.set(false);
  }
}
