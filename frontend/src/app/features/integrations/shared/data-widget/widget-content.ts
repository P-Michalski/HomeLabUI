export type RowStatus = 'good' | 'warning' | 'bad' | 'idle';
export type MessageTone = 'good' | 'warning' | 'bad' | 'muted';

export interface Tile {
  label: string;
  value: string;
  detail?: string;
}

export interface Row {
  title: string;
  subtitle?: string;
  status?: RowStatus;
  meta?: string[];
  tooltip?: string;
  /** Draws a small bar under the row, from 0 to 100. */
  barPercent?: number;
}

export type WidgetContent =
  | {kind: 'tiles'; heading?: string; tiles: Tile[]; minTileWidth?: number}
  | {kind: 'rows'; summary?: string; rows: Row[]; emptyText: string}
  | {kind: 'message'; icon: string; tone: MessageTone; text: string; detail?: string};

/** Turns the data of one widget into what it shows. The data shape depends on the view. */
export type Presenter = (view: string, data: any) => WidgetContent;

export function percentOf(used: number, total: number): number {
  return total > 0 ? Math.min(used / total * 100, 100) : 0;
}

export function shortDateTime(epochSeconds: number | null | undefined): string {
  if (!epochSeconds) {
    return '-';
  }
  return new Date(epochSeconds * 1000).toLocaleString('en-GB', {day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'});
}
