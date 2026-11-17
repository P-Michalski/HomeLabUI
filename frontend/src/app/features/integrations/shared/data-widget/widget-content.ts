export type RowStatus = 'good' | 'warning' | 'bad' | 'idle';
export type MessageTone = 'good' | 'warning' | 'bad' | 'muted';

export interface Tile {
  label: string;
  value: string;
  detail?: string;
}

/** Something the user can do from a widget. Only administrators see it, and it always asks first. */
export interface WidgetAction {
  label: string;
  icon: string;
  action: string;
  params?: Record<string, unknown>;
  /** The question shown before anything happens. */
  confirm: string;
  /** Marks actions that stop something, so the confirm button is red. */
  danger?: boolean;
}

export interface Row {
  title: string;
  subtitle?: string;
  status?: RowStatus;
  meta?: string[];
  tooltip?: string;
  /** Draws a small bar under the row, from 0 to 100. */
  barPercent?: number;
  actions?: WidgetAction[];
}

export interface ChartLine {
  label: string;
  values: number[];
}

export type WidgetContent =
  | {kind: 'tiles'; heading?: string; tiles: Tile[]; minTileWidth?: number; actions?: WidgetAction[]}
  | {kind: 'rows'; summary?: string; rows: Row[]; emptyText: string}
  | {kind: 'chart'; title: string; times: number[]; series: ChartLine[]; format: (value: number) => string; maxValue: number | null}
  | {kind: 'message'; icon: string; tone: MessageTone; text: string; detail?: string; actions?: WidgetAction[]};

/** Turns the data of one widget into what it shows. The data shape depends on the view. */
export type Presenter = (view: string, data: any) => WidgetContent;

/** A history chart, or a note while too few points have been recorded to draw one. */
export function chartContent(data: any, title: string, format: (value: number) => string, maxValue: number | null): WidgetContent {
  if (!data?.times || data.times.length < 2) {
    return {kind: 'message', icon: 'pi-chart-line', tone: 'muted', text: 'Collecting data', detail: 'A point is recorded every 5 minutes.'};
  }
  return {kind: 'chart', title, times: data.times, series: data.series.map((line: any) => ({label: line.label, values: line.values})), format, maxValue};
}

export function percentOf(used: number, total: number): number {
  return total > 0 ? Math.min(used / total * 100, 100) : 0;
}

export function shortDateTime(epochSeconds: number | null | undefined): string {
  if (!epochSeconds) {
    return '-';
  }
  return new Date(epochSeconds * 1000).toLocaleString('en-GB', {day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'});
}
