import {inject, Injectable} from '@angular/core';
import {HttpClient, HttpParams} from '@angular/common/http';
import {environment} from '../../../../environments/environment';
import {Observable} from 'rxjs';

@Injectable({
  providedIn: 'root',
})
export class WidgetDataService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/widgets`;

  getWidgetData<T>(widgetId: string): Observable<T> {
    return this.http.get<T>(`${this.apiUrl}/${widgetId}/data`);
  }

  executeWidgetAction(widgetId: string, action: string, params?: Record<string, any>): Observable<void> {
    let httpParams = new HttpParams().set('action', action);

    return this.http.post<void>(`${this.apiUrl}/${widgetId}/action`, params || {}, {params: httpParams});
  }
}
