import {computed, inject, Injectable, signal} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Router} from '@angular/router';
import {TranslateService} from '@ngx-translate/core';
import {catchError, firstValueFrom, forkJoin, from, map, mergeMap, Observable, of, toArray} from 'rxjs';
import {environment} from '../../../../environments/environment';
import {DashboardService} from '../integrations/dashboard.service';
import {IntegrationService} from '../integrations/integration.service';
import {WidgetDataService} from '../integrations/widget-data.service';
import {AuthService} from '../auth/auth.service';
import {LanguageService} from '../language.service';
import {effectiveMode, ThemeService} from '../theme.service';
import {LayoutService} from '../layout.service';
import {DashboardSummary, DashboardWidgetResponse} from '../../models/integrations/dashboard.model';
import {IntegrationResponse, IntegrationType} from '../../models/integrations/integration.model';
import {WidgetType} from '../../models/integrations/widget.model';
import {ProxmoxGuest} from '../../models/integrations/proxmox/proxmox.model';
import {WIDGET_CATALOG, WidgetDefinition} from '../../constants/widget-catalog';
import {translateWidgetText} from '../../i18n/widget-text';
import {DATA_WIDGET_PRESENTERS} from '../../../features/integrations/shared/data-widget/presenters';
import {WidgetAction, WidgetContent} from '../../../features/integrations/shared/data-widget/widget-content';
import {INTEGRATION_LABELS} from '../../../features/integrations/new-dashboard-dialog/new-dashboard-dialog.component';
import {MapGraph, MapNode} from '../../../features/map/map-layout';
import {KIND_ICON} from '../../../features/map/map-facts';
import {NAV_SECTIONS} from '../../../shared/layout/app-shell/nav-sections';
import {actionSynonyms, CommandItem} from './command-search';

/** What is read from the server is kept this long; opening the palette again within it costs no requests. */
const CACHE_MS = 60_000;
/** Widget data is read a few widgets at a time, so a big set of boards does not flood the server. */
const ACTION_CONCURRENCY = 4;
const RECENT_KEY = 'command_palette_recent';
const RECENT_LIMIT = 6;

/** Other names of the pages, so "logs", "alerts" or "kopie" find them in any of the app's languages. */
const PAGE_KEYWORDS: Record<string, string[]> = {
  '/problems': ['alerts', 'issues', 'incidents', 'alarmy', 'problemy', 'bledy', 'awarie'],
  '/uptime': ['availability', 'sla', 'status', 'dostepnosc'],
  '/timeline': ['history', 'events', 'log', 'historia', 'zdarzenia', 'os czasu'],
  '/map': ['topology', 'network', 'machines', 'hosts', 'servers', 'topologia', 'siec', 'maszyny', 'serwery'],
  '/capacity': ['disk', 'storage', 'space', 'forecast', 'dysk', 'miejsce', 'pojemnosc', 'prognoza'],
  '/updates': ['upgrade', 'versions', 'aktualizacje', 'wersje'],
  '/automations': ['rules', 'scripts', 'triggers', 'reguly', 'skrypty', 'automatyzacje'],
  '/notifications': ['alerts', 'channels', 'telegram', 'email', 'discord', 'powiadomienia', 'kanaly'],
  '/dashboard': ['services', 'connections', 'api', 'uslugi', 'polaczenia'],
  '/widget-builder': ['custom widget', 'editor', 'studio', 'wlasny widzet', 'edytor'],
  '/options': ['theme', 'colors', 'dark mode', 'settings', 'motyw', 'kolory', 'ustawienia', 'wyglad'],
  '/security': ['password', 'mfa', '2fa', 'passkey', 'sessions', 'haslo', 'bezpieczenstwo', 'sesje'],
  '/users': ['accounts', 'people', 'roles', 'konta', 'uzytkownicy', 'role'],
  '/plugins': ['extensions', 'addons', 'wtyczki', 'rozszerzenia'],
  '/secrets': ['keys', 'tokens', 'passwords', 'vault', 'klucze', 'tokeny', 'sekrety'],
  '/backup': ['export', 'restore', 'kopia zapasowa', 'przywroc', 'eksport'],
  '/audit': ['log', 'who did what', 'dziennik', 'audyt'],
};

interface BoardWidget {
  board: DashboardSummary;
  widget: DashboardWidgetResponse;
}

