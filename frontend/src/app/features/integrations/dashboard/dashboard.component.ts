import {Component, inject, OnInit, signal, ViewChild, viewChild, viewChildren} from '@angular/core';
import {CommonModule} from '@angular/common';
import {Gridster, GridsterConfig, GridsterConfigService, GridsterItem, GridsterItemConfig} from 'angular-gridster2';
import {ButtonModule} from 'primeng/button';
import {ToolbarModule} from 'primeng/toolbar';
import {AddIntegrationDialogComponent} from '../add-integration-dialog/add-integration-dialog.component';
import {DashboardService} from '../../../core/services/integrations/dashboard.service';
import {AddWidgetDialogComponent} from '../add-widget-dialog/add-widget-dialog.component';
import {AdguardStatusWidgetComponent} from '../adguard/adguard-status-widget/adguard-status-widget.component';
import {
  AdguardProtectionWidgetComponent
} from '../adguard/adguard-protection-widget/adguard-protection-widget.component';
import {
  AdguardResponseTimeWidgetComponent
} from '../adguard/adguard-response-time-widget/adguard-response-time-widget.component';
import {AdguardStatsWidgetComponent} from '../adguard/adguard-stats-widget/adguard-stats-widget.component';
import {AdguardTopListWidgetComponent} from '../adguard/adguard-top-list-widget/adguard-top-list-widget.component';
import {AdguardUpdaterWidgetComponent} from '../adguard/adguard-updater-widget/adguard-updater-widget.component';
import {
  AdguardTopClientsWidgetComponent
} from '../adguard/adguard-top-clients-widget/adguard-top-clients-widget.component';
import {CustomWidgetComponent} from '../custom/custom-widget/custom-widget.component';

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
    ToolbarModule,
    ButtonModule,
    AddIntegrationDialogComponent,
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
  ],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent implements OnInit {
  private dashboardService = inject(DashboardService);

  addWidgetDialog = viewChild(AddWidgetDialogComponent);
  private statsWidgets = viewChildren(AdguardStatsWidgetComponent);

  dashboard = signal<DashboardGridsterItem[]>([]);
  showAddIntegrationModal = signal(false);
  showAddWidgetModal = signal(false);

  options: GridsterConfig = {};
  private lastSavedLayoutStr = "";

  ngOnInit() {
    this.options = {
      gridType: 'scrollVertical',
      minCols: 12,
      maxCols: 12,
      minRows: 10,
      margin: 16,

      displayGrid: 'onDrag&Resize',
      pushItems: true,
      draggable: {
        enabled: true,
        dragHandleClass: 'drag-handler',
        ignoreContentClass: 'gridster-item-content',
        ignoreContent: true
      },
      resizable: {enabled: true},
      itemChangeCallback: () => this.checkAndSaveLayout(),
      itemResizeCallback: () => this.checkAndSaveLayout(),
    };

    this.loadDashboard();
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

  toggleStatsPicker(widgetId: string, event: Event) {
    this.statsWidgets().find(widget => widget.widgetId() === widgetId)?.togglePicker(event);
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
