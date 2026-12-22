import {loadWidgetLanguage, translateWidgetText, widgetDateTime, widgetTextLanguage} from './widget-text';

describe('translateWidgetText', () => {
  beforeAll(() => loadWidgetLanguage('pl'));
  afterEach(() => widgetTextLanguage.set('en'));

  it('leaves everything in English when the app is in English', () => {
    widgetTextLanguage.set('en');
    expect(translateWidgetText('No active alerts')).toBe('No active alerts');
    expect(translateWidgetText('3 targets')).toBe('3 targets');
  });

  it('translates known texts and catalogue entries', () => {
    widgetTextLanguage.set('pl');
    expect(translateWidgetText('No active alerts')).toBe('Brak aktywnych alertów');
    expect(translateWidgetText('Cluster Overview')).toBe('Przegląd klastra');
    expect(translateWidgetText('Proxmox: Cluster Overview')).toBe('Proxmox: Przegląd klastra');
  });

  it('uses Polish plural forms for counted nouns', () => {
    widgetTextLanguage.set('pl');
    expect(translateWidgetText('1 target')).toBe('1 cel');
    expect(translateWidgetText('3 targets')).toBe('3 cele');
    expect(translateWidgetText('12 targets')).toBe('12 celów');
    expect(translateWidgetText('22 targets')).toBe('22 cele');
    expect(translateWidgetText('1,250 queries')).toBe('1 250 zapytań');
  });

  it('rewrites states and sentences built from data', () => {
    widgetTextLanguage.set('pl');
    expect(translateWidgetText('5 running')).toBe('działa: 5');
    expect(translateWidgetText('3 of 4 queues working')).toBe('pracujące kolejki: 3 z 4');
    expect(translateWidgetText('Restart nginx?')).toBe('Uruchomić ponownie nginx?');
    expect(translateWidgetText('Checked 11 Nov, 18:56')).toBe('Sprawdzono 11 lis, 18:56');
    expect(translateWidgetText('critical · firing · 11 Nov, 09:43')).toBe('krytyczny · aktywny · 11 lis, 09:43');
    expect(translateWidgetText('HTTP router · the service does not exist')).toBe('router HTTP · the service does not exist');
  });

  it('translates what the Proxmox, TrueNAS and AdGuard widgets put together', () => {
    widgetTextLanguage.set('pl');
    expect(translateWidgetText('48m ago')).toBe('48m temu');
    expect(translateWidgetText('up 29d 4h')).toBe('działa 29d 4h');
    expect(translateWidgetText('8.2% of 12')).toBe('8.2% z 12');
    expect(translateWidgetText('Container 900 on eredin · running')).toBe('Kontener 900 na eredin · działa');
    expect(translateWidgetText('7.9% used · 13% frag · 3 disks')).toBe('zajęte 7.9% · fragmentacja 13% · 3 dyski');
    expect(translateWidgetText('1.8 GiB out, since start')).toBe('wysłane 1.8 GiB od startu');
    expect(translateWidgetText('Container migration')).toBe('Migracja kontenera');
  });

  it('passes data it does not know through unchanged', () => {
    widgetTextLanguage.set('pl');
    expect(translateWidgetText('hl-media')).toBe('hl-media');
    expect(translateWidgetText('12 gizmos')).toBe('12 gizmos');
    expect(translateWidgetText(42)).toBe(42);
    expect(translateWidgetText(null)).toBeNull();
  });

  it('writes dates and large numbers the Polish way', () => {
    widgetTextLanguage.set('pl');
    expect(translateWidgetText('Checked 11 Nov, 09:43')).toBe('Sprawdzono 11 lis, 09:43');
    expect(translateWidgetText('critical · firing · 11 Nov, 09:43')).toBe('krytyczny · aktywny · 11 lis, 09:43');
    expect(translateWidgetText('03 May 2026')).toBe('03 maj 2026');
    expect(translateWidgetText('12,345')).toBe('12 345');
    expect(translateWidgetText('1,234,567 queries')).toBe('1 234 567 zapytań');
    expect(translateWidgetText('192.168.1.143:9999')).toBe('192.168.1.143:9999');
    expect(translateWidgetText('v1.2,3')).toBe('v1.2,3');
  });

  it('formats chart times in the chosen language', () => {
    widgetTextLanguage.set('en');
    expect(widgetDateTime(0)).toContain('Jan');
    widgetTextLanguage.set('pl');
    expect(widgetDateTime(0)).toContain('sty');
  });
});
