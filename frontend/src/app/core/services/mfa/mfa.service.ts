import {inject, Injectable} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {environment} from '../../../../environments/environment';
import {MfaEnableRequest, MfaSetupResponse} from '../../models/user/profile/mfa.model';

@Injectable({
  providedIn: 'root',
})
export class MfaService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/users/me/mfa`;

  setupMfa() {
    return this.http.get<MfaSetupResponse>(`${this.apiUrl}/setup`);
  }

  enableMfa(request: MfaEnableRequest) {
    return this.http.post<void>(`${this.apiUrl}/enable`, request);
  }
}
