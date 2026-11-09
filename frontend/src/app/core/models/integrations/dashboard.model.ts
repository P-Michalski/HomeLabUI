import {WidgetExportDto, WidgetType} from './widget.model';

export interface DashboardSummary {
  id: string;
  name: string;
}

export interface DashboardTemplate {
  id: string;
  name: string;
  description: string;
  icon: string;
  widgetCount: number;
  requiredIntegrations: string[];
  missingIntegrations: string[];
}

export interface DashboardWidgetRequest {
  integrationId: string;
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
  integrationId: string;
  type: WidgetType;
  positionX: number;
  positionY: number;
  width: number;
  height: number;
  settings?: Record<string, any>;
}

export interface DashboardExportDto {
  layoutName: string;
  widgets: WidgetExportDto[];
}
