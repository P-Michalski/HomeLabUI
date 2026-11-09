import {WidgetType} from '../models/integrations/widget.model';
import {IntegrationType} from '../models/integrations/integration.model';

export interface WidgetDefinition {
  type: WidgetType;
  integrationType: IntegrationType;
  name: string;
  category: string;
  defaultWidth: number;
  defaultHeight: number;
  description?: string;
}

export const WIDGET_CATALOG: WidgetDefinition[] = [
  {
    type: WidgetType.ADGUARD_STATUS,
    integrationType: IntegrationType.ADGUARD_HOME,
    name: 'AdGuard Status',
    category: 'Status',
    defaultWidth: 6,
    defaultHeight: 6,
    description: 'Shows protection state, pause time left, version and DNS service state.'
  },
  {
    type: WidgetType.ADGUARD_PROTECTION,
    integrationType: IntegrationType.ADGUARD_HOME,
    name: 'Protection Control',
    category: 'System',
    defaultWidth: 6,
    defaultHeight: 6,
    description: 'Turns protection off for a set time or until turned back on.'
  },
  {
    type: WidgetType.ADGUARD_STATS,
    integrationType: IntegrationType.ADGUARD_HOME,
    name: 'Global Statistics',
    category: 'Analytics',
    defaultWidth: 8,
    defaultHeight: 4,
    description: 'Displays the AdGuard statistics you choose.'
  },
  {
    type: WidgetType.ADGUARD_TOP_BLOCKED_DOMAINS,
    integrationType: IntegrationType.ADGUARD_HOME,
    name: 'Top Blocked Domains',
    category: 'Analytics',
    defaultWidth: 6,
    defaultHeight: 6,
    description: 'Lists the most frequently blocked domains.'
  },
  {
    type: WidgetType.ADGUARD_TOP_QUERIED_DOMAINS,
    integrationType: IntegrationType.ADGUARD_HOME,
    name: 'Top Queried Domains',
    category: 'Analytics',
    defaultWidth: 6,
    defaultHeight: 6,
    description: 'Lists the most frequently queried domains.'
  },
  {
    type: WidgetType.ADGUARD_TOP_UPSTREAMS,
    integrationType: IntegrationType.ADGUARD_HOME,
    name: 'Top Upstreams',
    category: 'Analytics',
    defaultWidth: 6,
    defaultHeight: 6,
    description: 'Lists upstream DNS servers by number of responses.'
  },
  {
    type: WidgetType.ADGUARD_AVG_RESPONSE_TIME,
    integrationType: IntegrationType.ADGUARD_HOME,
    name: 'Average Response Time',
    category: 'Analytics',
    defaultWidth: 6,
    defaultHeight: 6,
    description: 'Shows the average response time overall and per upstream.'
  },
  {
    type: WidgetType.ADGUARD_TOP_CLIENTS,
    integrationType: IntegrationType.ADGUARD_HOME,
    name: 'Top Clients',
    category: 'Analytics',
    defaultWidth: 6,
    defaultHeight: 6,
    description: 'Lists devices with the most queries.'
  },
  {
    type: WidgetType.ADGUARD_UPDATER,
    integrationType: IntegrationType.ADGUARD_HOME,
    name: 'Update Manager',
    category: 'System',
    defaultWidth: 4,
    defaultHeight: 4,
    description: 'Shows available AdGuard updates and installs them.'
  },
  // Uptime Kuma
  {
    type: WidgetType.UPTIME_KUMA_OVERVIEW,
    integrationType: IntegrationType.UPTIME_KUMA,
    name: 'Monitor Overview',
    category: 'Status',
    defaultWidth: 6,
    defaultHeight: 4,
    description: 'Counts monitors that are up, down, pending or in maintenance.'
  },
  {
    type: WidgetType.UPTIME_KUMA_MONITORS,
    integrationType: IntegrationType.UPTIME_KUMA,
    name: 'All Monitors',
    category: 'Status',
    defaultWidth: 6,
    defaultHeight: 5,
    description: 'Lists every monitor with its status and response time, problems first.'
  },
  {
    type: WidgetType.UPTIME_KUMA_PROBLEMS,
    integrationType: IntegrationType.UPTIME_KUMA,
    name: 'Monitor Problems',
    category: 'Status',
    defaultWidth: 6,
    defaultHeight: 4,
    description: 'Shows only monitors that are down or pending.'
  },
  {
    type: WidgetType.UPTIME_KUMA_UPTIME,
    integrationType: IntegrationType.UPTIME_KUMA,
    name: 'Uptime',
    category: 'Analytics',
    defaultWidth: 8,
    defaultHeight: 5,
    description: 'Shows monitor uptime over 24 hours, 30 days and 1 year.'
  },
  {
    type: WidgetType.UPTIME_KUMA_RESPONSE_TIMES,
    integrationType: IntegrationType.UPTIME_KUMA,
    name: 'Response Times',
    category: 'Analytics',
    defaultWidth: 6,
    defaultHeight: 6,
    description: 'Ranks monitors by 24-hour average response time.'
  },
  {
    type: WidgetType.UPTIME_KUMA_CERTIFICATES,
    integrationType: IntegrationType.UPTIME_KUMA,
    name: 'TLS Certificates',
    category: 'Security',
    defaultWidth: 6,
    defaultHeight: 4,
    description: 'Lists tracked certificates by days until expiry.'
  },
  // Custom Widget
  {
    type: WidgetType.CUSTOM,
    integrationType: IntegrationType.CUSTOM, // Ten widget pojawia się tylko dla customowych integracji
    name: 'Universal Widget (JSON)',
    category: 'Custom',
    defaultWidth: 8,
    defaultHeight: 8,
    description: 'A dynamic widget rendered entirely from JSON configuration.'
  }
];
