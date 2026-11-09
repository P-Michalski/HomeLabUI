import {inject, Injectable} from '@angular/core';
import {environment} from '../../../../environments/environment.development';
import {HttpClient} from '@angular/common/http';
import {
  DashboardExportDto,
  DashboardWidgetRequest,
  DashboardWidgetResponse
} from '../../models/integrations/dashboard.model';
import {Observable} from 'rxjs';
import {WidgetLayoutDto} from '../../models/integrations/widget.model';

@Injectable({
  providedIn: 'root',
})
export class DashboardService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/dashboard`;

  getMyDashboard(): Observable<DashboardWidgetResponse[]> {
    return this.http.get<DashboardWidgetResponse[]>(this.apiUrl);
  }

  addWidget(request: DashboardWidgetRequest): Observable<DashboardWidgetResponse> {
    return this.http.post<DashboardWidgetResponse>(`${this.apiUrl}/widgets`, request);
  }

  removeWidget(id: string): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/widgets/${id}`);
  }

  updateWidgetSettings(id: string, settings: Record<string, any>): Observable<void> {
    return this.http.put<void>(`${this.apiUrl}/widgets/${id}/settings`, settings);
  }

  saveLayout(layout: WidgetLayoutDto[]): Observable<void> {
    return this.http.put<void>(`${this.apiUrl}/layout`, layout);
  }

  exportDashboard(): Observable<DashboardExportDto> {
    return this.http.get<DashboardExportDto>(`${this.apiUrl}/export`);
  }

  importDashboard(importData: DashboardExportDto): Observable<void> {
    return this.http.post<void>(`${this.apiUrl}/import`, importData);
  }
}
