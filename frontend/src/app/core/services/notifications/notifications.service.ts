import {inject, Injectable} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Observable} from 'rxjs';
import {environment} from '../../../../environments/environment';

export type ChannelType = 'NTFY' | 'GOTIFY' | 'DISCORD' | 'TELEGRAM' | 'WEBHOOK' | 'EMAIL';

/** A place problem notifications go to. The secret (token, webhook URL) is never sent back, only whether it is set. */
export interface NotificationChannel {
  id: string;
  name: string;
  type: ChannelType;
  target: string | null;
  secretSet: boolean;
  enabled: boolean;
  lastSent: string | null;
  lastError: string | null;
}

export interface ChannelRequest {
  name: string;
  type: ChannelType;
  target: string | null;
  /** Empty keeps the stored secret. */
  secret: string | null;
  enabled: boolean;
}

export interface NotificationSettings {
  minSeverity: 'bad' | 'warning';
  delayMinutes: number;
  notifyResolved: boolean;
  /** The language of the messages; null follows the account's language. */
  /** A language code of the app (en, pl, de, fr, es, it, pt). */
  language: string | null;
}

/** Which fields each type of channel asks for; the labels and hints are APP.NOTIFY.<TYPE>_* keys. */
export const CHANNEL_FIELDS: Record<ChannelType, {target: boolean; secret: 'required' | 'optional' | false; icon: string}> = {
  NTFY: {target: true, secret: 'optional', icon: 'pi-bell'},
  GOTIFY: {target: true, secret: 'required', icon: 'pi-send'},
  DISCORD: {target: false, secret: 'required', icon: 'pi-discord'},
  TELEGRAM: {target: true, secret: 'required', icon: 'pi-telegram'},
  WEBHOOK: {target: true, secret: 'optional', icon: 'pi-link'},
  EMAIL: {target: true, secret: false, icon: 'pi-envelope'},
};

@Injectable({providedIn: 'root'})
export class NotificationsService {
  private http = inject(HttpClient);
  private api = `${environment.apiUrl}/notifications`;

  channels(): Observable<NotificationChannel[]> {
    return this.http.get<NotificationChannel[]>(`${this.api}/channels`);
  }

  create(request: ChannelRequest): Observable<NotificationChannel> {
    return this.http.post<NotificationChannel>(`${this.api}/channels`, request);
  }

  update(id: string, request: ChannelRequest): Observable<NotificationChannel> {
    return this.http.put<NotificationChannel>(`${this.api}/channels/${id}`, request);
  }

  delete(id: string): Observable<unknown> {
    return this.http.delete(`${this.api}/channels/${id}`);
  }

  test(id: string): Observable<NotificationChannel> {
    return this.http.post<NotificationChannel>(`${this.api}/channels/${id}/test`, {});
  }

  settings(): Observable<NotificationSettings> {
    return this.http.get<NotificationSettings>(`${this.api}/settings`);
  }

  saveSettings(settings: NotificationSettings): Observable<NotificationSettings> {
    return this.http.put<NotificationSettings>(`${this.api}/settings`, settings);
  }
}
