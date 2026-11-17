import {chartContent, Row, RowStatus, WidgetContent} from '../shared/data-widget/widget-content';
import {formatDuration} from '../shared/format';

/** NUT status flags, in the order they are worth mentioning. */
const FLAGS: Record<string, {label: string; status: RowStatus}> = {
  FSD: {label: 'Shutting down', status: 'bad'},
  OFF: {label: 'Output off', status: 'bad'},
  OVER: {label: 'Overloaded', status: 'bad'},
  LB: {label: 'Low battery', status: 'bad'},
  OB: {label: 'On battery', status: 'warning'},
  RB: {label: 'Replace battery', status: 'warning'},
  BYPASS: {label: 'On bypass', status: 'warning'},
  CAL: {label: 'Calibrating', status: 'warning'},
  TEST: {label: 'Testing', status: 'good'},
  OL: {label: 'On mains', status: 'good'},
  CHRG: {label: 'Charging', status: 'good'},
  DISCHRG: {label: 'Discharging', status: 'good'},
  TRIM: {label: 'Lowering voltage', status: 'good'},
  BOOST: {label: 'Raising voltage', status: 'good'},
};
const RANK: RowStatus[] = ['idle', 'good', 'warning', 'bad'];

/** The worst state among the flags, and their labels from the most to the least important. */
export function upsState(flags: string[]): {status: RowStatus; labels: string[]} {
  const known = Object.keys(FLAGS).filter(flag => flags.includes(flag));
  const status = known.reduce<RowStatus>((worst, flag) => RANK.indexOf(FLAGS[flag].status) > RANK.indexOf(worst) ? FLAGS[flag].status : worst, 'idle');
  return {status: known.length ? status : 'idle', labels: known.length ? known.map(flag => FLAGS[flag].label) : ['Unknown state']};
}

function number(value: number | null | undefined, unit: string, digits = 0): string | null {
  return value === null || value === undefined ? null : `${value.toFixed(digits)}${unit}`;
}

function title(ups: any): string {
  return ups.description || ups.name;
}

export function presentNut(view: string, data: any): WidgetContent {
  switch (view) {
    case 'list':
      return {kind: 'rows', summary: data.length === 1 ? undefined : `${data.length} UPS`, emptyText: 'No UPS on this NUT server',
        rows: data.map((ups: any): Row => {
          const state = upsState(ups.status);
          return {
            title: title(ups),
            subtitle: [ups.manufacturer, ups.model].filter(Boolean).join(' ') || ups.name,
            status: state.status,
            meta: [state.labels[0], number(ups.charge, '% battery'), ups.runtime ? `${formatDuration(ups.runtime)} left` : null,
              number(ups.load, '% load')].filter((part): part is string => part !== null),
            tooltip: state.labels.length > 1 ? state.labels.join(' · ') : undefined,
            barPercent: ups.charge ?? undefined,
          };
        })};
    case 'ups': {
      const ups = data.ups;
      const state = upsState(ups.status);
      const watts = ups.load !== null && ups.nominalPower ? Math.round(ups.load * ups.nominalPower / 100) : null;
      // The state and the self-test are words, too long for a tile, so they lead the heading.
      return {kind: 'tiles', minTileWidth: 100, heading: [...state.labels, ups.testResult ? `Self-test: ${ups.testResult}` : null].filter(Boolean).join(' · '),
        tiles: [
          ...(ups.charge !== null ? [{label: 'Battery', value: `${Math.round(ups.charge)}%`, detail: ups.runtime ? `${formatDuration(ups.runtime)} left` : undefined}] : []),
          ...(ups.load !== null ? [{label: 'Load', value: `${Math.round(ups.load)}%`, detail: watts !== null ? `${watts} W` : undefined}] : []),
          ...(ups.inputVoltage !== null ? [{label: 'Input', value: `${Math.round(ups.inputVoltage)} V`}] : []),
          ...(ups.outputVoltage !== null ? [{label: 'Output', value: `${Math.round(ups.outputVoltage)} V`}] : []),
          ...(ups.temperature !== null ? [{label: 'Temperature', value: `${ups.temperature.toFixed(1)} °C`}] : []),
        ]};
    }
    case 'history':
      return chartContent(data, 'Battery and load', value => `${Math.round(value)}%`, 100);
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
