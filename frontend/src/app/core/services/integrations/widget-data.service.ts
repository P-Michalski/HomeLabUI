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

  /** The widget's data. The server shares answers for a few seconds between tabs; fresh skips that, for retries. */
  getWidgetData<T>(widgetId: string, fresh = false): Observable<T> {
    return this.http.get<T>(`${this.apiUrl}/${widgetId}/data`, fresh ? {params: {fresh: true}} : {});
  }

  /** What a widget would show, without adding it to a dashboard. */
  previewWidgetData<T>(integrationId: string, type: string, pluginWidget?: string): Observable<T> {
    let params = new HttpParams().set('integrationId', integrationId).set('type', type);
    if (pluginWidget) params = params.set('pluginWidget', pluginWidget);
    return this.http.get<T>(`${this.apiUrl}/preview`, {params});
  }

  /** What a GET to a path of the integration answers, for Widget Studio's field explorer. Nothing is saved. */
  sampleCustomData<T>(integrationId: string, endpoint: string): Observable<T> {
    const params = new HttpParams().set('integrationId', integrationId).set('endpoint', endpoint);
    return this.http.get<T>(`${this.apiUrl}/custom/sample`, {params});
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
