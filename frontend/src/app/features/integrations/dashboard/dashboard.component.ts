import {
  AfterViewInit,
  Component,
  computed,
  HostListener,
  DestroyRef,
  ElementRef,
  inject,
  OnInit,
  signal,
  ViewChild,
  viewChild
} from '@angular/core';
import {CommonModule} from '@angular/common';
import {ActivatedRoute, Router, RouterLink} from '@angular/router';
import {SelectModule} from 'primeng/select';
import {TooltipModule} from 'primeng/tooltip';
import {KIOSK_INTERVALS, KioskMode} from './kiosk-mode';
import {Gridster, GridsterConfig, GridsterConfigService, GridsterItem, GridsterItemConfig} from 'angular-gridster2';
import {FormsModule} from '@angular/forms';
import {ButtonModule} from 'primeng/button';
import {CheckboxModule} from 'primeng/checkbox';
import {InputTextModule} from 'primeng/inputtext';
import {Popover, PopoverModule} from 'primeng/popover';
import {SelectButtonModule} from 'primeng/selectbutton';
import {ToolbarModule} from 'primeng/toolbar';
import {WIDGET_CATALOG} from '../../../core/constants/widget-catalog';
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
import {WidgetDataService, WidgetOption} from '../../../core/services/integrations/widget-data.service';
import {NewDashboardDialogComponent} from '../new-dashboard-dialog/new-dashboard-dialog.component';
import {DashboardSummary} from '../../../core/models/integrations/dashboard.model';
import {Subscription} from 'rxjs';

// Rows keep a constant height so widget content fits the same way on every monitor and zoom level.
const GRID_ROW_HEIGHT_PX = 47;
const GRID_COLUMNS = 24;
const GRID_MIN_ITEM_SPAN = 2;
const GRID_STACKED_BELOW_PX = 900;

type HeaderMode = 'shown' | 'hover' | 'hidden';
type HeaderDisplay = 'static' | 'slideOnCardHover' | 'slideOnEdgeHover' | 'none';

const DRAG_HANDLE_CLASSES = 'drag-handler cursor-grab active:cursor-grabbing';
const SLIDING_HEADER_CLASSES = 'absolute inset-x-0 top-0 z-[1] -translate-y-full transition-transform duration-150 '
  + 'hover:translate-y-0 focus-within:translate-y-0';

export interface DashboardGridsterItem extends GridsterItemConfig {
  id: string;
  type: string;
  integrationId: string;
  settings?: Record<string, any>;
}

import {UserMenuComponent} from '../../../shared/components/user-menu/user-menu.component';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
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
    UserMenuComponent,
    SelectModule,
    TooltipModule,
  ],
  providers: [KioskMode],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent implements OnInit, AfterViewInit {
  private dashboardService = inject(DashboardService);
  private widgetDataService = inject(WidgetDataService);
  private destroyRef = inject(DestroyRef);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  readonly kiosk = inject(KioskMode);
  readonly kioskIntervals = KIOSK_INTERVALS;

  addWidgetDialog = viewChild(AddWidgetDialogComponent);
  private gridsterElement = viewChild.required(Gridster, {read: ElementRef});
  private settingsPopover = viewChild.required<Popover>('widgetSettings');

  readonly statMetrics = ADGUARD_STAT_METRICS;
  readonly historyPeriods = [
    {label: 'Last hour', value: 'hour'},
    {label: 'Last day', value: 'day'},
    {label: 'Last week', value: 'week'},
    {label: 'Last month', value: 'month'},
  ];
  targetOptions = signal<WidgetOption[]>([]);
  selectedTargets = signal<string[]>([]);
  readonly headerModes: {label: string; value: HeaderMode}[] = [
    {label: 'Shown', value: 'shown'},
    {label: 'On hover', value: 'hover'},
    {label: 'Hidden', value: 'hidden'},
  ];

  dashboards = signal<DashboardSummary[]>([]);
  readonly activeDashboardId = this.dashboardService.activeDashboardId;
  showNewDashboardModal = signal(false);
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
      margin: 16,

      displayGrid: 'onDrag&Resize',
      pushItems: true,
      draggable: {
        enabled: false,
        dragHandleClass: 'drag-handler',
        ignoreContentClass: 'gridster-item-content',
        ignoreContent: true
      },
      resizable: {enabled: false},
      itemChangeCallback: () => this.checkAndSaveLayout(),
      itemResizeCallback: () => this.checkAndSaveLayout(),
    });

    this.loadDashboards();

    this.kiosk.onRotate(step => this.showNeighbourBoard(step));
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

  private loadDashboards(selectId?: string) {
    this.dashboardService.getDashboards().subscribe(dashboards => {
      this.dashboards.set(dashboards);
      const wanted = selectId ?? this.activeDashboardId();
      this.selectDashboard(dashboards.find(dashboard => dashboard.id === wanted)?.id ?? dashboards[0].id);
    });
  }

  selectDashboard(id: string) {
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
        this.boardError.set('Could not rename the dashboard.');
      },
    });
  }

  deleteDashboard(board: DashboardSummary) {
    this.dashboardService.deleteDashboard(board.id).subscribe({
      next: () => this.loadDashboards(),
      error: response => {
        this.confirmingDelete.set(false);
        this.boardError.set(response?.error?.message ?? 'Could not delete the dashboard.');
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
      const items = widgets.map(w => ({
        ...w, x: w.positionX, y: w.positionY, cols: w.width, rows: w.height
      }));
      this.dashboard.set(items);
      this.updateLayoutSnapshot();
    });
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
    return WIDGET_CATALOG.find(w => w.type === item.type);
  }

  targetFieldLabel(item: DashboardGridsterItem): string {
    const labels = {node: 'Node', guest: 'VM or container', pool: 'Pool'};
    const target = this.widgetDefinition(item)?.target;
    return target ? labels[target] : '';
  }

  defaultWidgetTitle(item: DashboardGridsterItem): string {
    const name = item.settings?.['name'] || this.widgetDefinition(item)?.name || item.type;
    const targetLabel = item.settings?.['targetLabel'];
    return targetLabel ? `${name}: ${targetLabel}` : name;
  }

  widgetTitle(item: DashboardGridsterItem): string {
    return item.settings?.['title'] || this.defaultWidgetTitle(item);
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
    this.dashboardService.removeWidget(id).subscribe(() => {
      this.dashboard.update(items => items.filter(w => w.id !== id));
      this.updateLayoutSnapshot();
    });
  }

  openAddWidgetDialog() {
    this.showAddWidgetModal.set(true);
    this.addWidgetDialog()?.loadData();
  }
}
