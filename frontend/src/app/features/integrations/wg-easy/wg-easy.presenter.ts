import {Row, RowStatus, shortDateTime, WidgetAction, WidgetContent} from '../shared/data-widget/widget-content';
import {formatBytes} from '../shared/format';

function size(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KiB` : formatBytes(bytes);
}

function clientStatus(client: any): RowStatus {
  if (!client.enabled) return 'idle';
  if (client.expired) return 'warning';
  return client.connected ? 'good' : 'idle';
}

function actions(client: any): WidgetAction[] {
  const params = {id: client.id};
  return client.enabled
    ? [{label: 'Disable', icon: 'pi-ban', action: 'disable', params, confirm: `Disable ${client.name}? It will not be able to connect.`, danger: true}]
    : [{label: 'Enable', icon: 'pi-check', action: 'enable', params, confirm: `Enable ${client.name}?`}];
}

export function presentWgEasy(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 90,
        heading: [data.version ? `wg-easy ${data.version}` : null, data.updateAvailable && data.latestVersion ? `Update to ${data.latestVersion}` : null]
          .filter(Boolean).join(' · ') || undefined,
        tiles: [
          {label: 'Connected now', value: `${data.connected}/${data.enabled}`, detail: 'Enabled clients'},
          {label: 'Clients', value: String(data.clients)},
          {label: 'Received', value: size(data.received)},
          {label: 'Sent', value: size(data.sent)},
        ]};
    case 'clients':
      return {kind: 'rows', emptyText: 'No clients', rows: data.map((client: any): Row => ({
        title: client.name,
        subtitle: client.address ?? undefined,
        status: clientStatus(client),
        meta: [
          client.expired ? 'Expired' : !client.enabled ? 'Disabled' : client.connected ? 'Connected' : 'Not connected',
          ...(client.lastHandshake ? [shortDateTime(client.lastHandshake)] : []),
        ],
        tooltip: `↓ ${size(client.received)} · ↑ ${size(client.sent)}`,
        actions: actions(client),
      }))};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
