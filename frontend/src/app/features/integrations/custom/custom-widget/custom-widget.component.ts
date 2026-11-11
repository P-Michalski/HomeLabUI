import {Component, computed, DestroyRef, inject, input, OnInit, signal} from '@angular/core';
import {CommonModule} from '@angular/common';
import {WidgetDataService} from '../../../../core/services/integrations/widget-data.service';
import {getValueByPath} from '../../../../core/utils/json-path.utils';
import {
  CustomElementConfig,
  CustomWidgetSettings,
  DEFAULT_CONTAINER_STYLE,
  WidgetContainerStyle
} from '../../../../core/models/integrations/custom-widget.model';

const DEFAULT_SETTINGS: CustomWidgetSettings = {
  dataSource: {endpoint: '/', refreshIntervalSec: 15},
  microGrid: {columns: 12, rows: 12},
  containerStyle: DEFAULT_CONTAINER_STYLE,
  elements: []
};

import {themedSettings} from '../../../../core/models/integrations/custom-widget-theme';

@Component({
  selector: 'app-custom-widget',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './custom-widget.component.html',
  styleUrl: './custom-widget.component.scss',
})
export class CustomWidgetComponent implements OnInit {
  widgetId = input.required<string>();
  settings = input<Record<string, any> | undefined>();

  private dataService = inject(WidgetDataService);
  private destroyRef = inject(DestroyRef);

  rawData = signal<any>(null);
  isLoading = signal(true);
  executingElementId = signal<string | null>(null);

  parsedSettings = computed<CustomWidgetSettings>(() => {
    const raw = this.settings() as CustomWidgetSettings | undefined;
    if (!raw || !raw.microGrid || !raw.elements) {
      return DEFAULT_SETTINGS;
    }
    return themedSettings({
      ...DEFAULT_SETTINGS,
      ...raw,
      containerStyle: {...DEFAULT_CONTAINER_STYLE, ...(raw.containerStyle || {})}
    });
  });

  ngOnInit() {
    this.fetchData();

    const intervalSec = this.parsedSettings().dataSource?.refreshIntervalSec;
    if (intervalSec && intervalSec >= 2) {
      const timer = setInterval(() => this.fetchData(false), intervalSec * 1000);
      this.destroyRef.onDestroy(() => clearInterval(timer));
    }
  }

  fetchData(showSpinner = true) {
    const s = this.parsedSettings();
    if (!s.dataSource?.endpoint) {
      this.isLoading.set(false);
      return;
    }

    if (showSpinner) this.isLoading.set(true);
    this.dataService.getWidgetData<any>(this.widgetId()).subscribe({
      next: (data) => {
        this.rawData.set(data);
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
      }
    });
  }

  getBoundValue(path?: string, fallback: any = '—'): any {
    if (!path || !this.rawData()) return fallback;
    const val = getValueByPath(this.rawData(), path);
    return val !== undefined && val !== null ? val : fallback;
  }

  getProgressValue(path?: string): number {
    const val = Number(this.getBoundValue(path, 0));
    if (isNaN(val)) return 0;
    return Math.max(0, Math.min(100, val));
  }

  isStatusOnline(path?: string): boolean {
    const val = this.getBoundValue(path, false);
    return val === true || val === 'true' || val === 'online' || val === 'running' || val === 1;
  }

  executeAction(element: CustomElementConfig, overridePayload?: Record<string, any>) {
    if (!element.props.actionEndpoint) return;

    this.executingElementId.set(element.id);
    this.dataService.executeWidgetAction(this.widgetId(), 'CUSTOM_ACTION', {
      actionEndpoint: element.props.actionEndpoint,
      actionMethod: element.props.actionMethod || 'POST',
      actionPayload: overridePayload ?? element.props.payload ?? {}
    }).subscribe({
      next: () => {
        this.executingElementId.set(null);
        this.fetchData(false);
      },
      error: () => {
        this.executingElementId.set(null);
      }
    });
  }

  onToggleClick(element: CustomElementConfig) {
    const currentState = this.isStatusOnline(element.props.bindPath);
    const payload = {...(element.props.payload || {}), enabled: !currentState};
    this.executeAction(element, payload);
  }

  getContainerStyle(): any {
    const cs: WidgetContainerStyle = this.parsedSettings().containerStyle || DEFAULT_CONTAINER_STYLE;
    return {
      'background': cs.backgroundGradient || cs.backgroundColor || '#ffffff',
      'border-color': cs.borderColor || '#e2e8f0',
      'border-width': cs.borderWidth || '0px',
      'border-style': 'solid',
      'border-radius': cs.borderRadius || '12px',
      'padding': `${cs.padding ?? 8}px`,
      'display': 'grid',
      'grid-template-columns': `repeat(${this.parsedSettings().microGrid.columns}, minmax(0, 1fr))`,
      'grid-template-rows': `repeat(${this.parsedSettings().microGrid.rows}, minmax(0, 1fr))`,
      'gap': `${cs.gridGap ?? 6}px`,
      'width': '100%',
      'height': '100%'
    };
  }

  getItemStyle(element: CustomElementConfig): any {
    const st = element.style || {};
    const bStyle = st.borderStyle || 'solid';
    return {
      'grid-column': `${element.position.x + 1} / span ${element.position.w}`,
      'grid-row': `${element.position.y + 1} / span ${element.position.h}`,
      'background-color': st.backgroundColor || 'transparent',
      'color': st.textColor || '#1e293b',
      'border-radius': st.borderRadius || '8px',
      'border': bStyle !== 'none' ? `${st.borderWidth || '1px'} ${bStyle} ${st.borderColor || '#e2e8f0'}` : 'none',
      'opacity': st.opacity !== undefined ? st.opacity / 100 : 1
    };
  }

  getAnimationClass(anim?: string): string {
    if (!anim || anim === 'none') return '';
    return `cw-anim-${anim}`;
  }
}
