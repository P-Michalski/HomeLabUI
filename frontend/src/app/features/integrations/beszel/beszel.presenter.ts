import {Row, RowStatus, WidgetContent} from '../shared/data-widget/widget-content';
import {formatDuration, formatPercent} from '../shared/format';

/** Beszel's own machine states. */
const STATES: Record<string, {label: string; status: RowStatus}> = {
  up: {label: 'Up', status: 'good'},
  down: {label: 'Down', status: 'bad'},
  paused: {label: 'Paused', status: 'idle'},
  pending: {label: 'Waiting for the agent', status: 'idle'},
};

const percent = (label: string, value: number | null | undefined) => value == null ? null : `${label} ${formatPercent(value)}`;

function systemRow(system: any): Row {
  const state = STATES[system.status] ?? {label: system.status, status: 'idle' as RowStatus};
  const up = system.status === 'up';
  return {
    title: system.name,
    subtitle: system.host,
    status: state.status,
    meta: up
      ? [percent('CPU', system.cpu), percent('RAM', system.memory), percent('Disk', system.disk),
        system.outdatedAgent ? 'Agent update' : null].filter(Boolean) as string[]
      : [state.label],
    barPercent: up && system.memory != null ? system.memory : undefined,
    tooltip: [system.uptimeSeconds ? `Up ${formatDuration(system.uptimeSeconds)}` : null,
      system.load?.length ? `Load ${system.load.map((value: number) => value.toFixed(2)).join(' ')}` : null,
      system.agentVersion ? `Agent ${system.agentVersion}` : null].filter(Boolean).join(' · ') || undefined,
  };
}

/** Thresholds are in the unit of what the alert watches: percent for usage, °C, MB/s, or minutes down for Status. */
function threshold(alert: any): string | null {
  if (alert.value == null || alert.name === 'Status') return null;
  const value = Number.isInteger(alert.value) ? String(alert.value) : alert.value.toFixed(1);
  const unit = alert.name === 'Temperature' ? ' °C' : alert.name === 'Bandwidth' ? ' MB/s' : alert.name === 'LoadAvg1' || alert.name === 'LoadAvg5' || alert.name === 'LoadAvg15' ? '' : '%';
  return `> ${value}${unit}`;
}

export function presentBeszel(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview':
      return {kind: 'tiles', minTileWidth: 100, tiles: [
        {label: 'Up', value: `${data.up}/${data.systems}`, detail: data.paused ? `${data.paused} paused` : undefined},
        {label: 'Down', value: String(data.down)},
        {label: 'Average CPU', value: formatPercent(data.averageCpu)},
        {label: 'Busiest memory', value: data.highestMemory == null ? '-' : formatPercent(data.highestMemory), detail: data.highestMemorySystem ?? undefined},
        {label: 'Alerts', value: String(data.alertsTriggered)},
        {label: 'Hub', value: data.hubVersion ?? '-'},
      ]};
    case 'systems':
      return {kind: 'rows', summary: `${data.filter((system: any) => system.status === 'up').length} of ${data.length} up`,
        emptyText: 'No systems', rows: data.map(systemRow)};
    case 'containers':
      return {kind: 'rows', emptyText: 'No containers', rows: data.map((container: any): Row => ({
        title: container.name,
        subtitle: container.system,
        meta: [percent('CPU', container.cpu)!, `${Math.round(container.memoryMb)} MB`],
      }))};
    case 'alerts':
      return {kind: 'rows', summary: `${data.filter((alert: any) => alert.triggered).length} of ${data.length} firing`,
        emptyText: 'No alert rules', rows: data.map((alert: any): Row => ({
          title: alert.name,
          subtitle: alert.system,
          status: alert.triggered ? 'warning' : 'good',
          meta: [alert.triggered ? 'Firing' : 'OK', threshold(alert), alert.minutes > 1 ? `For ${alert.minutes} min` : null].filter(Boolean) as string[],
        }))};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