/** One button found on a widget, with where it was found. */
interface FoundAction {
  board: DashboardSummary;
  widget: DashboardWidgetResponse;
  action: WidgetAction;
  /** The row the button is on ("jellyfin"), or null for a button of the whole widget. */
  subject: string | null;
  subjectDetail?: string;
}

function catalogEntry(widget: DashboardWidgetResponse): WidgetDefinition | undefined {
  return WIDGET_CATALOG.find(definition => definition.type === widget.type);
}

/** The buttons a widget shows for its data, the same ones the data widget draws. */
export function actionsOf(content: WidgetContent | null): {action: WidgetAction; subject: string | null; subjectDetail?: string}[] {
  if (!content) return [];
  switch (content.kind) {
    case 'rows':
      return content.rows.flatMap(row => (row.actions ?? []).map(action => ({action, subject: row.title, subjectDetail: row.subtitle})));
    case 'tiles':
    case 'message':
      return (content.actions ?? []).map(action => ({action, subject: null}));
    default:
      return [];
  }
}

/** Power buttons of a Proxmox guest list, which draws its own buttons rather than through a presenter. */
export function proxmoxGuestActions(guests: ProxmoxGuest[]): {action: WidgetAction; subject: string; subjectDetail?: string}[] {
  if (!Array.isArray(guests)) return [];
  return guests.flatMap(guest => {
    const name = guest.name ?? `${guest.vmid}`;
    const detail = `${guest.type === 'lxc' ? 'LXC' : 'VM'} ${guest.vmid} · ${guest.node}`;
    const params = {vmid: guest.vmid, command: ''};
    const entries: WidgetAction[] = guest.status === 'running'
      ? [
        {label: 'Reboot', icon: 'pi-refresh', action: 'GUEST_POWER', params: {...params, command: 'reboot'}, confirm: `Reboot ${name}?`, danger: true},
        {label: 'Shutdown', icon: 'pi-power-off', action: 'GUEST_POWER', params: {...params, command: 'shutdown'}, confirm: `Shut down ${name}?`, danger: true},
      ]
      : [{label: 'Start', icon: 'pi-play', action: 'GUEST_POWER', params: {...params, command: 'start'}, confirm: `Start ${name}?`}];
    return entries.map(action => ({action, subject: name, subjectDetail: detail}));
  });
}

/**
 * The command palette (Ctrl+K): one search over the boards, widgets, integrations, the machines on the map, the
 * pages, a few app commands and the quick actions every widget offers ("Restart jellyfin"). What it needs from
 * the server is read when it first opens and kept for a minute.
 */
@Injectable({providedIn: 'root'})
export class CommandPaletteService {
  private http = inject(HttpClient);
  private router = inject(Router);
  private i18n = inject(TranslateService);
  private dashboards = inject(DashboardService);
  private integrationService = inject(IntegrationService);
  private widgetData = inject(WidgetDataService);
  private auth = inject(AuthService);
  private languages = inject(LanguageService);
  private theme = inject(ThemeService);
  private layout = inject(LayoutService);

  readonly isOpen = signal(false);
  readonly loading = signal(false);
  /** Ids of the items chosen last, newest first. */
  readonly recentIds = signal<string[]>(loadRecent());

  private readonly boardWidgets = signal<BoardWidget[]>([]);
  private readonly integrations = signal<IntegrationResponse[]>([]);
  private readonly mapNodes = signal<MapNode[]>([]);
  private readonly foundActions = signal<FoundAction[]>([]);
  private loadedAt = 0;
  private loadingNow = false;

  private readonly isAdmin = computed(() => this.auth.currentUser()?.role === 'ADMIN');

  open() {
    if (this.layout.chromeHidden()) return;
    this.isOpen.set(true);
    this.refresh();
  }

  close() {
    this.isOpen.set(false);
  }

  toggle() {
    if (this.isOpen()) this.close(); else this.open();
  }

