import {inject, Injectable} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Observable} from 'rxjs';
import {environment} from '../../../../environments/environment';
import {IntegrationType} from '../../models/integrations/integration.model';

export interface FoundService {
  host: string;
  port: number;
  url: string;
  /** The integration type it looks like, or null for a web page the scan did not recognise. */
  type: IntegrationType | null;
  product: string | null;
  title: string;
  /** Name of the integration that already uses this address. */
  existingIntegration: string | null;
}

export interface NetworkScan {
  id: string;
  target: string;
  status: 'RUNNING' | 'DONE' | 'CANCELLED';
  hostsTotal: number;
  hostsDone: number;
  hostsAlive: number;
  found: FoundService[];
  startedAt: string;
  finishedAt: string | null;
}

/** Scans of the homelab's network for services to add as integrations (administrators only). */
@Injectable({providedIn: 'root'})
export class DiscoveryService {
  private http = inject(HttpClient);
  private url = `${environment.apiUrl}/discovery`;

  networks(): Observable<string[]> {
    return this.http.get<string[]>(`${this.url}/networks`);
  }

  start(target: string, extraPorts: number[]): Observable<NetworkScan> {
    return this.http.post<NetworkScan>(`${this.url}/scans`, {target, extraPorts});
  }

  get(id: string): Observable<NetworkScan> {
    return this.http.get<NetworkScan>(`${this.url}/scans/${id}`);
  }

  cancel(id: string): Observable<NetworkScan> {
    return this.http.delete<NetworkScan>(`${this.url}/scans/${id}`);
  }
}
