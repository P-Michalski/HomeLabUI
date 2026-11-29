import {inject, Injectable} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Observable} from 'rxjs';
import {environment} from '../../../../environments/environment';
import {AntigravityLocalProjectCreated} from './antigravity.model';

/** The one Antigravity call that is not a widget action, because it answers with the key of the new computer. */
@Injectable({providedIn: 'root'})
export class AntigravityApiService {
  private http = inject(HttpClient);

  createLocalProject(widgetId: string, name: string, path: string): Observable<AntigravityLocalProjectCreated> {
    return this.http.post<AntigravityLocalProjectCreated>(`${environment.apiUrl}/antigravity/widgets/${widgetId}/local-projects`, {name, path});
  }
}
