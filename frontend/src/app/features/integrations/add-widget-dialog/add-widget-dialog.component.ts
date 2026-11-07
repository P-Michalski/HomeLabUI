import {Component, EventEmitter, inject, Input, model, OnInit, output, Output, signal} from '@angular/core';
import {CommonModule} from '@angular/common';
import {DialogModule} from 'primeng/dialog';
import {TreeModule} from 'primeng/tree';
import {ButtonModule} from 'primeng/button';
import {IntegrationService} from '../../../core/services/integrations/integration.service';
import {DashboardService} from '../../../core/services/integrations/dashboard.service';
import {IntegrationResponse} from '../../../core/models/integrations/integration.model';
import {TreeNode} from 'primeng/api';
import {WIDGET_CATALOG, WidgetDefinition} from '../../../core/constants/widget-catalog';
import {Router} from '@angular/router';
import {WidgetType} from '../../../core/models/integrations/widget.model';

@Component({
  selector: 'app-add-widget-dialog',
  standalone: true,
  imports: [
    CommonModule,
    DialogModule,
    TreeModule,
    ButtonModule,
  ],
  templateUrl: './add-widget-dialog.component.html',
  styleUrl: './add-widget-dialog.component.scss',
})
export class AddWidgetDialogComponent implements OnInit {
  visible = model<boolean>(false);
  widgetAdded = output<void>();
  openAddIntegration = output<void>();

  private integrationService = inject(IntegrationService);
  private dashboardService = inject(DashboardService);
  private router = inject(Router);

  integrations = signal<IntegrationResponse[]>([]);
  treeNodes = signal<TreeNode[]>([]);
  selectedNode = signal<TreeNode | null>(null);

  availableWidgets = signal<WidgetDefinition[]>([]);
  filteredWidgets = signal<WidgetDefinition[]>([]);

  ngOnInit() {
    this.loadData();
  }

  public loadData() {
    this.integrationService.getAllowedIntegrations().subscribe(res => {
      this.integrations.set(res);
      if (res.length > 0) {
        this.buildTree(res);
        const available = WIDGET_CATALOG.filter(w =>
          res.some(i => i.type === w.integrationType)
        );
        this.availableWidgets.set(available);
        this.filteredWidgets.set(available);
      }
    });
  }

  private buildTree(integrations: IntegrationResponse[]) {
    const nodes: TreeNode[] = [{
      label: 'All Integrations',
      data: 'ALL',
      expanded: true,
      children: integrations.map(int => {
        const categories = [...new Set(WIDGET_CATALOG.filter(w => w.integrationType === int.type).map(w => w.category))];
        return {
          label: int.name,
          data: int,
          expanded: true,
          children: categories.map(cat => ({
            label: cat,
            data: {integrationId: int.id, integrationType: int.type, category: cat}
          }))
        };
      })
    }];
    this.treeNodes.set(nodes);
  }

  onNodeSelect(event: any) {
    const data = event.node.data;
    if (data === 'ALL') {
      this.filteredWidgets.set(this.availableWidgets());
    } else if (data.id) {
      this.filteredWidgets.set(this.availableWidgets().filter(w => w.integrationType === data.type));
    } else if (data.category) {
      this.filteredWidgets.set(this.availableWidgets().filter(w =>
        w.integrationType === data.integrationType && w.category === data.category
      ));
    }
  }

  addWidget(widgetDef: WidgetDefinition) {
    const integration = this.integrations().find(i => i.type === widgetDef.integrationType);
    if (!integration) return;

    if (widgetDef.type === WidgetType.CUSTOM) {
      this.close();
      this.router.navigate(['/widget-builder'], {
        queryParams: {integrationId: integration.id}
      });
      return;
    }

    const payload = {
      integrationId: integration.id,
      type: widgetDef.type,
      positionX: 0,
      positionY: 0,
      width: widgetDef.defaultWidth,
      height: widgetDef.defaultHeight,
      settings: {}
    };

    this.dashboardService.addWidget(payload).subscribe(() => {
      this.widgetAdded.emit();
      this.close();
    });
  }

  close() {
    this.visible.set(false);
  }
}
