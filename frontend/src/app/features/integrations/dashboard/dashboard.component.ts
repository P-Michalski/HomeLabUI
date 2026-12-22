import {
  AfterViewInit,
  Component,
  computed,
  HostListener,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  OnInit,
  signal,
  untracked,
  ViewChild,
  viewChild
} from '@angular/core';
import {CommonModule} from '@angular/common';
import {ActivatedRoute, Router} from '@angular/router';
import {SelectModule} from 'primeng/select';
import {TooltipModule} from 'primeng/tooltip';
import {TieredMenu, TieredMenuModule} from 'primeng/tieredmenu';
import {MenuItem} from 'primeng/api';
import {KIOSK_INTERVALS, KioskMode} from './kiosk-mode';
import {Gridster, GridsterConfig, GridsterConfigService, GridsterItem, GridsterItemConfig} from 'angular-gridster2';
import {FormsModule} from '@angular/forms';
import {ButtonModule} from 'primeng/button';
import {CheckboxModule} from 'primeng/checkbox';
import {InputTextModule} from 'primeng/inputtext';
import {Popover, PopoverModule} from 'primeng/popover';
import {SelectButtonModule} from 'primeng/selectbutton';
import {ToolbarModule} from 'primeng/toolbar';
import {STANDALONE_WIDGETS, WIDGET_CATALOG} from '../../../core/constants/widget-catalog';
import {CheckInWidgetComponent} from '../../check-in/check-in-widget/check-in-widget.component';
import {
  IntegrationsManagerDialogComponent
} from '../integrations-manager-dialog/integrations-manager-dialog.component';
import {DashboardService} from '../../../core/services/integrations/dashboard.service';
import {AddWidgetDialogComponent} from '../add-widget-dialog/add-widget-dialog.component';
import {AdguardStatusWidgetComponent} from '../adguard/adguard-status-widget/adguard-status-widget.component';
import {
  AdguardProtectionWidgetComponent
} from '../adguard/adguard-protection-widget/adguard-protection-widget.component';
import {
  AdguardResponseTimeWidgetComponent
} from '../adguard/adguard-response-time-widget/adguard-response-time-widget.component';
import {
  ADGUARD_STAT_METRICS,
  AdguardStatsWidgetComponent,
  resolveVisibleStats
} from '../adguard/adguard-stats-widget/adguard-stats-widget.component';
import {AdguardTopListWidgetComponent} from '../adguard/adguard-top-list-widget/adguard-top-list-widget.component';
import {AdguardUpdaterWidgetComponent} from '../adguard/adguard-updater-widget/adguard-updater-widget.component';
import {
  AdguardTopClientsWidgetComponent
} from '../adguard/adguard-top-clients-widget/adguard-top-clients-widget.component';
import {CustomWidgetComponent} from '../custom/custom-widget/custom-widget.component';
import {UptimeKumaWidgetComponent} from '../uptime-kuma/uptime-kuma-widget/uptime-kuma-widget.component';
import {ProxmoxWidgetComponent} from '../proxmox/proxmox-widget/proxmox-widget.component';
import {ProxmoxDetailWidgetComponent} from '../proxmox/proxmox-detail-widget/proxmox-detail-widget.component';
import {TrueNasWidgetComponent} from '../truenas/truenas-widget/truenas-widget.component';
import {DataWidgetComponent} from '../shared/data-widget/data-widget.component';
import {AntigravityTaskFormComponent} from '../antigravity/antigravity-task-form/antigravity-task-form.component';
import {AntigravityTasksComponent} from '../antigravity/antigravity-tasks/antigravity-tasks.component';
import {WidgetDataService, WidgetOption} from '../../../core/services/integrations/widget-data.service';
import {NewDashboardDialogComponent} from '../new-dashboard-dialog/new-dashboard-dialog.component';
import {BoardShareDialogComponent} from '../board-share-dialog/board-share-dialog.component';
import {AuthService} from '../../../core/services/auth/auth.service';
import {DashboardSummary, DashboardWidgetRequest} from '../../../core/models/integrations/dashboard.model';
import {WidgetType} from '../../../core/models/integrations/widget.model';
import {PluginService, pluginWidgetDefinitions} from '../../../core/services/plugins/plugin.service';
import {BoardHistoryDialogComponent} from '../board-history/board-history-dialog.component';
import {Subscription} from 'rxjs';

