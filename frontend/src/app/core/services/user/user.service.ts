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

  /** Sets an uploaded picture (PNG, JPEG or WebP) as the account's avatar; answers the updated account. */
  uploadAvatar(image: Blob): Observable<UserResponse> {
    return this.http.put<UserResponse>(`${this.apiUrl}/me/avatar`, image);
  }

  /** The picture the account uploaded. */
  avatar(): Observable<Blob> {
    return this.http.get(`${this.apiUrl}/me/avatar`, {responseType: 'blob'});
  }

  changePassword(request: ChangePasswordRequest) {
    return this.http.put<void>(`${this.apiUrl}/me/password`, request);
  }
}
