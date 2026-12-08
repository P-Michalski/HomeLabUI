import {inject, Injectable, signal} from '@angular/core';
import {Router} from '@angular/router';
import {HttpClient} from '@angular/common/http';
import {catchError, Observable, of, tap, map, switchMap} from 'rxjs';
import {
  AuthFeatures,
  AuthResponse,
  ForgotPasswordRequest,
  InitialCredentialsRequest,
  LoginRequest,
  RegisterRequest,
  ResetPasswordRequest
} from '../../models/auth/auth.model';
import {UserResponse} from '../../models/user/user.model';
import {environment} from '../../../../environments/environment';

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);

  private authUrl = `${environment.apiUrl}/auth`;
  private usersUrl = `${environment.apiUrl}/users`;
  public isAuthenticated = signal<boolean>(this.hasToken());
  public currentUser = signal<UserResponse | null>(null);

  constructor() {
  }

  private hasToken(): boolean {
    return !!localStorage.getItem('access_token');
  }

  public fetchCurrentUser(): Observable<UserResponse | null> {
    const token = localStorage.getItem('access_token');
    if (!token) return of(null);

    return this.http.get<UserResponse>(`${this.usersUrl}/me`).pipe(
      tap(user => {
        this.currentUser.set(user);
        this.isAuthenticated.set(true);
      })
    );
  }

  public setSession(token: string) {
    localStorage.setItem('access_token', token);
    this.isAuthenticated.set(true);
  }

  public login(credentials: LoginRequest) {
    return this.http.post<AuthResponse>(`${this.authUrl}/login`, credentials, {withCredentials: true}).pipe(
      switchMap(response => {
        if (!response.mfaRequired && response.token) {
          this.setSession(response.token);

          return this.fetchCurrentUser().pipe(
            map(() => response)
          );
        }
        return of(response);
      })
    )
  }

  public register(credentials: RegisterRequest) {
    return this.http.post<AuthResponse>(`${this.authUrl}/register`, credentials, {withCredentials: true}).pipe(
      tap(response => {
        if (response.token) {
          this.setSession(response.token);
        }
      })
    );
  }

  public logout() {
    this.http.post(`${this.authUrl}/logout`, {}, {withCredentials: true}).subscribe({
      next: () => this.clearSession(),
      error: () => this.clearSession()
    });
  }

  private clearSession() {
    localStorage.removeItem('access_token');

    this.isAuthenticated.set(false);
    this.currentUser.set(null);

    try {
      this.router.navigate(['/login']);
    } catch (e) {
      console.error('Error navigating to login:', e);
      window.location.href = '/login';
    }
  }

  public isTokenExpired(token: string): boolean {
    try {
      const payload = JSON.parse(atob(token.split('.')[1]));
      const expirationDate = payload.exp * 1000;
      return Date.now() > expirationDate;
    } catch (e) {
      return true;
    }
  }

  public refreshToken() {
    return this.http.post<AuthResponse>(`${this.authUrl}/refresh`, {}, {withCredentials: true}).pipe(
      tap(response => {
        if (response.token) {
          this.setSession(response.token);
        }
      })
    );
  }

  public features(): Observable<AuthFeatures> {
    return this.http.get<AuthFeatures>(`${this.authUrl}/features`).pipe(
      catchError(() => of({passwordResetByEmail: false}))
    );
  }

  /**
   * Replaces the first-start credentials. The access token names the login, so the server answers a new one for
   * this session, and the user is read again.
   */
  public replaceInitialCredentials(data: InitialCredentialsRequest) {
    return this.http.put<AuthResponse>(`${this.usersUrl}/me/initial-credentials`, data).pipe(
      switchMap(response => {
        if (response.token) this.setSession(response.token);
        return this.fetchCurrentUser();
      })
    );
  }

  public requestPasswordReset(data: ForgotPasswordRequest) {
    return this.http.post(`${this.authUrl}/forgot-password`, data);
  }

  public resetPassword(data: ResetPasswordRequest) {
    return this.http.post(`${this.authUrl}/reset-password`, data);
  }
}
