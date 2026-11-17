import {inject, Injectable} from '@angular/core';
import {HttpClient, HttpParams} from '@angular/common/http';
import {Observable} from 'rxjs';
import {environment} from '../../../../environments/environment';

/** A signed-in device. */
export interface AccountSession {
  id: string;
  createdAt: string;
  lastUsedAt: string;
  ipAddress: string | null;
  userAgent: string | null;
  /** The device this page is open on. */
  current: boolean;
}

export type AuditCategory = 'AUTH' | 'ACCOUNT' | 'ADMIN' | 'INTEGRATION' | 'ACTION' | 'DASHBOARD';

export const AUDIT_CATEGORIES: AuditCategory[] = ['AUTH', 'ACCOUNT', 'ADMIN', 'INTEGRATION', 'ACTION', 'DASHBOARD'];

export interface AuditEvent {
  id: string;
  createdAt: string;
  userId: string | null;
  username: string | null;
  category: AuditCategory;
  action: string;
  success: boolean;
  target: string | null;
  details: string | null;
  ipAddress: string | null;
  userAgent: string | null;
}

export interface AuditPage {
  items: AuditEvent[];
  total: number;
  page: number;
  size: number;
}

export interface AuditFilter {
  user?: string;
  category?: AuditCategory | null;
  success?: boolean | null;
  /** ISO dates. */
  from?: string | null;
  to?: string | null;
}

export interface MfaStatus {
  enabled: boolean;
  backupCodesLeft: number;
}

/** Sessions, two-step login and the security history of the signed-in user, plus the audit log for administrators. */
@Injectable({providedIn: 'root'})
export class AccountSecurityService {
  private http = inject(HttpClient);
  private me = `${environment.apiUrl}/users/me`;

  sessions(): Observable<AccountSession[]> {
    return this.http.get<AccountSession[]>(`${this.me}/sessions`);
  }

  endSession(id: string): Observable<unknown> {
    return this.http.delete(`${this.me}/sessions/${id}`);
  }

  endOtherSessions(): Observable<{ended: number}> {
    return this.http.delete<{ended: number}>(`${this.me}/sessions`);
  }

  securityEvents(limit = 20): Observable<AuditEvent[]> {
    return this.http.get<AuditEvent[]>(`${this.me}/security-events`, {params: {limit}});
  }

  mfaStatus(): Observable<MfaStatus> {
    return this.http.get<MfaStatus>(`${this.me}/mfa`);
  }

  mfaSetup(): Observable<{qrCodeUri: string}> {
    return this.http.get<{qrCodeUri: string}>(`${this.me}/mfa/setup`);
  }

  /** Returns the backup codes, which the server shows only this once. */
  enableMfa(code: string): Observable<{codes: string[]}> {
    return this.http.post<{codes: string[]}>(`${this.me}/mfa/enable`, {code});
  }

  regenerateBackupCodes(code: string): Observable<{codes: string[]}> {
    return this.http.post<{codes: string[]}>(`${this.me}/mfa/backup-codes`, {code});
  }

  disableMfa(code: string): Observable<unknown> {
    return this.http.post(`${this.me}/mfa/disable`, {code});
  }

  auditLog(filter: AuditFilter, page: number, size: number): Observable<AuditPage> {
    let params = new HttpParams().set('page', page).set('size', size);
    if (filter.user?.trim()) params = params.set('user', filter.user.trim());
    if (filter.category) params = params.set('category', filter.category);
    if (filter.success !== null && filter.success !== undefined) params = params.set('success', filter.success);
    if (filter.from) params = params.set('from', filter.from);
    if (filter.to) params = params.set('to', filter.to);
    return this.http.get<AuditPage>(`${environment.apiUrl}/audit`, {params});
  }
}

/**
 * "Chrome · Windows" from a browser's user agent. Good enough to recognise one's own devices; anything unknown
 * is shown as it came.
 */
export function describeUserAgent(userAgent: string | null): {browser: string; system: string} {
  if (!userAgent) {
    return {browser: '?', system: '?'};
  }
  const browser =
    /Edg\//.test(userAgent) ? 'Edge' :
    /OPR\/|Opera/.test(userAgent) ? 'Opera' :
    /Firefox\//.test(userAgent) ? 'Firefox' :
    /Chrome\//.test(userAgent) ? 'Chrome' :
    /Safari\//.test(userAgent) ? 'Safari' :
    /curl|node|python|java|okhttp/i.test(userAgent) ? userAgent.split(/[\/ ]/)[0] :
    userAgent.slice(0, 30);
  const system =
    /Android/.test(userAgent) ? 'Android' :
    /iPhone|iPad|iPod/.test(userAgent) ? 'iOS' :
    /Windows/.test(userAgent) ? 'Windows' :
    /Mac OS X|Macintosh/.test(userAgent) ? 'macOS' :
    /Linux/.test(userAgent) ? 'Linux' : '';
  return {browser, system};
}
