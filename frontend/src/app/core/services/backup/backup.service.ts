import {inject, Injectable} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Observable} from 'rxjs';
import {environment} from '../../../../environments/environment';

export type RestoreMode = 'MERGE' | 'REPLACE';

export interface RestoreCounts {
  created: number;
  updated: number;
  skipped: number;
}

export interface RestoreReport {
  preview: boolean;
  sections: Record<string, RestoreCounts>;
  warnings: string[];
}

/** What the page shows about a backup file before restoring it, read in the browser. */
export interface BackupSummary {
  createdAt: string | null;
  createdBy: string | null;
  secrets: boolean;
  counts: Record<string, number>;
}

const SECTIONS = ['plugins', 'integrations', 'users', 'permissions', 'dashboards', 'automations', 'notificationSettings', 'notificationChannels'];

/** Reads the summary of a backup file; null when it is not one. */
export function summarize(text: string): BackupSummary | null {
  try {
    const backup = JSON.parse(text);
    if (backup?.format !== 'homelab-ui-backup') return null;
    return {
      createdAt: backup.createdAt ?? null,
      createdBy: backup.createdBy ?? null,
      secrets: !!backup.secrets?.included,
      counts: Object.fromEntries(SECTIONS.map(section => [section, Array.isArray(backup[section]) ? backup[section].length : 0])),
    };
  } catch {
    return null;
  }
}

@Injectable({providedIn: 'root'})
export class BackupService {
  private http = inject(HttpClient);
  private url = `${environment.apiUrl}/backup`;

  /** The backup file; with a passphrase, the secrets are in it, encrypted. */
  export(passphrase: string | null): Observable<string> {
    return this.http.post(`${this.url}/export`, {passphrase}, {responseType: 'text'});
  }

  restore(backup: string, passphrase: string | null, mode: RestoreMode, preview: boolean): Observable<RestoreReport> {
    return this.http.post<RestoreReport>(`${this.url}/restore`, {backup, passphrase, mode, preview});
  }
}
