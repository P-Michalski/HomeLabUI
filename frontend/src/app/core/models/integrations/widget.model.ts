import {IntegrationType} from './integration.model';


export enum WidgetType {
  ADGUARD_STATUS = 'ADGUARD_STATUS',
  ADGUARD_PROTECTION = 'ADGUARD_PROTECTION',
  ADGUARD_STATS = 'ADGUARD_STATS',
  ADGUARD_TOP_CLIENTS = 'ADGUARD_TOP_CLIENTS',
  ADGUARD_UPDATER = 'ADGUARD_UPDATER',
  ADGUARD_TOP_BLOCKED_DOMAINS = 'ADGUARD_TOP_BLOCKED_DOMAINS',
  ADGUARD_TOP_QUERIED_DOMAINS = 'ADGUARD_TOP_QUERIED_DOMAINS',
  ADGUARD_TOP_UPSTREAMS = 'ADGUARD_TOP_UPSTREAMS',
  ADGUARD_AVG_RESPONSE_TIME = 'ADGUARD_AVG_RESPONSE_TIME',

  CUSTOM = 'CUSTOM'
}

export interface WidgetLayoutDto {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WidgetExportDto {
  requiredIntegration: IntegrationType;
  type: WidgetType;
  x: number;
  y: number;
  width: number;
  height: number;
  settings?: Record<string, any>;
}
