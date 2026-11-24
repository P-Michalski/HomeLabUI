import {Row, RowStatus, Tile, WidgetContent} from '../shared/data-widget/widget-content';

const STATUSES: RowStatus[] = ['good', 'warning', 'bad', 'idle'];

/**
 * Plugin widgets: the server already turned the service's answers into tiles or rows, so this only checks the shape
 * and fills in what is missing.
 */
export function presentPlugin(_view: string, data: any): WidgetContent {
  if (data?.kind === 'tiles' && Array.isArray(data.tiles)) {
    return {kind: 'tiles', heading: data.heading ?? undefined, minTileWidth: 90,
      tiles: data.tiles.map((tile: any): Tile => ({label: String(tile.label ?? ''), value: String(tile.value ?? '-'), detail: tile.detail ?? undefined}))};
  }
  if (data?.kind === 'rows' && Array.isArray(data.rows)) {
    return {kind: 'rows', summary: data.summary ?? undefined, emptyText: data.emptyText ?? 'Nothing to show',
      rows: data.rows.map((row: any): Row => ({
        title: String(row.title ?? '-'),
        subtitle: row.subtitle ?? undefined,
        status: STATUSES.includes(row.status) ? row.status : undefined,
        meta: Array.isArray(row.meta) && row.meta.length ? row.meta.map(String) : undefined,
      }))};
  }
  return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
}
