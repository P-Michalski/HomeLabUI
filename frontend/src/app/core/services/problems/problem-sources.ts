import {IntegrationType} from '../../models/integrations/integration.model';
import {DATA_WIDGET_PRESENTERS} from '../../../features/integrations/shared/data-widget/presenters';
import {Row} from '../../../features/integrations/shared/data-widget/widget-content';

export type ProblemSeverity = 'bad' | 'warning';

/** One thing that needs attention, found in one integration. */
export interface FoundProblem {
  severity: ProblemSeverity;
  title: string;
  detail?: string;
}

/**
 * Where to look for problems: a widget type whose data lists alerts or failures, and how to read it.
 * Most reuse the dashboard's own presenter, so a problem looks the same here as in its widget.
 */
interface ProblemSource {
  widgetType: string;
  read: (data: unknown) => FoundProblem[];
}

function fromPresenter(type: IntegrationType, view: string) {
  return (data: unknown): FoundProblem[] => {
    const content = DATA_WIDGET_PRESENTERS[type]?.(view, data);
    if (!content || content.kind !== 'rows') return [];
    return content.rows
      .filter((row): row is Row & {status: ProblemSeverity} => row.status === 'bad' || row.status === 'warning')
      .map(row => ({
        severity: row.status,
        title: row.title,
        detail: [row.subtitle, ...(row.meta ?? [])].filter(Boolean).join(' · ') || undefined,
      }));
  };
}

function presenter(type: IntegrationType, widgetType: string, view: string): ProblemSource {
  return {widgetType, read: fromPresenter(type, view)};
}

interface KumaMonitor {
  name: string;
  status: string;
  type?: string;
}

interface TrueNasAlert {
  level: string;
  message: string;
  dismissed?: boolean;
}

export const PROBLEM_SOURCES: Partial<Record<IntegrationType, ProblemSource[]>> = {
  [IntegrationType.ALERTMANAGER]: [presenter(IntegrationType.ALERTMANAGER, 'ALERTMANAGER_ALERTS', 'alerts')],
  [IntegrationType.PROMETHEUS]: [
    presenter(IntegrationType.PROMETHEUS, 'PROMETHEUS_ALERTS', 'alerts'),
    presenter(IntegrationType.PROMETHEUS, 'PROMETHEUS_DOWN_TARGETS', 'down-targets'),
  ],
  [IntegrationType.PULSE]: [presenter(IntegrationType.PULSE, 'PULSE_ALERTS', 'alerts')],
  [IntegrationType.CHANGEDETECTION]: [presenter(IntegrationType.CHANGEDETECTION, 'CHANGEDETECTION_ERRORS', 'errors')],
  [IntegrationType.N8N]: [presenter(IntegrationType.N8N, 'N8N_FAILED_EXECUTIONS', 'failed-executions')],
  [IntegrationType.QBITTORRENT]: [presenter(IntegrationType.QBITTORRENT, 'QBITTORRENT_PROBLEMS', 'problems')],
  [IntegrationType.TRANSMISSION]: [presenter(IntegrationType.TRANSMISSION, 'TRANSMISSION_PROBLEMS', 'problems')],
  [IntegrationType.SYNCTHING]: [presenter(IntegrationType.SYNCTHING, 'SYNCTHING_ERRORS', 'errors')],
  [IntegrationType.TRAEFIK]: [presenter(IntegrationType.TRAEFIK, 'TRAEFIK_PROBLEMS', 'problems')],
  [IntegrationType.UPTIME_KUMA]: [{
    widgetType: 'UPTIME_KUMA_PROBLEMS',
    read: data => ((data as KumaMonitor[]) ?? [])
      .filter(monitor => monitor.status === 'DOWN' || monitor.status === 'PENDING')
      .map(monitor => ({
        severity: monitor.status === 'DOWN' ? 'bad' : 'warning',
        title: monitor.name,
        detail: monitor.status === 'DOWN' ? 'DOWN' : 'PENDING',
      })),
  }],
  [IntegrationType.TRUENAS]: [{
    widgetType: 'TRUENAS_ALERTS',
    read: data => ((data as TrueNasAlert[]) ?? [])
      .filter(alert => !alert.dismissed && ['CRITICAL', 'ALERT', 'EMERGENCY', 'ERROR', 'WARNING'].includes(alert.level))
      .map(alert => ({
        severity: alert.level === 'WARNING' ? 'warning' : 'bad',
        title: alert.message,
        detail: alert.level,
      })),
  }],
};
