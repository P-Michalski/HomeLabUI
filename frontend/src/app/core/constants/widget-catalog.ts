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
    defaultWidth: 2,
    defaultHeight: 2,
    description: 'Shows protection status and version.'
  },
  {
    type: WidgetType.ADGUARD_STATS,
    integrationType: IntegrationType.ADGUARD_HOME,
    name: 'Global Statistics',
    category: 'Analytics',
    defaultWidth: 3,
    defaultHeight: 2,
    description: 'Displays DNS queries and blocked requests.'
  },
  {
    type: WidgetType.ADGUARD_TOP_CLIENTS,
    integrationType: IntegrationType.ADGUARD_HOME,
    name: 'Top Clients',
    category: 'Analytics',
    defaultWidth: 3,
    defaultHeight: 3,
    description: 'Lists devices with the most queries.'
  },
  {
    type: WidgetType.ADGUARD_UPDATER,
    integrationType: IntegrationType.ADGUARD_HOME,
    name: 'Update Manager',
    category: 'System',
    defaultWidth: 2,
    defaultHeight: 2,
    description: 'Checks and manages AdGuard updates.'
  },
  // Custom Widget
  {
    type: WidgetType.CUSTOM,
    integrationType: IntegrationType.CUSTOM, // Ten widget pojawia się tylko dla customowych integracji
    name: 'Universal Widget (JSON)',
    category: 'Custom',
    defaultWidth: 4,
    defaultHeight: 4,
    description: 'A dynamic widget rendered entirely from JSON configuration.'
  }
];
