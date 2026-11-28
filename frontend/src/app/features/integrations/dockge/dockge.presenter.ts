import {Row, RowStatus, WidgetAction, WidgetContent} from '../shared/data-widget/widget-content';

const STATUS: Record<string, {label: string; status: RowStatus}> = {
  RUNNING: {label: 'Running', status: 'good'},
  STOPPED: {label: 'Stopped', status: 'bad'},
  CREATED: {label: 'Not started', status: 'idle'},
  UNKNOWN: {label: 'Unknown', status: 'idle'},
};

/** Start a stopped stack; restart or stop a running one. Dockge only controls the stacks it manages. */
function controls(stack: any): WidgetAction[] {
  if (!stack.managed) return [];
  const params = {stack: stack.name};
  if (stack.status === 'RUNNING') {
    return [
      {label: 'Restart', icon: 'pi-refresh', action: 'restart', params, confirm: 'Restart this stack?'},
      {label: 'Stop', icon: 'pi-stop', action: 'stop', params, confirm: 'Stop this stack? Its containers will be stopped.', danger: true},
    ];
  }
  return [{label: 'Start', icon: 'pi-play', action: 'start', params, confirm: 'Start this stack?'}];
}

export function presentDockge(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 90,
        heading: [data.version ? `Dockge ${data.version}` : null, data.updateAvailable && data.latestVersion ? `Update to ${data.latestVersion}` : null]
          .filter(Boolean).join(' · ') || undefined,
        tiles: [
          {label: 'Stacks', value: String(data.stacks)},
          {label: 'Running', value: String(data.running)},
          {label: 'Stopped', value: String(data.stopped)},
          {label: 'Not managed', value: String(data.notManaged)},
        ]};
    case 'stacks':
      return {kind: 'rows', summary: `${data.filter((stack: any) => stack.status === 'RUNNING').length} of ${data.length} running`,
        emptyText: 'No stacks', rows: data.map((stack: any): Row => {
          const status = STATUS[stack.status] ?? STATUS['UNKNOWN'];
          return {
            title: stack.name,
            subtitle: stack.tags?.length ? stack.tags.join(', ') : undefined,
            status: status.status,
            meta: [status.label, stack.managed ? null : 'Not managed'].filter(Boolean) as string[],
            actions: controls(stack),
          };
        })};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
