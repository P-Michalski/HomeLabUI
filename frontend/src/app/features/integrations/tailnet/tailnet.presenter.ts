import {Row, RowStatus, shortDateTime, WidgetContent} from '../shared/data-widget/widget-content';

const WEEK = 7 * 24 * 3600;

/** Headscale and Tailscale share one model; Headscale leaves the client version and updates out. */
function nodeStatus(node: any, now: number): RowStatus {
  if (node.expires !== null && node.expires !== undefined && node.expires <= now) return 'bad';
  if (node.authorized === false) return 'warning';
  if (node.expires !== null && node.expires !== undefined && node.expires <= now + WEEK) return 'warning';
  if (!node.online) return node.tags?.length ? 'warning' : 'idle';
  return 'good';
}

function keyMeta(node: any, now: number): string[] {
  if (node.expires === null || node.expires === undefined) return [];
  return [node.expires <= now ? 'Key expired' : `Key expires ${shortDateTime(node.expires)}`];
}

export function presentTailnet(view: string, data: any, now = Math.floor(Date.now() / 1000)): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 90, heading: data.version ? `Headscale ${data.version}` : undefined, tiles: [
        {label: 'Nodes', value: `${data.online}/${data.nodes}`, detail: 'Online'},
        {label: 'Users', value: String(data.users)},
        {label: 'Keys expiring', value: String(data.expiringSoon), detail: 'Within a week'},
        ...(data.expired ? [{label: 'Keys expired', value: String(data.expired)}] : []),
        ...(data.updatesAvailable !== null && data.updatesAvailable !== undefined ? [{label: 'Client updates', value: String(data.updatesAvailable)}] : []),
      ]};
    case 'nodes':
      return {kind: 'rows', emptyText: 'No nodes', rows: data.map((node: any): Row => ({
        title: node.name,
        subtitle: [node.user, node.addresses?.[0], node.os].filter(Boolean).join(' · ') || undefined,
        status: nodeStatus(node, now),
        meta: [
          ...(node.authorized === false ? ['Waiting for approval'] : []),
          node.online ? 'Online' : node.lastSeen ? `Seen ${shortDateTime(node.lastSeen)}` : 'Offline',
          ...keyMeta(node, now),
          ...(node.updateAvailable ? ['Update available'] : []),
        ],
        tooltip: [node.clientVersion ? `Tailscale ${node.clientVersion}` : null, node.tags?.length ? node.tags.join(', ') : null,
          node.addresses?.length > 1 ? node.addresses.join(', ') : null].filter(Boolean).join(' · ') || undefined,
      }))};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
