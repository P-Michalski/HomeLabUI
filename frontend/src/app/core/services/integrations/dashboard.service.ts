import {inject, Injectable, signal} from '@angular/core';
import {environment} from '../../../../environments/environment';
import {HttpClient} from '@angular/common/http';
import {
  DashboardExportDto,
  DashboardSummary,
  DashboardTemplate,
  DashboardWidgetRequest,
  DashboardWidgetResponse
} from '../../models/integrations/dashboard.model';
import {Observable} from 'rxjs';
import {WidgetLayoutDto} from '../../models/integrations/widget.model';

const ACTIVE_DASHBOARD_KEY = 'active_dashboard_id';

@Injectable({
  providedIn: 'root',
})
export class DashboardService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/dashboard`;

  /** The dashboard on screen. Kept here so new widgets land on it wherever they are created from. */
  readonly activeDashboardId = signal<string | null>(localStorage.getItem(ACTIVE_DASHBOARD_KEY));

  /** The user's dashboards, shared by the side navigation and the dashboard page. */
  readonly boards = signal<DashboardSummary[]>([]);
  /** Bumped when the navigation asks for a new dashboard; the dashboard page opens its dialog. */
  readonly newBoardRequests = signal(0);
  /**
   * Something the command palette asked the dashboard page to do; the page opens if needed, does it and clears it.
   * `at` makes two identical requests in a row different.
   */
  readonly paletteRequest = signal<{kind: 'addWidget' | 'kiosk' | 'focusWidget'; widgetId?: string; at: number} | null>(null);

  selectDashboard(id: string) {
    this.activeDashboardId.set(id);
    localStorage.setItem(ACTIVE_DASHBOARD_KEY, id);
  }

  /** Reads the dashboards again into {@link boards}. */
  refreshBoards() {
    this.getDashboards().subscribe({next: boards => this.boards.set(boards), error: () => undefined});
  }

  getDashboards(): Observable<DashboardSummary[]> {
    return this.http.get<DashboardSummary[]>(`${this.apiUrl}/boards`);
  }

  createDashboard(name: string): Observable<DashboardSummary> {
    return this.http.post<DashboardSummary>(`${this.apiUrl}/boards`, {name});
  }

  /** Sets the board's icon ("pi-server"), or clears it with null. */
  setBoardIcon(id: string, icon: string | null): Observable<DashboardSummary> {
    return this.http.put<DashboardSummary>(`${this.apiUrl}/boards/${id}/icon`, {icon});
  }

  renameDashboard(id: string, name: string): Observable<DashboardSummary> {
    return this.http.put<DashboardSummary>(`${this.apiUrl}/boards/${id}`, {name});
  }

  deleteDashboard(id: string): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/boards/${id}`);
  }

  getDashboardWidgets(id: string): Observable<DashboardWidgetResponse[]> {
    return this.http.get<DashboardWidgetResponse[]>(`${this.apiUrl}/boards/${id}/widgets`);
  }

  getTemplates(): Observable<DashboardTemplate[]> {
    return this.http.get<DashboardTemplate[]>(`${this.apiUrl}/templates`);
  }

  createFromTemplate(templateId: string, integrations: Record<string, string>): Observable<DashboardSummary> {
    return this.http.post<DashboardSummary>(`${this.apiUrl}/boards/from-template`, {templateId, integrations});
  }

  addWidget(request: DashboardWidgetRequest): Observable<DashboardWidgetResponse> {
    const dashboardId = request.dashboardId ?? this.activeDashboardId();
    return this.http.post<DashboardWidgetResponse>(`${this.apiUrl}/widgets`, {...request, dashboardId});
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

  exportDashboard(id: string): Observable<DashboardExportDto> {
    return this.http.get<DashboardExportDto>(`${this.apiUrl}/boards/${id}/export`);
  }

  /** Imports a dashboard file; integrations picks one integration per type when the user has several. */
  importDashboard(importData: DashboardExportDto, integrations: Record<string, string> = {}): Observable<DashboardSummary> {
    return this.http.post<DashboardSummary>(`${this.apiUrl}/boards/import`, {...importData, integrations});
  }

  saveAsTemplate(id: string, request: {name: string; description: string; shared: boolean}): Observable<DashboardTemplate> {
    return this.http.post<DashboardTemplate>(`${this.apiUrl}/boards/${id}/template`, request);
  }

  deleteTemplate(id: string): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/templates/${encodeURIComponent(id)}`);
  }

  /** Administrators only. */
  copyToUser(id: string, userId: string): Observable<DashboardSummary> {
    return this.http.post<DashboardSummary>(`${this.apiUrl}/boards/${id}/copy`, {userId});
  }
}
