import {WidgetExportDto, WidgetType} from './widget.model';

export interface DashboardSummary {
  id: string;
  name: string;
  /** A PrimeIcons class such as "pi-server", shown in the navigation; null shows the first letter. */
  icon?: string | null;
}

export interface DashboardTemplate {
  id: string;
  name: string;
  description: string;
  icon: string;
  widgetCount: number;
  requiredIntegrations: string[];
  missingIntegrations: string[];
  /** Saved by a user from a dashboard, rather than shipped with the app. */
  custom: boolean;
  /** Saved by the current user, who may delete it. */
  mine: boolean;
  shared: boolean;
  owner: string | null;
}

export interface DashboardWidgetRequest {
  /** Null for a widget that needs no integration (see STANDALONE_WIDGETS). */
  integrationId: string | null;
  dashboardId?: string | null;
  type: WidgetType;
  positionX: number;
  positionY: number;
  width: number;
  height: number;
  settings?: Record<string, any>;
}

export interface DashboardWidgetResponse {
  id: string;
  integrationId: string | null;
  type: WidgetType;
  positionX: number;
  positionY: number;
  width: number;
  height: number;
  settings?: Record<string, any>;
  /** Whether the user may run actions on the integration; the server checks it again for every action. */
  canExecute?: boolean;
}

export const DASHBOARD_FILE_FORMAT = 'homelab-ui-dashboard';

/** A dashboard as a file. Files exported before format and version existed have neither. */
export interface DashboardExportDto {
  format?: string;
  version?: number;
  layoutName: string;
  widgets: WidgetExportDto[];
}
