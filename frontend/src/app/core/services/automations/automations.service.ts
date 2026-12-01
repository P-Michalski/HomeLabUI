import {inject, Injectable} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Observable} from 'rxjs';
import {environment} from '../../../../environments/environment';
import {IntegrationType} from '../../models/integrations/integration.model';

export type AutomationTrigger = 'PROBLEM_OPENED' | 'PROBLEM_RESOLVED' | 'SCHEDULE';
export type AutomationActionType = 'NOTIFY' | 'PROXMOX_GUEST_POWER' | 'UPSNAP_POWER' | 'PORTAINER_CONTAINER' | 'PIHOLE_BLOCKING' | 'HOME_ASSISTANT_AUTOMATION'
  | 'AGENT_SERVICE' | 'AGENT_CONTAINER';

export interface AutomationAction {
  type: AutomationActionType;
  integrationId?: string;
  target?: string;
  /** The name of the target, kept so the list and the history can show it without asking the service. */
  targetLabel?: string;
  command?: string;
  message?: string;
  minutes?: number;
}

export interface AutomationRun {
  id: string;
  startedAt: string;
  reason: string;
  success: boolean;
  details: string | null;
}

export interface Automation {
  id: string;
  name: string;
  enabled: boolean;
  triggerType: AutomationTrigger;
  triggerConfig: Record<string, any>;
  actions: AutomationAction[];
  cooldownMinutes: number;
  lastRunAt: string | null;
  lastRun: AutomationRun | null;
}

export type AutomationRequest = Omit<Automation, 'id' | 'lastRunAt' | 'lastRun'>;

/** Which integration type and commands each action needs; the labels are APP.AUTOMATIONS.* keys. */
export const ACTION_KINDS: Record<AutomationActionType, {integration: IntegrationType | null; commands: string[]; target: boolean; icon: string}> = {
  NOTIFY: {integration: null, commands: [], target: false, icon: 'pi-send'},
  PROXMOX_GUEST_POWER: {integration: IntegrationType.PROXMOX, commands: ['start', 'shutdown', 'reboot', 'stop'], target: true, icon: 'pi-server'},
  UPSNAP_POWER: {integration: IntegrationType.UPSNAP, commands: ['wake', 'shutdown', 'reboot', 'sleep'], target: true, icon: 'pi-power-off'},
  PORTAINER_CONTAINER: {integration: IntegrationType.PORTAINER, commands: ['restart', 'start', 'stop'], target: true, icon: 'pi-box'},
  PIHOLE_BLOCKING: {integration: IntegrationType.PIHOLE, commands: ['disable', 'enable'], target: false, icon: 'pi-shield'},
  HOME_ASSISTANT_AUTOMATION: {integration: IntegrationType.HOME_ASSISTANT, commands: ['run', 'enable', 'disable'], target: true, icon: 'pi-home'},
  AGENT_SERVICE: {integration: IntegrationType.AGENT, commands: ['restart', 'start', 'stop'], target: true, icon: 'pi-cog'},
  AGENT_CONTAINER: {integration: IntegrationType.AGENT, commands: ['restart', 'start', 'stop'], target: true, icon: 'pi-box'},
};

@Injectable({providedIn: 'root'})
export class AutomationsService {
  private http = inject(HttpClient);
  private api = `${environment.apiUrl}/automations`;

  list(): Observable<Automation[]> {
    return this.http.get<Automation[]>(this.api);
  }

  create(request: AutomationRequest): Observable<Automation> {
    return this.http.post<Automation>(this.api, request);
  }

  update(id: string, request: AutomationRequest): Observable<Automation> {
    return this.http.put<Automation>(`${this.api}/${id}`, request);
  }

  delete(id: string): Observable<unknown> {
    return this.http.delete(`${this.api}/${id}`);
  }

  runNow(id: string): Observable<AutomationRun> {
    return this.http.post<AutomationRun>(`${this.api}/${id}/run`, {});
  }

  runs(id: string): Observable<AutomationRun[]> {
    return this.http.get<AutomationRun[]>(`${this.api}/${id}/runs`);
  }

  targets(type: AutomationActionType, integrationId: string): Observable<{value: string; label: string}[]> {
    return this.http.get<{value: string; label: string}[]>(`${this.api}/targets`, {params: {type, integrationId}});
  }
}
