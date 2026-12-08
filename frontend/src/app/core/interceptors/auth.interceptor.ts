import {HttpErrorResponse, HttpHandlerFn, HttpInterceptorFn, HttpRequest} from '@angular/common/http';
import {BehaviorSubject, catchError, filter, switchMap, take, throwError} from 'rxjs';
import {inject} from '@angular/core';
import {Router} from '@angular/router';
import {AuthService} from '../services/auth/auth.service';
import {environment} from '../../../environments/environment';

let isRefreshing = false;
const refreshTokenSubject = new BehaviorSubject<string | null>(null);

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const router = inject(Router);
  const token = localStorage.getItem('access_token');

  let authReq = req;
  const isAuthUrl = req.url.includes('/auth/');

  if (token && req.url.startsWith(environment.apiUrl) && !isAuthUrl) {
    authReq = addTokenHeader(req, token);
  }

  return next(authReq).pipe(
    catchError((error) => {
      // A 401 from the sign-in endpoints means wrong details, not an expired session: nothing to refresh.
      if (error instanceof HttpErrorResponse && error.status === 401 && !isAuthUrl) {
        return handle401Error(authReq, next, authService);
      }
      // The built-in administrator still has the first-start credentials: the server allows nothing else until
      // they are replaced.
      if (error instanceof HttpErrorResponse && error.status === 403 && error.error?.error === 'CREDENTIALS_CHANGE_REQUIRED'
        && !router.url.startsWith('/setup-account')) {
        router.navigate(['/setup-account']);
      }
      // An administrator requires two-step login and the account has none yet: the server allows only the
      // security settings until it is set up.
      if (error instanceof HttpErrorResponse && error.status === 403 && error.error?.error === 'TWO_STEP_SETUP_REQUIRED'
        && !router.url.startsWith('/security')) {
        router.navigate(['/security']);
      }
      return throwError(() => error);
    })
  );
};

const addTokenHeader = (request: HttpRequest<any>, token: string) => {
  return request.clone({
    headers: request.headers.set('Authorization', `Bearer ${token}`)
  });
};

const handle401Error = (request: HttpRequest<any>, next: HttpHandlerFn, authService: AuthService) => {
  if (!isRefreshing) {
    isRefreshing = true;
    refreshTokenSubject.next(null);

    return authService.refreshToken().pipe(
      switchMap((response) => {
        isRefreshing = false;
        refreshTokenSubject.next(response.token!);
        return next(addTokenHeader(request, response.token!));
      }),
      catchError((error) => {
        isRefreshing = false;
        authService.logout();
        return throwError(() => error);
      })
    );
  } else {
    return refreshTokenSubject.pipe(
      filter((token) => token !== null),
      take(1),
      switchMap((token) => next(addTokenHeader(request, token!)))
    )
  }
};
