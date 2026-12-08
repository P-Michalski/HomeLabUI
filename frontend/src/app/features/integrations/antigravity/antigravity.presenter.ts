import {Row, shortDateTime, WidgetContent} from '../shared/data-widget/widget-content';
import {formatBytes} from '../shared/format';

/** Token counts in thousands or millions, as the API bills them. */
export function tokens(count: number | null | undefined): string {
  if (!count) return '0';
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
  return count >= 1000 ? `${Math.round(count / 1000)}k` : String(count);
}

function environmentRow(environment: any): Row {
  const local = environment.kind === 'LOCAL';
  const meta: string[] = [];
  if (environment.files != null) meta.push(`${environment.files} ${environment.files === 1 ? 'file' : 'files'}`);
  if (environment.sizeBytes) meta.push(formatBytes(environment.sizeBytes));
  meta.push(environment.lastAccessed ? `Used ${shortDateTime(environment.lastAccessed)}` : `Created ${shortDateTime(environment.created)}`);
  const name = environment.name ?? environment.id;
  return {
    title: name,
    subtitle: local ? 'Local computer' : 'Cloud sandbox',
    status: environment.status === 'active' ? 'good' : 'idle',
    meta,
    tooltip: environment.id,
    actions: [{
      label: 'Delete', icon: 'pi-trash', action: 'deleteEnvironment', params: {id: environment.id}, danger: true,
      confirm: local
        ? `Disconnect ${name}? Its key stops working and local tasks cannot use it any more.`
        : `Delete the sandbox of ${name}? Its files are gone afterwards.`,
    }],
  };
}

export function presentAntigravity(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 100, tiles: [
        {label: 'Running', value: String(data.running)},
        {label: 'Waiting for you', value: String(data.needsInput)},
        {label: 'To review', value: String(data.toReview)},
        {label: 'Failed', value: String(data.failed)},
        {label: 'Computers', value: String(data.localProjects), detail: `${data.cloudSandboxes} cloud ${data.cloudSandboxes === 1 ? 'sandbox' : 'sandboxes'}`},
        {label: 'Tokens', value: tokens(data.tokens30Days), detail: 'Last 30 days'},
      ]};
    case 'environments': {
      const local = data.filter((environment: any) => environment.kind === 'LOCAL');
      const cloud = data.filter((environment: any) => environment.kind !== 'LOCAL');
      return {
        kind: 'rows',
        summary: `${local.length} ${local.length === 1 ? 'computer' : 'computers'} · ${cloud.length} cloud ${cloud.length === 1 ? 'sandbox' : 'sandboxes'}`,
        emptyText: 'No sandboxes or computers yet',
        rows: [...local, ...cloud].map(environmentRow),
      };
    }
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
