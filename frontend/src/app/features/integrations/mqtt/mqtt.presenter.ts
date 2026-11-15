import {Row, WidgetContent} from '../shared/data-widget/widget-content';
import {formatBytes, formatDuration} from '../shared/format';

/** Retained values are small; formatBytes would round them to 0 MiB. */
function size(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KiB` : formatBytes(bytes);
}

function known(value: number | null | undefined): boolean {
  return value !== null && value !== undefined;
}

export function presentMqtt(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 90, heading: data.broker ?? undefined, tiles: [
        ...(known(data.clientsConnected) ? [{label: 'Clients', value: String(data.clientsConnected), detail: 'Connected now'}] : []),
        ...(known(data.receivedPerMinute) ? [{label: 'Messages', value: String(Math.round(data.receivedPerMinute)), detail: 'Received per minute'}] : []),
        {label: 'Topics', value: String(data.topics), detail: known(data.retainedMessages) ? `${data.retainedMessages} retained` : undefined},
        {label: 'Devices', value: `${data.devices - data.devicesOffline}/${data.devices}`, detail: 'Online'},
        ...(known(data.uptimeSeconds) ? [{label: 'Uptime', value: formatDuration(data.uptimeSeconds)}] : []),
      ]};
    case 'devices':
      return {kind: 'rows', emptyText: 'No availability topics', rows: data.map((device: any): Row => ({
        title: device.name,
        subtitle: device.topic,
        status: device.online ? 'good' : 'bad',
        meta: [device.online ? 'Online' : 'Offline'],
      }))};
    case 'topics':
      return {kind: 'rows', summary: `${data.length} retained topics`, emptyText: 'No retained messages', rows: data.map((topic: any): Row => ({
        title: topic.topic,
        subtitle: topic.preview ?? undefined,
        meta: [topic.preview === null ? `Binary, ${size(topic.bytes)}` : size(topic.bytes)],
        tooltip: topic.preview ?? undefined,
      }))};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
