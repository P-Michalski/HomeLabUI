import {WidgetExportDto, WidgetType} from './widget.model';

export interface DashboardWidgetRequest {
  integrationId: string;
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
