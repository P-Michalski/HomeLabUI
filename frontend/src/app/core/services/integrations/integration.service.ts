import {inject, Injectable} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Observable} from 'rxjs';
import {IntegrationRequest, IntegrationResponse} from '../../models/integrations/integration.model';
import {environment} from '../../../../environments/environment.development';

@Injectable({
  providedIn: 'root',
})
export class IntegrationService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/integrations`;

  getAllowedIntegrations(): Observable<IntegrationResponse[]> {
    return this.http.get<IntegrationResponse[]>(this.apiUrl);
  }

  testConnection(request: IntegrationRequest): Observable<void> {
    return this.http.post<void>(`${this.apiUrl}/test`, request);
  }

  createIntegration(request: IntegrationRequest): Observable<IntegrationResponse> {
    return this.http.post<IntegrationResponse>(`${this.apiUrl}`, request);
  }

  updateIntegration(integrationId: string, request: IntegrationRequest): Observable<IntegrationResponse> {
    return this.http.put<IntegrationResponse>(`${this.apiUrl}/${integrationId}`, request);
  }

  deleteIntegration(integrationId: string): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${integrationId}`);
  }
}
