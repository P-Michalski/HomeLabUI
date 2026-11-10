import {inject, Injectable} from '@angular/core';
import {HttpClient, HttpParams} from '@angular/common/http';
import {environment} from '../../../../environments/environment';
import {Observable, Subject, tap} from 'rxjs';

export interface WidgetOption {
  value: string;
  label: string;
}

@Injectable({
  providedIn: 'root',
})
export class WidgetDataService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/widgets`;

  private actionExecutedSubject = new Subject<void>();
  /** Fires after any widget action succeeds, so widgets showing the same service can refresh. */
  readonly actionExecuted$ = this.actionExecutedSubject.asObservable();

  getWidgetData<T>(widgetId: string): Observable<T> {
    return this.http.get<T>(`${this.apiUrl}/${widgetId}/data`);
  }

  /** What a widget would show, without adding it to a dashboard. */
  previewWidgetData<T>(integrationId: string, type: string): Observable<T> {
    return this.http.get<T>(`${this.apiUrl}/preview`, {params: new HttpParams().set('integrationId', integrationId).set('type', type)});
  }

  getWidgetOptions(widgetId: string): Observable<WidgetOption[]> {
    return this.http.get<WidgetOption[]>(`${this.apiUrl}/${widgetId}/options`);
  }

  executeWidgetAction(widgetId: string, action: string, params?: Record<string, any>): Observable<void> {
    let httpParams = new HttpParams().set('action', action);

    return this.http.post<void>(`${this.apiUrl}/${widgetId}/action`, params || {}, {params: httpParams})
      .pipe(tap(() => this.actionExecutedSubject.next()));
  }
}
