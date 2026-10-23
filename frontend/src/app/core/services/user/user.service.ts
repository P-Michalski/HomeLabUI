import {inject, Injectable} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {environment} from '../../../../environments/environment';
import {UserProfileUpdateRequest} from '../../models/user/profile/profile.model';
import {ChangePasswordRequest} from '../../models/user/profile/password.model';
import {MfaEnableRequest, MfaSetupResponse} from '../../models/user/profile/mfa.model';
import {Observable} from 'rxjs';
import {UserResponse} from '../../models/user/user.model';

@Injectable({
  providedIn: 'root',
})
export class UserService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/users`;

  updateProfile(request: UserProfileUpdateRequest): Observable<UserResponse> {
    return this.http.put<UserResponse>(`${this.apiUrl}/me`, request);
  }

  changePassword(request: ChangePasswordRequest) {
    return this.http.put<void>(`${this.apiUrl}/me/password`, request);
  }
}
