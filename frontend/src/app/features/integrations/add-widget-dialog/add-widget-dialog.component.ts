import {Component, computed, ElementRef, inject, model, OnInit, output, signal, viewChild} from '@angular/core';
import {CommonModule} from '@angular/common';
import {DialogModule} from 'primeng/dialog';
import {TreeModule} from 'primeng/tree';
import {ButtonModule} from 'primeng/button';
import {InputTextModule} from 'primeng/inputtext';
import {IntegrationService} from '../../../core/services/integrations/integration.service';
import {DashboardService} from '../../../core/services/integrations/dashboard.service';
import {IntegrationResponse} from '../../../core/models/integrations/integration.model';
import {TreeNode} from 'primeng/api';
import {STANDALONE_WIDGETS, StandaloneWidgetDefinition, WIDGET_CATALOG, WidgetDefinition} from '../../../core/constants/widget-catalog';
import {Router} from '@angular/router';
import {WidgetType} from '../../../core/models/integrations/widget.model';
import {IntegrationType} from '../../../core/models/integrations/integration.model';
import {PluginService, pluginWidgetDefinitions} from '../../../core/services/plugins/plugin.service';
import {DataWidgetComponent} from '../shared/data-widget/data-widget.component';
import {INTEGRATION_LABELS} from '../new-dashboard-dialog/new-dashboard-dialog.component';

/** One widget that can be added for one specific integration. */
interface WidgetChoice {
  key: string;
  integration: IntegrationResponse;
  widget: WidgetDefinition;
  searchText: string;
}

/** Narrows the list to one integration, or to one category of it. */
interface Selection {
  integrationId: string;
  category?: string;
}

import {TranslatePipe, TranslateService} from '@ngx-translate/core';

import {translateWidgetText, widgetTexts} from '../../../core/i18n/widget-text';
import {WidgetTextPipe} from '../../../shared/pipes/widget-text.pipe';

@Component({
  selector: 'app-add-widget-dialog',
  standalone: true,
  imports: [WidgetTextPipe, TranslatePipe, 
    CommonModule,
    DialogModule,
    TreeModule,
    ButtonModule,
    InputTextModule,
    DataWidgetComponent,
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
  private pluginService = inject(PluginService);
  /** The widgets of every installed plugin. */
  private pluginWidgets = computed(() => pluginWidgetDefinitions(this.pluginService.plugins()));
  private searchBox = viewChild<ElementRef<HTMLInputElement>>('searchBox');
  private i18n = inject(TranslateService);

  integrations = signal<IntegrationResponse[]>([]);
  readonly standaloneWidgets = STANDALONE_WIDGETS;
  search = signal('');
  selection = signal<Selection | null>(null);
  selectedNode = signal<TreeNode | null>(null);
  previewKey = signal<string | null>(null);

  private choices = computed<WidgetChoice[]>(() =>
    [...this.integrations()]
      .sort((a, b) => a.name.localeCompare(b.name, 'en', {sensitivity: 'base'}))
      .flatMap(integration => (integration.type === IntegrationType.PLUGIN
        ? this.pluginWidgets().filter(widget => widget.plugin === integration.plugin)
        : WIDGET_CATALOG.filter(widget => widget.integrationType === integration.type))
        .map(widget => ({
          key: `${integration.id}:${widget.type}`,
          integration,
          widget,
          // English and the current language, so a search finds a widget by either name.
          searchText: [widget.name, widget.description, widget.category, integration.name, INTEGRATION_LABELS[integration.type],
            widgetTexts()[widget.name], widget.description && widgetTexts()[widget.description], widgetTexts()[widget.category]]
            .join(' ')
            .toLowerCase(),
        }))));

  /** Every word typed has to appear somewhere in the widget, its category or its integration. */
  private matchingChoices = computed(() => {
    const words = this.search().toLowerCase().split(/\s+/).filter(word => word.length > 0);
    return this.choices().filter(choice => words.every(word => choice.searchText.includes(word)));
  });

  /** Widgets of the app itself (the check-in): always offered, also before any integration exists. */
  visibleStandalone = computed(() => {
    if (this.selection()) return [];
    const words = this.search().toLowerCase().split(/\s+/).filter(word => word.length > 0);
    return STANDALONE_WIDGETS.filter(widget => {
      const text = [widget.name, widget.description, widget.category].map(key => this.i18n.instant(key)).join(' ').toLowerCase()
        + ' check-in checkin dog pies';
      return words.every(word => text.includes(word));
    });
  });

  visibleChoices = computed(() => {
    const selection = this.selection();
    return this.matchingChoices().filter(choice => !selection
      || (choice.integration.id === selection.integrationId && (!selection.category || choice.widget.category === selection.category)));
  });

  treeNodes = computed<TreeNode[]>(() => {
    const matching = this.matchingChoices();
    const integrations = [...new Map(matching.map(choice => [choice.integration.id, choice.integration])).values()];
    return integrations.map(integration => ({
      label: integration.name,
      data: {integrationId: integration.id} satisfies Selection,
      children: [...new Set(matching.filter(choice => choice.integration.id === integration.id).map(choice => choice.widget.category))]
        .map(category => ({label: translateWidgetText(category), data: {integrationId: integration.id, category} satisfies Selection})),
    }));
  });

  ngOnInit() {
    this.loadData();
  }

  public loadData() {
    this.pluginService.load();
    this.integrationService.getAllowedIntegrations().subscribe(integrations => this.integrations.set(integrations));
  }

  focusSearch() {
    this.searchBox()?.nativeElement.focus();
  }

  typeLabel(choice: WidgetChoice): string {
    return INTEGRATION_LABELS[choice.integration.type] ?? choice.integration.type;
  }

  onSearch(text: string) {
    this.search.set(text);
    this.previewKey.set(null);
  }

  onNodeSelect(event: {node: TreeNode}) {
    this.selection.set(event.node.data as Selection);
    this.previewKey.set(null);
  }

  showAll() {
    this.selection.set(null);
    this.selectedNode.set(null);
  }

  togglePreview(choice: WidgetChoice) {
    this.previewKey.update(key => key === choice.key ? null : choice.key);
  }

  addWidget(choice: WidgetChoice) {
    if (choice.widget.type === WidgetType.CUSTOM) {
      this.close();
      this.router.navigate(['/widget-builder'], {queryParams: {integrationId: choice.integration.id}});
      return;
    }

    this.dashboardService.addWidget({
      integrationId: choice.integration.id,
      type: choice.widget.type,
      positionX: 0,
      positionY: 0,
      width: choice.widget.defaultWidth,
      height: choice.widget.defaultHeight,
      settings: choice.widget.pluginWidget ? {plugin: choice.widget.plugin, pluginWidget: choice.widget.pluginWidget} : {}
    }).subscribe(() => {
      this.widgetAdded.emit();
      this.close();
    });
  }

  addStandalone(widget: StandaloneWidgetDefinition) {
    this.dashboardService.addWidget({
      integrationId: null,
      type: widget.type,
      positionX: 0,
      positionY: 0,
      width: widget.defaultWidth,
      height: widget.defaultHeight,
      settings: {},
    }).subscribe(() => {
      this.widgetAdded.emit();
      this.close();
    });
  }

  close() {
    this.visible.set(false);
    this.previewKey.set(null);
  }
}