// Rows keep a constant height so widget content fits the same way on every monitor and zoom level.
const GRID_ROW_HEIGHT_PX = 47;
const GRID_COLUMNS = 24;
const GRID_MIN_ITEM_SPAN = 2;
const GRID_STACKED_BELOW_PX = 900;
const GRID_MARGIN_PX = 16;

type HeaderMode = 'shown' | 'hover' | 'hidden';
type HeaderDisplay = 'static' | 'slideOnCardHover' | 'slideOnEdgeHover' | 'none';

const DRAG_HANDLE_CLASSES = 'drag-handler cursor-grab active:cursor-grabbing';
const SLIDING_HEADER_CLASSES = 'absolute inset-x-0 top-0 z-[1] -translate-y-full transition-transform duration-150 '
  + 'hover:translate-y-0 focus-within:translate-y-0';

export interface DashboardGridsterItem extends GridsterItemConfig {
  id: string;
  type: string;
  /** Null for a widget of the app itself, such as the check-in. */
  integrationId: string | null;
  settings?: Record<string, any>;
  /** The signed-in user may run the actions of the integration behind this widget. */
  canExecute?: boolean;
}

import {LayoutService} from '../../../core/services/layout.service';
import {HapticsService} from '../../../core/services/haptics.service';
import {ProblemsBarComponent} from '../../../shared/components/problems-bar/problems-bar.component';
import {IntegrationEditorService} from '../../../core/services/integrations/integration-editor.service';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {TranslatePipe, TranslateService} from '@ngx-translate/core';
import {LanguageService} from '../../../core/services/language.service';

