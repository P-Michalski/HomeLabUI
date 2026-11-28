import {Row, RowStatus, shortDateTime, WidgetAction, WidgetContent} from '../shared/data-widget/widget-content';
import {formatBytes, formatPercent} from '../shared/format';

const WEEK = 7 * 86_400;
const TASK_NAMES: Record<string, string> = {
  backup: 'Backup', verify: 'Verify', verificationjob: 'Verify job', garbage_collection: 'Garbage collection', prune: 'Prune',
  prunejob: 'Prune job', syncjob: 'Sync', reader: 'Restore', 'tape-backup': 'Tape backup',
};

function ago(epochSeconds: number | null | undefined): number {
  return epochSeconds ? Date.now() / 1000 - epochSeconds : Number.POSITIVE_INFINITY;
}

function taskStatus(status: string | null): RowStatus {
  if (status === null) return 'warning';
  if (status === 'OK') return 'good';
  return status.startsWith('WARNINGS') ? 'warning' : 'bad';
}

function datastoreActions(name: string): WidgetAction[] {
  return [
    {label: 'Garbage collection', icon: 'pi-trash', action: 'gc', params: {datastore: name}, confirm: `Start garbage collection on ${name}?`},
    {label: 'Verify', icon: 'pi-check-square', action: 'verify', params: {datastore: name}, confirm: `Verify all backups on ${name}?`},
  ];
}

export function presentPbs(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 110, heading: data.version ? `Version ${data.version}` : undefined, tiles: [
        {label: 'Datastores', value: String(data.datastores), detail: data.highestUsage === null ? undefined : `${formatPercent(data.highestUsage)} used at most`},
        {label: 'Backup groups', value: String(data.groups)},
        {label: 'Snapshots', value: String(data.snapshots)},
        {label: 'Last backup', value: data.lastBackup ? shortDateTime(data.lastBackup) : '-'},
        {label: 'Failed tasks', value: String(data.failedTasks), detail: 'Last 24 hours'},
      ]};
    case 'datastores':
      return {kind: 'rows', emptyText: 'No datastores', rows: data.map((store: any): Row => {
        const share = store.total > 0 ? store.used / store.total * 100 : 0;
        return {
          title: store.name,
          subtitle: store.error ?? (store.lastGarbageCollection ? `Garbage collection ${shortDateTime(store.lastGarbageCollection)}` : undefined),
          status: store.error ? 'bad' : share >= 90 ? 'warning' : 'good',
          meta: [`${formatBytes(store.used)} / ${formatBytes(store.total)}`],
          tooltip: store.estimatedFull ? `Full around ${shortDateTime(store.estimatedFull)}` : undefined,
          barPercent: share,
          actions: store.error ? [] : datastoreActions(store.name),
        };
      })};
    case 'groups':
      return {kind: 'rows', summary: `${data.length} groups`, emptyText: 'No backups yet', rows: data.map((group: any): Row => ({
        title: `${group.type}/${group.id}`,
        subtitle: [group.datastore, group.comment].filter(Boolean).join(' · '),
        status: ago(group.lastBackup) > WEEK ? 'warning' : 'good',
        meta: [`${group.snapshots} snapshots`, group.lastBackup ? shortDateTime(group.lastBackup) : '-'],
        tooltip: group.owner ?? undefined,
      }))};
    case 'tasks':
      return {kind: 'rows', emptyText: 'No tasks yet', rows: data.map((task: any): Row => ({
        title: TASK_NAMES[task.type] ?? task.type,
        subtitle: task.target ?? undefined,
        status: taskStatus(task.status),
        meta: [task.status === null ? 'Running' : task.status === 'OK' ? 'OK' : task.status, shortDateTime(task.started)],
        tooltip: task.user ?? undefined,
      }))};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
