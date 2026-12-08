import {inject, Injectable} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Observable} from 'rxjs';
import {environment} from '../../../../environments/environment';

export type MailSecurity = 'STARTTLS' | 'SSL' | 'NONE';

/** The outgoing mail server as the administrator set it; the password only as "saved or not". */
export interface MailSettings {
  enabled: boolean;
  host: string | null;
  port: number;
  security: MailSecurity;
  username: string | null;
  passwordSet: boolean;
  fromAddress: string | null;
  fromName: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
}

/** A change: a null password keeps the saved one, an empty one removes it. */
export interface MailSettingsUpdate {
  enabled: boolean;
  host: string | null;
  port: number;
  security: MailSecurity;
  username: string | null;
  password: string | null;
  fromAddress: string | null;
  fromName: string | null;
}

/** The SMTP server for account e-mails and e-mail notifications. Administrators only. */
@Injectable({providedIn: 'root'})
export class MailSettingsService {
  private http = inject(HttpClient);
  private url = `${environment.apiUrl}/mail-settings`;

  get(): Observable<MailSettings> {
    return this.http.get<MailSettings>(this.url);
  }

  save(update: MailSettingsUpdate): Observable<MailSettings> {
    return this.http.put<MailSettings>(this.url, update);
  }

  test(to: string): Observable<{message: string}> {
    return this.http.post<{message: string}>(`${this.url}/test`, {to});
  }
}