import {translateWidgetText} from '../../../core/i18n/widget-text';
import {LiveService} from '../../../core/services/live/live.service';
import {IconPickerComponent} from '../../../shared/components/icon-picker/icon-picker.component';
import {CommandPaletteTriggerComponent} from '../../../shared/components/command-palette/command-palette-trigger.component';
@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    BoardHistoryDialogComponent,
    IconPickerComponent,
    CommandPaletteTriggerComponent,
    CommonModule,
    FormsModule,
    ToolbarModule,
    ButtonModule,
    CheckboxModule,
    InputTextModule,
    PopoverModule,
    SelectButtonModule,
    IntegrationsManagerDialogComponent,
    AddWidgetDialogComponent,
    NewDashboardDialogComponent,
    Gridster,
    GridsterItem,
    AdguardStatusWidgetComponent,
    AdguardProtectionWidgetComponent,
    AdguardStatsWidgetComponent,
    AdguardUpdaterWidgetComponent,
    AdguardTopClientsWidgetComponent,
    AdguardTopListWidgetComponent,
    AdguardResponseTimeWidgetComponent,
    CustomWidgetComponent,
    UptimeKumaWidgetComponent,
    ProxmoxWidgetComponent,
    ProxmoxDetailWidgetComponent,
    TrueNasWidgetComponent,
    DataWidgetComponent,
    AntigravityTaskFormComponent,
    AntigravityTasksComponent,
    ProblemsBarComponent,
    TranslatePipe,
    SelectModule,
    TooltipModule,
    TieredMenuModule,
    BoardShareDialogComponent,
    CheckInWidgetComponent,
  ],
  providers: [KioskMode],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent implements OnInit, AfterViewInit {
  private dashboardService = inject(DashboardService);
  /** Whether widgets get changes pushed by the server or ask for them every 30 seconds. */
  readonly live = inject(LiveService);
  private haptics = inject(HapticsService);
  private widgetDataService = inject(WidgetDataService);
  private destroyRef = inject(DestroyRef);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  readonly kiosk = inject(KioskMode);
  readonly kioskIntervals = computed(() => {
    this.language.currentLanguage();
    return KIOSK_INTERVALS.map(option => option.value === 0 ? {...option, label: this.t('APP.KIOSK.OFF')} : option);
  });
  private i18n = inject(TranslateService);
  private language = inject(LanguageService);
  private t = (key: string, params?: Record<string, unknown>): string => this.i18n.instant(key, params);

  addWidgetDialog = viewChild(AddWidgetDialogComponent);
  private integrationsManager = viewChild(IntegrationsManagerDialogComponent);
  private integrationEditor = inject(IntegrationEditorService);
  private gridsterElement = viewChild.required(Gridster, {read: ElementRef});
  private settingsPopover = viewChild.required<Popover>('widgetSettings');
  private widgetMenu = viewChild.required<TieredMenu>('widgetMenu');
  widgetMenuItems = signal<MenuItem[]>([]);
  notice = signal<{text: string; actionLabel?: string; action?: () => void} | null>(null);
  private noticeTimer?: ReturnType<typeof setTimeout>;

  readonly statMetrics = ADGUARD_STAT_METRICS;
  readonly historyPeriods = [
    {label: 'APP.WIDGET.PERIOD_HOUR', value: 'hour'},
    {label: 'APP.WIDGET.PERIOD_DAY', value: 'day'},
    {label: 'APP.WIDGET.PERIOD_WEEK', value: 'week'},
    {label: 'APP.WIDGET.PERIOD_MONTH', value: 'month'},
  ];
  targetOptions = signal<WidgetOption[]>([]);
  selectedTargets = signal<string[]>([]);
  // Select options need their labels as text, so they are translated here and follow the language.
  readonly headerModes = computed(() => {
    this.language.currentLanguage();
    return [
      {label: this.t('APP.WIDGET.HEADER_SHOWN'), value: 'shown' as HeaderMode},
      {label: this.t('APP.WIDGET.HEADER_HOVER'), value: 'hover' as HeaderMode},
      {label: this.t('APP.WIDGET.HEADER_HIDDEN'), value: 'hidden' as HeaderMode},
    ];
  });

  /** Shared with the side navigation, which lists them too. */
  readonly dashboards = this.dashboardService.boards;
  private readonly layout = inject(LayoutService);
  private pluginService = inject(PluginService);
  /** The widgets of every installed plugin, to draw plugin widgets. */
  private pluginWidgets = computed(() => pluginWidgetDefinitions(this.pluginService.plugins()));
  /** The board whose widgets are on screen; the navigation can switch the active one. */
  private shownBoardId: string | null = null;
  private readonly newBoardRequestsSeen = this.dashboardService.newBoardRequests();

  constructor() {
    // A board chosen in the side navigation.
    effect(() => {
      const id = this.activeDashboardId();
      untracked(() => {
        if (id && id !== this.shownBoardId && this.dashboards().some(board => board.id === id)) this.selectDashboard(id);
      });
    });
    // "New dashboard" in the side navigation.
    effect(() => {
      if (this.dashboardService.newBoardRequests() !== this.newBoardRequestsSeen) untracked(() => this.showNewDashboardModal.set(true));
    });
    // A request from the command palette (Ctrl+K): add a widget, start kiosk mode, or show one widget.
    effect(() => {
      const request = this.dashboardService.paletteRequest();
      if (!request) return;
      untracked(() => {
        this.dashboardService.paletteRequest.set(null);
        if (request.kind === 'addWidget') this.openAddWidgetDialog();
        else if (request.kind === 'kiosk') this.enterKiosk();
        else if (request.widgetId) this.focusWidget(request.widgetId);
      });
    });
    // Kiosk mode takes the whole screen, without the navigation.
    effect(() => this.layout.chromeHidden.set(this.kiosk.active()));
    inject(DestroyRef).onDestroy(() => this.layout.chromeHidden.set(false));
  }
  readonly activeDashboardId = this.dashboardService.activeDashboardId;
  showNewDashboardModal = signal(false);
  shareVisible = signal(false);
  shareMode = signal<'template' | 'copy'>('template');
  confirmingDelete = signal(false);
  boardError = signal<string | null>(null);
  private widgetsRequest?: Subscription;

  dashboard = signal<DashboardGridsterItem[]>([]);
  showIntegrationsModal = signal(false);
  showAddWidgetModal = signal(false);
  editMode = signal(false);
  settingsItem = signal<DashboardGridsterItem | null>(null);
  settingsSaveFailed = signal(false);
  revealedHeaderId = signal<string | null>(null);

  options = signal<GridsterConfig>({});
  private lastSavedLayoutStr = "";
  private resizeGrid?: () => void;

  ngOnInit() {
    this.pluginService.load();
    this.options.set({
      gridType: 'verticalFixed',
      fixedRowHeight: GRID_ROW_HEIGHT_PX,
      keepFixedHeightInMobile: true,
      mobileBreakpoint: GRID_STACKED_BELOW_PX,
      initCallback: (_gridster, api) => this.resizeGrid = api.resize,
      minCols: GRID_COLUMNS,
      maxCols: GRID_COLUMNS,
      minRows: 20,
      maxRows: 200,
      minItemCols: GRID_MIN_ITEM_SPAN,
      minItemRows: GRID_MIN_ITEM_SPAN,
      margin: GRID_MARGIN_PX,

      displayGrid: 'onDrag&Resize',
      pushItems: true,
      // Edit mode: a light tap when a widget is picked up or its edge grabbed, a soft one when it is let go.
      draggable: {
        enabled: false,
        dragHandleClass: 'drag-handler',
        ignoreContentClass: 'gridster-item-content',
        ignoreContent: true,
        start: () => this.haptics.lightImpact(),
        stop: () => this.haptics.soft()
      },
      resizable: {
        enabled: false,
        start: () => this.haptics.lightImpact(),
        stop: () => this.haptics.soft()
      },
      itemChangeCallback: () => this.checkAndSaveLayout(),
      itemResizeCallback: () => this.checkAndSaveLayout(),
    });

    this.loadDashboards();

    this.kiosk.onRotate(step => this.showNeighbourBoard(step));
    // A widget's error can ask for its integration's settings; the board knows which integration that is.
    this.integrationEditor.editForWidget$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(widgetId => {
      const item = this.dashboard().find(widget => widget.id === widgetId);
      if (!item?.integrationId) return;
      this.showIntegrationsModal.set(true);
      this.integrationsManager()?.editById(item.integrationId);
    });
    // "Integrations" in the side navigation opens the manager here.
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      if (params.get('integrations') !== '1') return;
      this.showIntegrationsModal.set(true);
      // The command palette can ask for one integration's form, or for a new one.
      const edit = params.get('edit');
      if (edit) this.integrationsManager()?.editById(edit);
      else if (params.get('add') === '1') this.integrationsManager()?.add();
      void this.router.navigate([], {queryParams: {}, replaceUrl: true});
    });
    // A wall screen can bookmark /dashboard?kiosk=1 (and &rotate=60) to start straight in kiosk mode.
    const query = this.route.snapshot.queryParamMap;
    if (query.get('kiosk') === '1') {
      const rotate = Number(query.get('rotate'));
      if (KIOSK_INTERVALS.some(option => option.value === rotate) && query.has('rotate')) this.kiosk.setInterval(rotate);
      this.kiosk.enter();
    }
  }

  activeDashboardName = computed(() => this.dashboards().find(board => board.id === this.activeDashboardId())?.name ?? '');

  enterKiosk() {
    if (this.editMode()) this.toggleEditMode();
    this.kiosk.enter();
    this.kiosk.toggleFullscreen();
    void this.router.navigate([], {queryParams: {kiosk: 1}, replaceUrl: true});
  }

  exitKiosk() {
    this.kiosk.exit();
    void this.router.navigate([], {queryParams: {}, replaceUrl: true});
  }

  @HostListener('document:keydown', ['$event'])
  onKeydown(event: KeyboardEvent) {
    if (!this.kiosk.active()) return;
    if (event.key === 'Escape' && !document.fullscreenElement) {
      event.preventDefault();
      this.exitKiosk();
      return;
    }
    if (this.kiosk.handleKey(event.key)) event.preventDefault();
  }

  private showNeighbourBoard(step: number) {
    const boards = this.dashboards();
    if (boards.length < 2) return;
    const index = boards.findIndex(board => board.id === this.activeDashboardId());
    this.selectDashboard(boards[(index + step + boards.length) % boards.length].id);
  }

  ngAfterViewInit() {
    // The grid only listens to window resizes, but a scrollbar can also change its width.
    const observer = new ResizeObserver(() => this.resizeGrid?.());
    observer.observe(this.gridsterElement().nativeElement);
    this.destroyRef.onDestroy(() => observer.disconnect());
  }

  /** The board's earlier states, to go back to one. */
  historyOpen = signal(false);

  loadDashboards(selectId?: string) {
    this.dashboardService.getDashboards().subscribe(dashboards => {
      this.dashboards.set(dashboards);
      const wanted = selectId ?? this.activeDashboardId();
      this.selectDashboard(dashboards.find(dashboard => dashboard.id === wanted)?.id ?? dashboards[0].id);
    });
  }

  selectDashboard(id: string) {
    this.shownBoardId = id;
    this.dashboardService.selectDashboard(id);
    this.confirmingDelete.set(false);
    this.boardError.set(null);
    this.settingsPopover().hide();
    this.loadDashboard();
  }

  onDashboardCreated(id: string) {
    this.loadDashboards(id);
  }

  renameDashboard(board: DashboardSummary, input: HTMLInputElement) {
    const name = input.value.trim();
    if (!name || name === board.name) {
      input.value = board.name;
      return;
    }

    this.boardError.set(null);
    this.dashboardService.renameDashboard(board.id, name).subscribe({
      next: renamed => this.dashboards.update(list => list.map(item => item.id === renamed.id ? renamed : item)),
      error: () => {
        input.value = board.name;
        this.boardError.set('APP.DASHBOARD.RENAME_FAILED');
      },
    });
  }

  iconPickerOpen = signal(false);

  /** The board's icon name without the "pi-" prefix, for the picker. */
  iconName(board: DashboardSummary): string | null {
    return board.icon ? board.icon.replace(/^pi-/, '') : null;
  }

  setBoardIcon(board: DashboardSummary, icon: string | null) {
    this.boardError.set(null);
    this.dashboardService.setBoardIcon(board.id, icon ? `pi-${icon}` : null).subscribe({
      next: saved => this.dashboards.update(list => list.map(item => item.id === saved.id ? saved : item)),
      error: () => this.boardError.set('APP.ICONS.SAVE_FAILED'),
    });
  }

  activeBoard = computed(() => this.dashboards().find(board => board.id === this.activeDashboardId()) ?? null);
  isAdmin = computed(() => this.authForSharing.currentUser()?.role === 'ADMIN');
  private authForSharing = inject(AuthService);

  openShare(mode: 'template' | 'copy') {
    this.shareMode.set(mode);
    this.shareVisible.set(true);
  }

  /** Saves the board as a JSON file that can be imported here or on another HomeLabUI. */
  exportBoard(board: DashboardSummary) {
    this.boardError.set(null);
    this.dashboardService.exportDashboard(board.id).subscribe({
      next: data => {
        const file = new Blob([JSON.stringify(data, null, 2)], {type: 'application/json'});
        const link = document.createElement('a');
        const slug = board.name.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/g, 'l')
          .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'dashboard';
        link.href = URL.createObjectURL(file);
        link.download = `${slug}.homelab.json`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      },
      error: () => this.boardError.set('APP.SHARE.EXPORT_FAILED'),
    });
  }

  deleteDashboard(board: DashboardSummary) {
    this.dashboardService.deleteDashboard(board.id).subscribe({
      next: () => this.loadDashboards(),
      error: response => {
        this.confirmingDelete.set(false);
        this.boardError.set(response?.error?.message ?? 'APP.DASHBOARD.DELETE_FAILED');
      },
    });
  }

  loadDashboard() {
    const dashboardId = this.activeDashboardId();
    if (!dashboardId) {
      return;
    }

    // A slower answer for the previous dashboard must not replace the one now selected.
    this.widgetsRequest?.unsubscribe();
    this.widgetsRequest = this.dashboardService.getDashboardWidgets(dashboardId).subscribe(widgets => {
      // Sorted top to bottom, left to right: on a phone the grid stacks widgets in this order.
      const items = widgets
        .map(w => ({...w, x: w.positionX, y: w.positionY, cols: w.width, rows: w.height}))
        .sort((a, b) => a.y - b.y || a.x - b.x);
      this.dashboard.set(items);
      this.updateLayoutSnapshot();
      if (this.pendingFocusId && items.some(item => item.id === this.pendingFocusId)) this.focusWidget(this.pendingFocusId);
    });
  }

  /** The widget the command palette asked for, kept until its board has loaded. */
  private pendingFocusId: string | null = null;
  /** The widget briefly outlined after the command palette moved to it. */
  readonly focusedWidgetId = signal<string | null>(null);
  private focusTimer?: ReturnType<typeof setTimeout>;

  /** Scrolls to a widget and outlines it for a moment; waits for its board when that is still loading. */
  focusWidget(id: string) {
    if (!this.dashboard().some(item => item.id === id) || this.shownBoardId !== this.activeDashboardId()) {
      this.pendingFocusId = id;
      return;
    }
    this.pendingFocusId = null;
    clearTimeout(this.focusTimer);
    this.focusedWidgetId.set(id);
    // Gridster places the items a frame after they are rendered.
    setTimeout(() => {
      const element = this.gridsterElement().nativeElement.querySelector(`[data-widget-id="${CSS.escape(id)}"]`) as HTMLElement | null;
      element?.scrollIntoView({behavior: 'smooth', block: 'center'});
    }, 100);
    this.focusTimer = setTimeout(() => this.focusedWidgetId.set(null), 2500);
  }

  /**
   * Height of a widget when the grid stacks into one column (phones and narrow windows). A widget that
   * was a third of the screen wide keeps its height; wider ones become taller, because their content now
   * wraps into a much narrower column.
   */
  stackedHeight(item: DashboardGridsterItem): number {
    const rows = item.rows ?? 4;
    const desktop = rows * GRID_ROW_HEIGHT_PX + (rows - 1) * GRID_MARGIN_PX;
    const growth = Math.min(1.6, Math.max(1, (item.cols ?? 8) / 8));
    return Math.round(desktop * growth);
  }

  private updateLayoutSnapshot() {
    const minimalLayout = this.dashboard().map(i => ({id: i.id, x: i.x, y: i.y, w: i.cols, h: i.rows}));
    this.lastSavedLayoutStr = JSON.stringify(minimalLayout);
  }

  private checkAndSaveLayout() {
    const currentLayout = this.dashboard().map(i => ({id: i.id, x: i.x, y: i.y, w: i.cols, h: i.rows}));
    const currentLayoutStr = JSON.stringify(currentLayout);

    if (currentLayoutStr !== this.lastSavedLayoutStr) {

      const payload = this.dashboard().map(item => ({
        id: item.id,
        x: item.x,
        y: item.y,
        width: item.cols,
        height: item.rows
      }));

      this.dashboardService.saveLayout(payload).subscribe(() => {
        this.lastSavedLayoutStr = currentLayoutStr;
      });
    }
  }

  toggleEditMode() {
    const enabled = !this.editMode();
    this.editMode.set(enabled);
    this.settingsPopover().hide();
    this.options.update(options => ({
      ...options,
      draggable: {...options.draggable, enabled},
      resizable: {...options.resizable, enabled},
    }));
  }

  headerMode(item: DashboardGridsterItem): HeaderMode {
    return item.settings?.['headerMode'] ?? (item.settings?.['hideHeader'] ? 'hidden' : 'shown');
  }

  headerDisplay(item: DashboardGridsterItem): HeaderDisplay {
    if (this.editMode()) {
      return this.headerMode(item) === 'shown' ? 'static' : 'slideOnCardHover';
    }
    const displayByMode: Record<HeaderMode, HeaderDisplay> = {
      shown: 'static',
      hover: 'slideOnEdgeHover',
      hidden: 'none',
    };
    return displayByMode[this.headerMode(item)];
  }

  headerClasses(item: DashboardGridsterItem): string {
    const display = this.headerDisplay(item);
    if (display === 'slideOnEdgeHover') {
      return `${SLIDING_HEADER_CLASSES} peer-hover:translate-y-0`;
    }
    if (display === 'slideOnCardHover') {
      // Touch screens have no hover, so the header stays out for dragging and settings.
      const revealed = this.revealedHeaderId() === item.id ? '!translate-y-0' : '';
      return `${SLIDING_HEADER_CLASSES} group-hover:translate-y-0 [@media(hover:none)]:translate-y-0 `
        + `${DRAG_HANDLE_CLASSES} ${revealed}`;
    }
    return this.editMode() ? DRAG_HANDLE_CLASSES : '';
  }

  revealHeaderOfSettingsItem() {
    this.revealedHeaderId.set(this.settingsItem()?.id ?? null);
  }

  widgetDefinition(item: DashboardGridsterItem) {
    if (item.type === WidgetType.PLUGIN) {
      return this.pluginWidgets().find(widget => widget.plugin === item.settings?.['plugin'] && widget.pluginWidget === item.settings?.['pluginWidget']);
    }
    return WIDGET_CATALOG.find(w => w.type === item.type);
  }

  targetFieldLabel(item: DashboardGridsterItem): string {
    const labels = {node: 'APP.WIDGET.TARGET_NODE', guest: 'APP.WIDGET.TARGET_GUEST', pool: 'APP.WIDGET.TARGET_POOL', device: 'APP.WIDGET.TARGET_DEVICE', disk: 'APP.WIDGET.TARGET_DISK'};
    const target = this.widgetDefinition(item)?.target;
    return target ? labels[target] : '';
  }

  defaultWidgetTitle(item: DashboardGridsterItem): string {
    const standalone = STANDALONE_WIDGETS.find(widget => widget.type === item.type);
    if (standalone) return this.t(standalone.name);
    const name = translateWidgetText(item.settings?.['name'] || this.widgetDefinition(item)?.name || item.type);
    const targetLabel = item.settings?.['targetLabel'];
    return targetLabel ? `${name}: ${targetLabel}` : name;
  }

  widgetTitle(item: DashboardGridsterItem): string {
    const title: string | undefined = item.settings?.['title'];
    if (!title) return this.defaultWidgetTitle(item);
    // A title that is just the catalogue name ("Proxmox: Cluster Overview") follows the language; any other
    // title is the user's own words and stays as typed.
    const name = this.widgetDefinition(item)?.name;
    return name && (title === name || title.endsWith(': ' + name)) ? translateWidgetText(title) : title;
  }

  openWidgetSettings(item: DashboardGridsterItem, event: Event) {
    this.settingsItem.set(item);
    this.settingsSaveFailed.set(false);
    this.targetOptions.set([]);
    this.selectedTargets.set(item.settings?.['targets'] ?? (item.settings?.['target'] ? [item.settings['target']] : []));
    if (this.widgetDefinition(item)?.target) {
      this.widgetDataService.getWidgetOptions(item.id).subscribe({
        next: options => this.targetOptions.set(options),
        error: () => this.settingsSaveFailed.set(true),
      });
    }
    this.settingsPopover().toggle(event);
  }

  setWidgetTarget(item: DashboardGridsterItem, target: string) {
    const label = this.targetOptions().find(option => option.value === target)?.label;
    // The widget reads its data using the saved settings, so it must only reload once they are stored.
    this.updateWidgetSettings(item, {target, targetLabel: label}, true);
  }

  setTargetChosen(item: DashboardGridsterItem, value: string, chosen: boolean) {
    const selected = new Set(this.selectedTargets());
    if (chosen) {
      selected.add(value);
    } else {
      selected.delete(value);
    }

    const targets = this.targetOptions().map(option => option.value).filter(option => selected.has(option));
    this.selectedTargets.set(targets);
    const targetLabel = targets.length > 1
      ? `${targets.length} nodes`
      : this.targetOptions().find(option => option.value === targets[0])?.label;
    this.updateWidgetSettings(item, {targets, target: undefined, targetLabel}, true);
  }

  setWidgetPeriod(item: DashboardGridsterItem, period: string) {
    this.updateWidgetSettings(item, {period}, true);
  }

  setWidgetTitle(item: DashboardGridsterItem, value: string) {
    const title = value.trim();
    if (title !== (item.settings?.['title'] ?? '')) {
      this.updateWidgetSettings(item, {title: title || undefined});
    }
  }

  setHeaderMode(item: DashboardGridsterItem, headerMode: HeaderMode) {
    this.updateWidgetSettings(item, {headerMode, hideHeader: undefined});
  }

  visibleStats(item: DashboardGridsterItem): string[] {
    return resolveVisibleStats(item.settings);
  }

  isOnlyVisibleStat(item: DashboardGridsterItem, key: string): boolean {
    const visible = this.visibleStats(item);
    return visible.length === 1 && visible[0] === key;
  }

  setStatVisible(item: DashboardGridsterItem, key: string, visible: boolean) {
    const others = this.visibleStats(item).filter(k => k !== key);
    this.updateWidgetSettings(item, {visibleStats: visible ? [...others, key] : others});
  }

  private updateWidgetSettings(item: DashboardGridsterItem, changes: Record<string, any>, applyAfterSave = false) {
    const settings = {...item.settings, ...changes};
    const apply = () => {
      // The grid holds a reference to this item, so it is updated in place.
      item.settings = settings;
      this.dashboard.update(items => [...items]);
    };

    if (!applyAfterSave) {
      apply();
    }
    this.settingsSaveFailed.set(false);

    this.dashboardService.updateWidgetSettings(item.id, settings).subscribe({
      next: () => {
        if (applyAfterSave) {
          apply();
        }
      },
      error: () => this.settingsSaveFailed.set(true),
    });
  }

  removeWidget(id: string) {
    const removed = this.dashboard().find(w => w.id === id);
    const boardId = this.activeDashboardId();
    this.dashboardService.removeWidget(id).subscribe(() => {
      this.dashboard.update(items => items.filter(w => w.id !== id));
      this.updateLayoutSnapshot();
      if (removed && boardId) {
        // Undo puts the same widget back where it was, with its settings.
        this.showNotice(this.t('APP.NOTICE.REMOVED'), this.t('APP.NOTICE.UNDO'), () => this.createCopy(removed, boardId, removed.y ?? 0, this.t('APP.NOTICE.RESTORED')));
      }
    });
  }

  openWidgetMenu(item: DashboardGridsterItem, event: Event) {
    const otherBoards = this.dashboards().filter(board => board.id !== this.activeDashboardId());
    this.widgetMenuItems.set([
      ...(item.type === 'CUSTOM' ? [{
        label: this.t('APP.WIDGET.EDIT_IN_STUDIO'), icon: 'pi pi-palette',
        command: () => this.router.navigate(['/widget-builder'], {queryParams: {widgetId: item.id}})
      }] : []),
      {label: this.t('APP.WIDGET.DUPLICATE'), icon: 'pi pi-copy', command: () => this.duplicateWidget(item)},
      {
        label: this.t('APP.WIDGET.MOVE'), icon: 'pi pi-arrow-right-arrow-left', disabled: otherBoards.length === 0,
        items: otherBoards.map(board => ({label: board.name, command: () => this.moveWidget(item, board)}))
      },
    ]);
    this.widgetMenu().toggle(event);
  }

  duplicateWidget(item: DashboardGridsterItem) {
    const boardId = this.activeDashboardId();
    if (boardId) this.createCopy(item, boardId, bottomOf(this.dashboard()), this.t('APP.NOTICE.DUPLICATED'));
  }

  /** Adds the widget at the bottom of the other board, then removes it here. */
  moveWidget(item: DashboardGridsterItem, target: DashboardSummary) {
    this.dashboardService.getDashboardWidgets(target.id).subscribe({
      next: widgets => {
        const bottom = Math.max(0, ...widgets.map(w => w.positionY + w.height));
        this.dashboardService.addWidget(this.copyRequest(item, target.id, bottom)).subscribe({
          next: () => this.dashboardService.removeWidget(item.id).subscribe(() => {
            this.dashboard.update(items => items.filter(w => w.id !== item.id));
            this.updateLayoutSnapshot();
            this.showNotice(this.t('APP.NOTICE.MOVED', {board: target.name}), this.t('APP.NOTICE.OPEN_BOARD'), () => this.selectDashboard(target.id));
          }),
          error: () => this.showNotice(this.t('APP.NOTICE.MOVE_FAILED')),
        });
      },
      error: () => this.showNotice(this.t('APP.NOTICE.MOVE_FAILED')),
    });
  }

  runNoticeAction() {
    const action = this.notice()?.action;
    this.notice.set(null);
    action?.();
  }

  private createCopy(item: DashboardGridsterItem, boardId: string, y: number, done: string) {
    this.dashboardService.addWidget(this.copyRequest(item, boardId, y)).subscribe({
      next: created => {
        if (this.activeDashboardId() === boardId) {
          this.dashboard.update(items => [...items, {...created, x: created.positionX, y: created.positionY, cols: created.width, rows: created.height}]);
          this.updateLayoutSnapshot();
        }
        this.showNotice(done);
      },
      error: () => this.showNotice(this.t('APP.NOTICE.ADD_FAILED')),
    });
  }

  private copyRequest(item: DashboardGridsterItem, dashboardId: string, y: number): DashboardWidgetRequest {
    return {
      dashboardId, integrationId: item.integrationId, type: item.type as WidgetType,
      positionX: item.x ?? 0, positionY: y, width: item.cols ?? 4, height: item.rows ?? 4,
      settings: item.settings ? structuredClone(item.settings) : undefined,
    };
  }

  private showNotice(text: string, actionLabel?: string, action?: () => void) {
    clearTimeout(this.noticeTimer);
    this.notice.set({text, actionLabel, action});
    this.noticeTimer = setTimeout(() => this.notice.set(null), action ? 8000 : 4000);
  }

  openAddWidgetDialog() {
    this.showAddWidgetModal.set(true);
    this.addWidgetDialog()?.loadData();
  }
}

/** The first free row under every widget, where a copy can go without pushing anything aside. */
function bottomOf(items: DashboardGridsterItem[]): number {
  return Math.max(0, ...items.map(item => (item.y ?? 0) + (item.rows ?? 0)));
}
