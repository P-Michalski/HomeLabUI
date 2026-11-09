import {Row, RowStatus, WidgetContent} from '../shared/data-widget/widget-content';

function updateText(container: any): string {
  return container.updateKind === 'digest' ? 'New image digest' : `${container.current} → ${container.available}`;
}

function updateStatus(container: any): RowStatus {
  return container.difference === 'major' ? 'bad' : 'warning';
}

export function presentWud(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 110, tiles: [
        {label: 'Updates', value: String(data.updates)},
        {label: 'Containers', value: String(data.containers), detail: `${data.running} running`},
        {label: 'Watchers', value: String(data.watchers)},
        {label: 'Triggers', value: String(data.triggers), detail: `WUD ${data.version}`},
      ]};
    case 'updates': {
      const updates = data.filter((container: any) => container.updateAvailable);
      if (updates.length === 0) {
        return {kind: 'message', icon: 'pi-check-circle', tone: 'good', text: 'Everything is up to date'};
      }
      return {kind: 'rows', summary: `${updates.length} ${updates.length === 1 ? 'update' : 'updates'}`, emptyText: '', rows: updates.map((container: any): Row => ({
        title: container.name,
        subtitle: container.image ?? undefined,
        status: updateStatus(container),
        meta: [updateText(container)],
        tooltip: container.difference ? `${container.difference} update` : '',
      }))};
    }
    case 'containers':
      return {kind: 'rows', summary: `${data.length} ${data.length === 1 ? 'container' : 'containers'}`, emptyText: 'No containers watched', rows: data.map((container: any): Row => ({
        title: container.name,
        subtitle: container.image ?? undefined,
        status: container.error ? 'bad' : container.updateAvailable ? updateStatus(container) : container.status === 'running' ? 'good' : 'idle',
        meta: [container.updateAvailable ? updateText(container) : container.current ?? '-'],
        tooltip: container.error ?? '',
      }))};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
