import {Component, computed, input, signal} from '@angular/core';

export interface ChartSeries {
  label: string;
  values: number[];
}

/**
 * Grid sizes for a group of history charts (hlFitGrid). A chart needs about 100 px for its title, legend, plot and
 * time axis, so the grid never makes cells shorter than that; it picks fewer, taller rows instead, or scrolls.
 */
export const CHART_SIZES = {preferredWidth: 220, preferredHeight: 120, minWidth: 150, minHeight: 110, maxHeight: 400};

const VIEW_WIDTH = 100;
const VIEW_HEIGHT = 40;

// Validated categorical slots, light then dark, so series stay distinct with color vision deficiency.
// The third slot (aqua) passes the all-pairs checks with the first two; on the light surface it is below 3:1, so
// the legend names every series.
const SERIES_STROKES = ['stroke-[#2a78d6] dark:stroke-[#3987e5]', 'stroke-[#eb6834] dark:stroke-[#d95926]', 'stroke-[#00b894] dark:stroke-[#00a888]'];
const SERIES_FILLS = ['bg-[#2a78d6] dark:bg-[#3987e5]', 'bg-[#eb6834] dark:bg-[#d95926]', 'bg-[#00b894] dark:bg-[#00a888]'];

import {WidgetTextPipe} from '../../../../shared/pipes/widget-text.pipe';
import {widgetDateTime} from '../../../../core/i18n/widget-text';

@Component({
  selector: 'app-history-chart',
  standalone: true,
  imports: [WidgetTextPipe],
  templateUrl: './history-chart.component.html',
})
export class HistoryChartComponent {
  title = input.required<string>();
  times = input.required<number[]>();
  series = input.required<ChartSeries[]>();
  format = input.required<(value: number) => string>();
  /** A fixed top of the scale, such as 100 for percentages. Otherwise the highest value is used. */
  maxValue = input<number | null>(null);
  /** Grows the chart to the height of its container instead of the compact default. */
  fill = input(false);

  readonly viewBox = `0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`;
  readonly seriesStrokes = SERIES_STROKES;
  readonly seriesFills = SERIES_FILLS;

  hoverIndex = signal<number | null>(null);

  top = computed(() => {
    const fixed = this.maxValue();
    if (fixed !== null) {
      return fixed;
    }
    return Math.max(...this.series().flatMap(line => line.values), 0) || 1;
  });

  paths = computed(() => this.series().map(line => line.values
    .map((value, index) => `${this.x(index)},${this.y(value)}`)
    .join(' ')));

  summary = computed(() => {
    const latest = this.series().map(line => `${line.label} ${this.format()(line.values[line.values.length - 1] ?? 0)}`);
    return `${this.title()}. Latest: ${latest.join(', ')}.`;
  });

  hover = computed(() => {
    const index = this.hoverIndex();
    const times = this.times();
    if (index === null || index >= times.length) {
      return null;
    }

    const percent = this.x(index);
    return {
      leftPercent: percent,
      alignRight: percent > 55,
      time: widgetDateTime(times[index]),
      rows: this.series().map(line => ({
        label: line.label,
        value: this.format()(line.values[index] ?? 0),
        topPercent: this.y(line.values[index] ?? 0) / VIEW_HEIGHT * 100,
      })),
    };
  });

  startLabel = computed(() => this.axisTime(this.times()[0]));
  endLabel = computed(() => this.axisTime(this.times()[this.times().length - 1]));

  private x(index: number): number {
    const last = this.times().length - 1;
    return last > 0 ? index / last * VIEW_WIDTH : 0;
  }

  private y(value: number): number {
    return VIEW_HEIGHT - Math.min(value / this.top(), 1) * VIEW_HEIGHT;
  }

  private axisTime(epochSeconds: number | undefined): string {
    if (epochSeconds === undefined) {
      return '';
    }
    return widgetDateTime(epochSeconds);
  }

  onPointerMove(event: PointerEvent) {
    const area = event.currentTarget as HTMLElement;
    const bounds = area.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width));
    this.hoverIndex.set(Math.round(ratio * (this.times().length - 1)));
  }
}
