import {
  AfterViewInit,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  OnInit,
  signal,
  ViewChild,
  viewChild
} from '@angular/core';
import {CommonModule} from '@angular/common';
import {RouterLink} from '@angular/router';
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
  ],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent implements OnInit, AfterViewInit {
  private dashboardService = inject(DashboardService);
  private destroyRef = inject(DestroyRef);

  addWidgetDialog = viewChild(AddWidgetDialogComponent);
  private gridsterElement = viewChild.required(Gridster, {read: ElementRef});
  private settingsPopover = viewChild.required<Popover>('widgetSettings');

  readonly statMetrics = ADGUARD_STAT_METRICS;
  readonly headerModes: {label: string; value: HeaderMode}[] = [
    {label: 'Shown', value: 'shown'},
    {label: 'On hover', value: 'hover'},
    {label: 'Hidden', value: 'hidden'},
  ];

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

    this.loadDashboard();
  }

  ngAfterViewInit() {
    // The grid only listens to window resizes, but a scrollbar can also change its width.
    const observer = new ResizeObserver(() => this.resizeGrid?.());
    observer.observe(this.gridsterElement().nativeElement);
    this.destroyRef.onDestroy(() => observer.disconnect());
  }

  loadDashboard() {
    this.dashboardService.getMyDashboard().subscribe(widgets => {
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

  defaultWidgetTitle(item: DashboardGridsterItem): string {
    return item.settings?.['name'] || WIDGET_CATALOG.find(w => w.type === item.type)?.name || item.type;
  }

  widgetTitle(item: DashboardGridsterItem): string {
    return item.settings?.['title'] || this.defaultWidgetTitle(item);
  }

  openWidgetSettings(item: DashboardGridsterItem, event: Event) {
    this.settingsItem.set(item);
    this.settingsSaveFailed.set(false);
    this.settingsPopover().toggle(event);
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

  private updateWidgetSettings(item: DashboardGridsterItem, changes: Record<string, any>) {
    const settings = {...item.settings, ...changes};
    // The grid holds a reference to this item, so it is updated in place.
    item.settings = settings;
    this.dashboard.update(items => [...items]);
    this.settingsSaveFailed.set(false);

    this.dashboardService.updateWidgetSettings(item.id, settings)
      .subscribe({error: () => this.settingsSaveFailed.set(true)});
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
