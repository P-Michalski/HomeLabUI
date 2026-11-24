import {inject, Injectable} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Observable} from 'rxjs';
import {environment} from '../../../../environments/environment';

export type SecretStatus = 'NONE' | 'OK' | 'ROTATION_DUE' | 'ROTATION_OVERDUE' | 'EXPIRING' | 'EXPIRED';

/** One integration's secret. Never its value: only which fields are set and how old they are. */
export interface SecretInfo {
  integrationId: string;
  name: string;
  type: string;
  authType: string | null;
  fields: string[];
  changedAt: string | null;
  ageDays: number;
  expiresAt: string | null;
  /** MANUAL: entered by an administrator; SERVICE: reported by the service. */
  expirySource: 'MANUAL' | 'SERVICE' | null;
  rotationDays: number | null;
  rotateBy: string | null;
  status: SecretStatus;
  keyId: string | null;
}

export interface EncryptionStatus {
  currentKeyId: string;
  previousKeyIds: string[];
  /** Stored values per key ID; "old-format" and "unreadable" are special. */
  values: Record<string, number>;
}

export interface ReencryptResult {
  reencrypted: number;
  alreadyCurrent: number;
  status: EncryptionStatus;
}

/** The secret field each login method keeps, which a rotation replaces. */
export const SECRET_FIELD: Record<string, string> = {
  BASIC: 'password',
  PROXMOX_API_TOKEN: 'password',
  SESSION_COOKIE_FLOW: 'password',
  BEARER_TOKEN: 'token',
  CUSTOM_HEADER: 'headerValue',
  QUERY_PARAM: 'paramValue',
};

@Injectable({providedIn: 'root'})
export class SecretsService {
  private http = inject(HttpClient);
  private url = `${environment.apiUrl}/secrets`;

  list(): Observable<SecretInfo[]> {
    return this.http.get<SecretInfo[]>(this.url);
  }

  setPolicy(id: string, rotationDays: number | null, expiresOn: string | null): Observable<SecretInfo> {
    return this.http.put<SecretInfo>(`${this.url}/${id}/policy`, {rotationDays, expiresOn});
  }

  rotate(id: string, credentials: Record<string, string>, expiresOn: string | null): Observable<SecretInfo> {
    return this.http.post<SecretInfo>(`${this.url}/${id}/rotate`, {credentials, expiresOn});
  }

  refresh(): Observable<{updated: number}> {
    return this.http.post<{updated: number}>(`${this.url}/refresh`, {});
  }

  encryption(): Observable<EncryptionStatus> {
    return this.http.get<EncryptionStatus>(`${this.url}/encryption`);
  }

  reencrypt(): Observable<ReencryptResult> {
    return this.http.post<ReencryptResult>(`${this.url}/encryption/reencrypt`, {});
  }
}