  /** Reads the boards' widgets, the integrations, the map and the widgets' buttons, unless read a moment ago. */
  refresh(force = false) {
    if (this.loadingNow || (!force && Date.now() - this.loadedAt < CACHE_MS)) return;
    this.loadingNow = true;
    this.loading.set(true);
    this.dashboards.getDashboards().pipe(catchError(() => of(this.dashboards.boards()))).subscribe(boards => {
      if (boards.length) this.dashboards.boards.set(boards);
      forkJoin({
        widgets: this.readWidgets(boards),
        integrations: this.integrationService.getAllowedIntegrations().pipe(catchError(() => of(this.integrations()))),
        map: this.http.get<MapGraph>(`${environment.apiUrl}/map`).pipe(map(graph => graph.nodes ?? []), catchError(() => of(this.mapNodes()))),
      }).subscribe(({widgets, integrations, map: nodes}) => {
        this.boardWidgets.set(widgets);
        this.integrations.set(integrations);
        this.mapNodes.set(nodes);
        const done = () => {
          this.loadedAt = Date.now();
          this.loadingNow = false;
          this.loading.set(false);
        };
        if (!this.isAdmin()) {
          this.foundActions.set([]);
          done();
          return;
        }
        this.readActions(widgets).subscribe(actions => {
          this.foundActions.set(actions);
          done();
        });
      });
    });
  }

  private readWidgets(boards: DashboardSummary[]): Observable<BoardWidget[]> {
    if (!boards.length) return of([]);
    return forkJoin(boards.map(board => this.dashboards.getDashboardWidgets(board.id).pipe(
      map(widgets => widgets.map(widget => ({board, widget}))),
      catchError(() => of([] as BoardWidget[])),
    ))).pipe(map(lists => lists.flat()));
  }

