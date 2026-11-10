import {formatBytes} from '../shared/format';
import {chartContent} from '../shared/data-widget/widget-content';
import {Row, RowStatus, WidgetAction, WidgetContent} from '../shared/data-widget/widget-content';

const ENVIRONMENT_TYPES: Record<number, string> = {1: 'Docker', 2: 'Docker agent', 3: 'Azure', 4: 'Edge agent', 5: 'Kubernetes', 6: 'Kubernetes agent', 7: 'Kubernetes edge'};
const STACK_TYPES: Record<number, string> = {1: 'Swarm', 2: 'Compose', 3: 'Kubernetes'};

function containerStatus(container: any): RowStatus {
  if (container.health === 'unhealthy' || container.state === 'dead') {
    return 'bad';
  }
  if (container.state === 'running') {
    return container.health === 'starting' ? 'warning' : 'good';
  }
  return 'idle';
}

function containerActions(container: any): WidgetAction[] {
  const params = {endpointId: container.endpointId, containerId: container.id};
  if (container.state !== 'running') {
    return [{label: 'Start', icon: 'pi-play', action: 'start', params, confirm: `Start ${container.name}?`}];
  }
  return [
    {label: 'Restart', icon: 'pi-refresh', action: 'restart', params, confirm: `Restart ${container.name}?`},
    {label: 'Stop', icon: 'pi-stop', action: 'stop', params, confirm: `Stop ${container.name}?`, danger: true},
  ];
}

function containerRow(container: any): Row {
  return {
    actions: containerActions(container),
    title: container.name,
    subtitle: container.environment,
    status: containerStatus(container),
    meta: [container.status ?? container.state],
    tooltip: container.image ?? '',
  };
}

export function presentPortainer(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 110, tiles: [
        {label: 'Environments', value: String(data.environments), detail: data.environmentsDown > 0 ? `${data.environmentsDown} down` : undefined},
        {label: 'Running', value: String(data.running)},
        {label: 'Stopped', value: String(data.stopped)},
        {label: 'Unhealthy', value: String(data.unhealthy)},
        {label: 'Stacks', value: String(data.stacks)},
        {label: 'Images', value: String(data.images), detail: data.updateAvailable ? 'Update available' : `Portainer ${data.version}`},
      ]};
    case 'environments':
      return {kind: 'rows', emptyText: 'No environments set up', rows: data.map((environment: any): Row => ({
        title: environment.name,
        subtitle: ENVIRONMENT_TYPES[environment.type] ?? undefined,
        status: environment.up ? 'good' : 'bad',
        meta: [`${environment.running} running`, `${environment.stopped} stopped`],
        tooltip: environment.dockerVersion ? `Docker ${environment.dockerVersion} · ${environment.cpus} CPUs · ${formatBytes(environment.memory)}` : '',
      }))};
    case 'stacks':
      return {kind: 'rows', emptyText: 'No stacks deployed', rows: data.map((stack: any): Row => ({
        title: stack.name,
        subtitle: STACK_TYPES[stack.type] ?? undefined,
        status: stack.active ? 'good' : 'idle',
        meta: [stack.environment ?? '-'],
      }))};
    case 'containers':
      return {kind: 'rows', summary: `${data.length} ${data.length === 1 ? 'container' : 'containers'}`, rows: data.map(containerRow), emptyText: 'No containers found'};
    case 'stopped-containers': {
      const stopped = data.filter((container: any) => container.state !== 'running' || container.health === 'unhealthy');
      if (stopped.length === 0) {
        return {kind: 'message', icon: 'pi-check-circle', tone: 'good', text: 'All containers are running'};
      }
      return {kind: 'rows', rows: stopped.map(containerRow), emptyText: ''};
    }
    case 'history':
      return chartContent(data, 'Containers', (value: number) => String(Math.round(value)), null);
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
