import {inject, Injectable} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Observable} from 'rxjs';
import {environment} from '../../../../environments/environment';

export interface AgentInfo {
  id: string;
  integrationId: string;
  name: string;
  hostname: string | null;
  os: string | null;
  arch: string | null;
  version: string | null;
  /** The agent was installed and has its own token. */
  enrolled: boolean;
  online: boolean;
  lastSeenAt: string | null;
  lastAddress: string | null;
  /** Set while an unused install code is valid. */
  codeExpiresAt: string | null;
  /** What the host lets HomeLabUI do, such as "service:nginx", "container:*", "reboot". */
  allowed: string[];
  cpuPercent: number | null;
  memoryPercent: number | null;
  diskPercent: number | null;
  problems: number | null;
}

export interface AgentList {
  /** Whether this HomeLabUI has the agent program to hand out (the Docker image has it). */
  available: boolean;
  /** The agent version this HomeLabUI hands out; null for a development build. */
  version: string | null;
  /** Run on a host to update its agent; keeps its token and settings. */
  updateCommand: string | null;
  agents: AgentInfo[];
}

/** Shown once: the code is stored only as a hash. */
export interface InstallCommand {
  agent: AgentInfo;
  code: string;
  expiresAt: string;
  command: string;
  uninstall: string;
}

export interface AgentCommandInfo {
  id: string;
  action: string;
  target: string | null;
  status: 'PENDING' | 'SENT' | 'DONE' | 'FAILED' | 'EXPIRED';
  output: string | null;
  requestedBy: string | null;
  createdAt: string;
  finishedAt: string | null;
}

/** What a host may let HomeLabUI do, as the installer's --allow option. */
export interface AllowChoice {
  containers: boolean;
  services: string;
  reboot: boolean;
  updates: boolean;
  /** Updating the agent itself from the Agents page. */
  agentUpdate: boolean;
}

export function allowOption(choice: AllowChoice): string {
  const parts: string[] = [];
  if (choice.containers) parts.push('container:*');
  choice.services.split(/[\s,]+/).map(name => name.trim()).filter(Boolean).forEach(name => parts.push(`service:${name}`));
  if (choice.reboot) parts.push('reboot');
  if (choice.updates) parts.push('updates');
  if (choice.agentUpdate) parts.push('agent-update');
  return parts.join(',');
}

@Injectable({providedIn: 'root'})
export class AgentService {
  private http = inject(HttpClient);
  private api = `${environment.apiUrl}/agents`;

  list(): Observable<AgentList> {
    return this.http.get<AgentList>(this.api);
  }

  create(name: string, allow: string): Observable<InstallCommand> {
    return this.http.post<InstallCommand>(this.api, {name, allow});
  }

  renewCode(id: string, allow: string): Observable<InstallCommand> {
    return this.http.post<InstallCommand>(`${this.api}/${id}/code`, {allow});
  }

  /** Answers once the agent has the new program; it reports the new version a moment later. */
  update(id: string): Observable<AgentCommandInfo> {
    return this.http.post<AgentCommandInfo>(`${this.api}/${id}/update`, {});
  }

  remove(id: string): Observable<void> {
    return this.http.delete<void>(`${this.api}/${id}`);
  }

  history(id: string): Observable<AgentCommandInfo[]> {
    return this.http.get<AgentCommandInfo[]>(`${this.api}/${id}/commands`);
  }
}