  /** Reads the data of every widget that can have buttons and keeps each button once, however many boards show it. */
  private readActions(widgets: BoardWidget[]): Observable<FoundAction[]> {
    const candidates = widgets.filter(({widget}) => {
      if (widget.type === WidgetType.PROXMOX_GUESTS) return true;
      const definition = catalogEntry(widget);
      return !!definition?.dataView && !!DATA_WIDGET_PRESENTERS[definition.integrationType];
    });
    if (!candidates.length) return of([]);
    return from(candidates).pipe(
      mergeMap(entry => this.widgetData.getWidgetData<unknown>(entry.widget.id).pipe(
        map(data => this.buttonsOf(entry, data)),
        catchError(() => of([] as FoundAction[])),
      ), ACTION_CONCURRENCY),
      toArray(),
      map(lists => {
        const seen = new Set<string>();
        return lists.flat().filter(found => {
          const key = `${found.widget.integrationId}|${found.action.action}|${JSON.stringify(found.action.params ?? {})}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
      }),
    );
  }

  private buttonsOf({board, widget}: BoardWidget, data: unknown): FoundAction[] {
    if (widget.type === WidgetType.PROXMOX_GUESTS) {
      return proxmoxGuestActions(data as ProxmoxGuest[]).map(found => ({board, widget, ...found}));
    }
    const definition = catalogEntry(widget)!;
    const presenter = DATA_WIDGET_PRESENTERS[definition.integrationType]!;
    let content: WidgetContent | null = null;
    try {
      content = presenter(definition.dataView!, data);
    } catch {
      return [];
    }
    return actionsOf(content).map(found => ({board, widget, ...found}));
  }

  /** Everything the palette can find, in the order shown when nothing is typed. */
  readonly items = computed<CommandItem[]>(() => {
    // Read so the labels follow the language.
    this.languages.currentLanguage();
    return [
      ...this.actionItems(),
      ...this.commandItems(),
      ...this.boardItems(),
      ...this.widgetItems(),
      ...this.integrationItems(),
      ...this.machineItems(),
      ...this.pageItems(),
    ];
  });

  /** Remembers a chosen item for the recent list. */
  remember(item: CommandItem) {
    const next = [item.id, ...this.recentIds().filter(id => id !== item.id)].slice(0, RECENT_LIMIT);
    this.recentIds.set(next);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch {
      // Private mode: the list lasts until the page is closed.
    }
  }

  /** After an action the services change state (a stopped container gets Start), so the buttons are read again. */
  actionDone() {
    this.loadedAt = 0;
    this.refresh(true);
  }

  private t(key: string, params?: Record<string, unknown>): string {
    return this.i18n.instant(key, params);
  }

  private integrationName(id: string | null): string {
    return this.integrations().find(integration => integration.id === id)?.name ?? '';
  }

  private typeLabel(type: string): string {
    return INTEGRATION_LABELS[type] ?? type;
  }

  private widgetTitle(widget: DashboardWidgetResponse): string {
    const title: string | undefined = widget.settings?.['title'];
    if (title) return translateWidgetText(title);
    const name = translateWidgetText(widget.settings?.['name'] || catalogEntry(widget)?.name || widget.type);
    const target = widget.settings?.['targetLabel'];
    return target ? `${name}: ${target}` : name;
  }

  private openBoard(id: string) {
    this.dashboards.selectDashboard(id);
    return this.router.navigate(['/dashboard']);
  }

  private actionItems(): CommandItem[] {
    return this.foundActions().map(found => {
      const integrationName = this.integrationName(found.widget.integrationId);
      const type = catalogEntry(found.widget)?.integrationType ?? (found.widget.type === WidgetType.PROXMOX_GUESTS ? IntegrationType.PROXMOX : '');
      const verb = translateWidgetText(found.action.label);
      const service = integrationName || this.typeLabel(type);
      return {
        id: `action:${found.widget.integrationId}:${found.action.action}:${JSON.stringify(found.action.params ?? {})}`,
        group: 'action',
        label: found.subject ? `${verb} ${found.subject}` : `${verb} · ${service}`,
        detail: [found.subjectDetail, service, found.board.name].filter(Boolean).join(' · '),
        icon: found.action.icon,
        keywords: [found.action.label, ...actionSynonyms(found.action.label), service, this.typeLabel(type), this.widgetTitle(found.widget)],
        confirm: translateWidgetText(found.action.confirm),
        danger: found.action.danger,
        run: () => firstValueFrom(this.widgetData.executeWidgetAction(found.widget.id, found.action.action, found.action.params as Record<string, unknown>)),
      } satisfies CommandItem;
    });
  }

  private commandItems(): CommandItem[] {
    const dark = effectiveMode(this.theme.config()) === 'dark';
    const items: CommandItem[] = [
      {
        id: 'command:new-board', group: 'command', icon: 'pi-plus', label: this.t('APP.PALETTE.CMD_NEW_BOARD'),
        keywords: ['new dashboard', 'create board', 'nowa tablica', 'dodaj tablice', 'utworz'],
        run: () => {
          this.dashboards.newBoardRequests.update(count => count + 1);
          return this.router.navigate(['/dashboard']);
        },
      },
      {
        id: 'command:add-widget', group: 'command', icon: 'pi-th-large', label: this.t('APP.PALETTE.CMD_ADD_WIDGET'),
        keywords: ['add widget', 'new widget', 'dodaj widzet', 'nowy widzet'],
        run: () => this.dashboardRequest('addWidget'),
      },
      {
        id: 'command:add-integration', group: 'command', icon: 'pi-link', label: this.t('APP.PALETTE.CMD_ADD_INTEGRATION'),
        keywords: ['add integration', 'connect service', 'dodaj integracje', 'polacz usluge', 'nowa integracja'],
        run: () => this.router.navigate(['/dashboard'], {queryParams: {integrations: '1', add: '1'}}),
      },
      {
        id: 'command:kiosk', group: 'command', icon: 'pi-desktop', label: this.t('APP.PALETTE.CMD_KIOSK'),
        keywords: ['kiosk', 'wall', 'tv', 'fullscreen', 'pelny ekran', 'telewizor', 'sciana'],
        run: () => this.dashboardRequest('kiosk'),
      },
      {
        id: 'command:theme', group: 'command', icon: dark ? 'pi-sun' : 'pi-moon',
        label: this.t(dark ? 'APP.APPEARANCE.LIGHT_MODE' : 'APP.APPEARANCE.DARK_MODE'),
        keywords: ['theme', 'dark', 'light', 'night', 'motyw', 'ciemny', 'jasny', 'tryb nocny'],
        run: () => this.theme.toggleMode(),
      },
      {
        id: 'command:sidebar', group: 'command', icon: 'pi-bars',
        label: this.t(this.layout.collapsed() ? 'APP.NAV.EXPAND' : 'APP.NAV.COLLAPSE'),
        keywords: ['sidebar', 'menu', 'navigation', 'boczne menu', 'nawigacja', 'zwin', 'rozwin'],
        run: () => this.layout.toggleCollapsed(),
      },
      {
        id: 'command:refresh', group: 'command', icon: 'pi-sync', label: this.t('APP.PALETTE.CMD_REFRESH'),
        keywords: ['reload', 'refresh', 'odswiez', 'przeladuj'],
        run: () => this.actionDone(),
      },
      {
        id: 'command:logout', group: 'command', icon: 'pi-sign-out', label: this.t('APP.MENU.LOGOUT'),
        keywords: ['logout', 'sign out', 'log off', 'wyloguj'],
        run: () => this.auth.logout(),
      },
    ];
    for (const language of this.languages.availableLanguages) {
      if (language.code === this.languages.currentLanguage()) continue;
      items.push({
        id: `command:language:${language.code}`, group: 'command', icon: 'pi-globe',
        label: this.t('APP.PALETTE.CMD_LANGUAGE', {language: language.name}),
        keywords: ['language', 'jezyk', 'sprache', 'langue', 'idioma', 'lingua', language.code],
        run: () => this.languages.setLanguage(language.code),
      });
    }
    return items;
  }

  /** Something only the dashboard page can do; it opens if needed and picks the request up. */
  private dashboardRequest(kind: 'addWidget' | 'kiosk' | 'focusWidget', widgetId?: string) {
    this.dashboards.paletteRequest.set({kind, widgetId, at: Date.now()});
    return this.router.navigate(['/dashboard']);
  }

  private boardItems(): CommandItem[] {
    return this.dashboards.boards().map(board => ({
      id: `board:${board.id}`,
      group: 'board',
      icon: board.icon || 'pi-objects-column',
      label: board.name,
      detail: this.t('APP.PALETTE.WIDGET_COUNT', {count: this.boardWidgets().filter(entry => entry.board.id === board.id).length}),
      keywords: ['board', 'dashboard', 'tablica', 'pulpit'],
      run: () => this.openBoard(board.id),
    }));
  }

  private widgetItems(): CommandItem[] {
    return this.boardWidgets().map(({board, widget}) => {
      const definition = catalogEntry(widget);
      const type = definition?.integrationType ?? '';
      return {
        id: `widget:${widget.id}`,
        group: 'widget',
        icon: 'pi-th-large',
        label: this.widgetTitle(widget),
        detail: [this.integrationName(widget.integrationId) || this.typeLabel(type), board.name].filter(Boolean).join(' · '),
        keywords: [definition?.name ?? '', definition?.category ?? '', definition?.description ?? '', this.typeLabel(type), widget.type.replace(/_/g, ' ')],
        run: () => {
          this.dashboards.selectDashboard(board.id);
          return this.dashboardRequest('focusWidget', widget.id);
        },
      } satisfies CommandItem;
    });
  }

  private integrationItems(): CommandItem[] {
    return this.integrations().map(integration => {
      const type = integration.plugin ?? this.typeLabel(integration.type);
      let host = '';
      try {
        host = new URL(integration.url).host;
      } catch {
        host = integration.url ?? '';
      }
      return {
        id: `integration:${integration.id}`,
        group: 'integration',
        icon: integration.isActive ? 'pi-link' : 'pi-ban',
        label: integration.name,
        detail: [type, host].filter(Boolean).join(' · '),
        keywords: [type, host, 'integration', 'integracja', 'settings', 'ustawienia'],
        run: () => this.router.navigate(['/dashboard'], {queryParams: {integrations: '1', edit: integration.id}}),
      } satisfies CommandItem;
    });
  }

  private machineItems(): CommandItem[] {
    return this.mapNodes().filter(node => node.kind !== 'CLUSTER').map(node => ({
      id: `machine:${node.id}`,
      group: 'machine',
      icon: KIND_ICON[node.kind] ?? 'pi-circle',
      label: node.label,
      detail: [this.t('APP.MAP.KIND.' + node.kind), ...node.ips.slice(0, 2), node.integrations[0]?.name].filter(Boolean).join(' · '),
      keywords: [node.kind.replace(/_/g, ' '), ...node.ips, ...node.integrations.map(integration => integration.name), node.url ?? ''],
      run: () => this.router.navigate(['/map'], {queryParams: {node: node.id}}),
    }));
  }

  private pageItems(): CommandItem[] {
    return NAV_SECTIONS.flatMap(section => section.items
      .filter(item => !item.adminOnly || this.isAdmin())
      .map(item => ({
        id: `page:${item.path}${item.query ? '?' + new URLSearchParams(item.query) : ''}`,
        group: 'page' as const,
        icon: item.icon.replace(/^pi\s+/, ''),
        label: this.t(item.label),
        detail: this.t(section.label),
        keywords: [item.path.replace('/', ''), ...(PAGE_KEYWORDS[item.path] ?? [])],
        run: () => this.router.navigate([item.path], {queryParams: item.query ?? {}}),
      })));
  }
}

function loadRecent(): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(value) ? value.filter(id => typeof id === 'string').slice(0, RECENT_LIMIT) : [];
  } catch {
    return [];
  }
}
