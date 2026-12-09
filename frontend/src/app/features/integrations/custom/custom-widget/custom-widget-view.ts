import {CustomElementConfig, WidgetContainerStyle, WidgetStateRule} from '../../../../core/models/integrations/custom-widget.model';
import {numeric, resolveValue, TONE_COLORS} from '../../../../core/models/integrations/custom-widget-data';

/** Elements that draw past values of one number: a chart of a single value, and a value with its trend. */
export function keepsHistory(element: CustomElementConfig): boolean {
  return element.type === 'STAT_TREND' || element.type === 'SPARKBAR' || (element.type === 'CHART' && !!element.props.historySize);
}

/**
 * Past values of the widget's numbers, one per refresh, for charts of a single value and for trends. Kept in memory
 * only: a reload starts again, which is enough for "the last few minutes".
 */
export class CustomWidgetHistory {
  private readonly values = new Map<string, number[]>();

  record(elements: CustomElementConfig[], data: unknown) {
    for (const element of elements) {
      if (!keepsHistory(element)) continue;
      const value = numeric(resolveValue(data, element.props.bindPath, element.props.query));
      if (value === null) continue;
      const size = Math.max(2, Math.min(500, element.props.historySize ?? 20));
      const list = [...(this.values.get(element.id) ?? []), value];
      this.values.set(element.id, list.slice(-size));
    }
  }

  of(id: string): number[] {
    return this.values.get(id) ?? [];
  }

  /** Made-up history for the studio's preview, so a chart has a line before the widget has ever refreshed. */
  seed(elements: CustomElementConfig[], data: unknown) {
    for (const element of elements) {
      if (!keepsHistory(element) || this.values.has(element.id)) continue;
      const value = numeric(resolveValue(data, element.props.bindPath, element.props.query));
      if (value === null) continue;
      const size = Math.max(2, Math.min(40, element.props.historySize ?? 20));
      const points: number[] = [];
      for (let i = 0; i < size; i++) {
        const wave = Math.sin(i / 2.3) * 0.12 + Math.sin(i / 0.9) * 0.05;
        points.push(Math.max(0, value * (1 + wave - (size - 1 - i) * 0.004)));
      }
      points[points.length - 1] = value;
      this.values.set(element.id, points);
    }
  }

  clear() {
    this.values.clear();
  }
}

/** The widget's frame and grid, with the colours of the widget state that holds, if any. */
export function widgetFrameStyle(cs: WidgetContainerStyle, grid: {columns: number; rows: number},
                                 state: WidgetStateRule | null): Record<string, string> {
  const stateBorder = state ? (state.borderColor || TONE_COLORS[state.tone]) : null;
  return {
    'background': state?.backgroundColor || cs.backgroundGradient || cs.backgroundColor || 'var(--p-content-background)',
    'border-color': stateBorder || cs.borderColor || 'var(--p-content-border-color)',
    'border-width': state ? `max(2px, ${cs.borderWidth || '0px'})` : (cs.borderWidth || '0px'),
    'border-style': 'solid',
    'border-radius': cs.borderRadius || '12px',
    'padding': `${cs.padding ?? 8}px`,
    'display': 'grid',
    'grid-template-columns': `repeat(${grid.columns}, minmax(0, 1fr))`,
    'grid-template-rows': `repeat(${grid.rows}, minmax(0, 1fr))`,
    'gap': `${cs.gridGap ?? 6}px`,
    'width': '100%',
    'height': '100%',
    ...(stateBorder ? {'--cw-state': stateBorder} : {})
  };
}
