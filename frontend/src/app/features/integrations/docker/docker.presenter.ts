import {Row, RowStatus, WidgetAction, WidgetContent} from '../shared/data-widget/widget-content';
import {formatBytes} from '../shared/format';

/** How a container is doing: stopped cleanly is idle, stopped with an error code or unhealthy is bad. */
export function containerState(container: any): {label: string; status: RowStatus} {
  const exit = /Exited \((\d+)\)/.exec(container.status ?? '');
  switch (container.state) {
    case 'running':
      if (container.health === 'unhealthy') return {label: 'Unhealthy', status: 'bad'};
      if (container.health === 'starting') return {label: 'Starting', status: 'warning'};
      return {label: container.health === 'healthy' ? 'Healthy' : 'Running', status: 'good'};
    case 'exited':
      return exit && exit[1] !== '0' ? {label: `Failed (exit ${exit[1]})`, status: 'bad'} : {label: 'Stopped', status: 'idle'};
    case 'restarting': return {label: 'Restarting', status: 'warning'};
    case 'paused': return {label: 'Paused', status: 'idle'};
    case 'created': return {label: 'Created', status: 'idle'};
    case 'dead': return {label: 'Dead', status: 'bad'};
    default: return {label: container.state ?? 'Unknown', status: 'idle'};
  }
}

function actions(container: any): WidgetAction[] {
  const params = {id: container.id};
  if (container.state === 'running') {
    return [
      {label: 'Restart', icon: 'pi-refresh', action: 'restart', params, confirm: `Restart ${container.name}?`},
      {label: 'Stop', icon: 'pi-stop', action: 'stop', params, confirm: `Stop ${container.name}?`, danger: true},
    ];
  }
  return [{label: 'Start', icon: 'pi-play', action: 'start', params, confirm: `Start ${container.name}?`}];
}

export function presentDocker(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 90,
        heading: [data.name, data.version ? `Docker ${data.version}` : null, data.operatingSystem].filter(Boolean).join(' · '),
        tiles: [
          {label: 'Running', value: `${data.running}/${data.containers}`},
          {label: 'Stopped', value: String(data.stopped)},
          {label: 'Unhealthy', value: String(data.unhealthy)},
          {label: 'Images', value: String(data.images)},
          {label: 'CPU', value: String(data.cpus), detail: data.memory ? formatBytes(data.memory) : undefined},
        ]};
    case 'containers':
      return {kind: 'rows', summary: `${data.filter((c: any) => c.state === 'running').length} of ${data.length} running`, emptyText: 'No containers',
        rows: data.map((container: any): Row => {
          const state = containerState(container);
          return {
            title: container.name,
            subtitle: [container.image, ...container.ports.map((port: number) => `:${port}`)].join(' '),
            status: state.status,
            meta: [state.label, ...(container.project ? [container.project] : [])],
            tooltip: container.status ?? undefined,
            actions: actions(container),
          };
        })};
    case 'stacks':
      return {kind: 'rows', emptyText: 'No Docker Compose projects', rows: data.map((stack: any): Row => ({
        title: stack.name,
        subtitle: stack.services.join(', '),
        status: stack.running === stack.total ? 'good' : stack.running === 0 ? 'bad' : 'warning',
        meta: [`${stack.running}/${stack.total} running`],
      }))};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
