import {Row, RowStatus, shortDateTime, WidgetAction, WidgetContent} from '../shared/data-widget/widget-content';
import {formatDuration} from '../shared/format';

const STATES: Record<string, {label: string; status: RowStatus}> = {
  up: {label: 'Up', status: 'good'},
  grace: {label: 'Late', status: 'warning'},
  down: {label: 'Down', status: 'bad'},
  new: {label: 'Waiting for the first ping', status: 'idle'},
  paused: {label: 'Paused', status: 'idle'},
};

function schedule(check: any): string | undefined {
  if (check.schedule) return check.timeZone ? `${check.schedule} (${check.timeZone})` : check.schedule;
  return check.period ? `Every ${formatDuration(check.period)}` : undefined;
}

function actions(check: any): WidgetAction[] {
  if (!check.canControl) return [];
  return check.status === 'paused'
    ? [{label: 'Resume', icon: 'pi-play', action: 'resume', params: {id: check.id}, confirm: `Resume ${check.name}?`}]
    : [{label: 'Pause', icon: 'pi-pause', action: 'pause', params: {id: check.id}, confirm: `Pause ${check.name}? It will not alert until it is resumed or pinged.`, danger: true}];
}

export function presentHealthchecks(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 90, tiles: [
        {label: 'Up', value: `${data.up}/${data.checks}`, detail: data.running ? `${data.running} running` : undefined},
        {label: 'Late', value: String(data.late)},
        {label: 'Down', value: String(data.down)},
        {label: 'Paused', value: String(data.paused)},
        ...(data.waiting ? [{label: 'New', value: String(data.waiting), detail: 'No ping yet'}] : []),
      ]};
    case 'checks':
      return {kind: 'rows', summary: `${data.filter((check: any) => check.status === 'up').length} of ${data.length} up`, emptyText: 'No checks',
        rows: data.map((check: any): Row => {
          const state = STATES[check.status] ?? {label: check.status, status: 'idle' as RowStatus};
          return {
            title: check.name,
            subtitle: schedule(check),
            status: state.status,
            meta: [check.running ? 'Running' : state.label, check.lastPing ? `Last ping ${shortDateTime(check.lastPing)}` : 'Never pinged'],
            tooltip: [check.description, check.tags.length ? check.tags.map((tag: string) => `#${tag}`).join(' ') : null,
              check.nextPing ? `Next ping ${shortDateTime(check.nextPing)}` : null].filter(Boolean).join(' · ') || undefined,
            actions: actions(check),
          };
        })};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
