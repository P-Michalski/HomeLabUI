import {Component, computed, inject, OnDestroy, OnInit, signal} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {RouterLink} from '@angular/router';
import {HttpErrorResponse} from '@angular/common/http';
import {TranslatePipe, TranslateService} from '@ngx-translate/core';
import {ButtonModule} from 'primeng/button';
import {DialogModule} from 'primeng/dialog';
import {InputTextModule} from 'primeng/inputtext';
import {CheckboxModule} from 'primeng/checkbox';
import {MessageService} from 'primeng/api';
import {UserMenuComponent} from '../../shared/components/user-menu/user-menu.component';
import {AgentCommandInfo, AgentInfo, AgentService, AllowChoice, allowOption, InstallCommand} from '../../core/services/agents/agent.service';
import {LanguageService} from '../../core/services/language.service';
import {localeFor} from '../../core/i18n/widget-text';
import {Problem, ProblemsService} from '../../core/services/problems/problems.service';
import {ProblemItemComponent} from '../../shared/components/problems-bar/problem-item.component';

/**
 * Agents for administrators: each host with the HomeLabUI agent, adding one (a command to paste on the host),
 * a new install command, removing one and what it was asked to do.
 */
@Component({
  selector: 'app-agents-page',
  standalone: true,
  imports: [FormsModule, RouterLink, TranslatePipe, ButtonModule, DialogModule, InputTextModule, CheckboxModule, UserMenuComponent, ProblemItemComponent],
  template: `
    <div class="hl-page min-h-screen bg-gray-100 p-4 pb-16 md:p-8">
      <div class="mx-auto flex max-w-6xl flex-col gap-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="min-w-0 flex-1">
            <h1 class="m-0 text-2xl font-bold text-color">{{ 'APP.AGENTS.TITLE' | translate }}</h1>
            <p class="m-0 mt-1 text-sm text-color-secondary">{{ 'APP.AGENTS.INTRO' | translate }}</p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            @if (updatable().length > 1) {
              <p-button [label]="'APP.AGENTS.UPDATE_ALL' | translate: {count: updatable().length}" icon="pi pi-refresh" severity="info"
                        (onClick)="updateAll()" data-testid="update-all"/>
            }
            <p-button [label]="'APP.AGENTS.ADD' | translate" icon="pi pi-plus" [disabled]="!available()" (onClick)="openAdd()" data-testid="add-agent"/>
            <p-button [label]="'APP.APPEARANCE.BACK' | translate" icon="pi pi-arrow-left" severity="secondary" routerLink="/dashboard"/>
            <app-user-menu></app-user-menu>
          </div>
        </div>

        @if (!available() && loaded()) {
          <p class="m-0 rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800" role="status">{{ 'APP.AGENTS.UNAVAILABLE' | translate }}</p>
        }

        <div class="grid grid-cols-1 gap-4 md:grid-cols-2" data-testid="agents">
          @for (agent of agents(); track agent.id) {
            <article class="flex flex-col gap-3 rounded-lg border border-gray-200 bg-white p-4" [attr.data-id]="agent.id">
              <div class="flex items-start gap-3">
                <span class="mt-1.5 inline-block h-3 w-3 shrink-0 rounded-full" [class]="dot(agent)" [attr.title]="state(agent) | translate" aria-hidden="true"></span>
                <div class="min-w-0 flex-1">
                  <h2 class="m-0 flex flex-wrap items-center gap-2 text-lg font-bold">
                    {{ agent.name }}
                    <span class="rounded px-2 py-0.5 text-xs font-semibold" [class]="badge(agent)">{{ state(agent) | translate }}</span>
                    @if (inProgress().has(agent.id)) {
                      <span class="flex items-center gap-1 rounded bg-blue-100 px-2 py-0.5 text-xs font-semibold text-blue-700" role="status" data-testid="updating">
                        <i class="pi pi-spin pi-spinner text-[0.65rem]" aria-hidden="true"></i>{{ 'APP.AGENTS.UPDATING' | translate }}
                      </span>
                    } @else if (canUpdate(agent)) {
                      <button type="button" class="cursor-pointer rounded border-0 bg-blue-600 px-2 py-0.5 text-xs font-semibold text-white"
                              [title]="version()" (click)="update(agent)" data-testid="update-now">{{ 'APP.AGENTS.UPDATE_NOW' | translate }}</button>
                    } @else if (outdated(agent)) {
                      <button type="button" class="cursor-pointer rounded border-0 bg-blue-100 px-2 py-0.5 text-xs font-semibold text-blue-700"
                              (click)="openUpdate(agent)" data-testid="update-available">{{ 'APP.AGENTS.UPDATE_AVAILABLE' | translate }}</button>
                    }
                  </h2>
                  <div class="text-xs text-gray-500">
                    @if (agent.hostname) { {{ agent.hostname }} }
                    @if (agent.os) { · {{ agent.os }} }
                    @if (agent.arch) { · {{ agent.arch }} }
                    @if (agent.version) { · {{ 'APP.AGENTS.VERSION' | translate: {version: agent.version} }} }
                  </div>
                  <div class="text-xs text-gray-500">
                    @if (agent.lastSeenAt) {
                      {{ 'APP.AGENTS.LAST_SEEN' | translate: {time: time(agent.lastSeenAt)} }}@if (agent.lastAddress) { · {{ agent.lastAddress }} }
                    } @else if (agent.codeExpiresAt) {
                      {{ 'APP.AGENTS.CODE_VALID' | translate: {time: time(agent.codeExpiresAt)} }}
                    }
                  </div>
                </div>
              </div>

              @if (agent.enrolled && agent.cpuPercent !== null) {
                <div class="grid grid-cols-3 gap-2 text-xs">
                  @for (meter of meters(agent); track meter.label) {
                    <div>
                      <div class="flex justify-between text-gray-600"><span>{{ meter.label | translate }}</span><span class="font-semibold">{{ meter.value === null ? '-' : round(meter.value) + '%' }}</span></div>
                      <div class="mt-1 h-1.5 overflow-hidden rounded bg-gray-200">
                        <div class="h-full rounded" [class]="meter.value !== null && meter.value >= 90 ? 'bg-red-500' : 'bg-primary'" [style.width.%]="meter.value ?? 0"></div>
                      </div>
                    </div>
                  }
                </div>
              }

              <div class="flex flex-wrap gap-1 text-xs">
                @for (permission of agent.allowed; track permission) {
                  <span class="rounded bg-gray-100 px-2 py-0.5 font-mono text-gray-700">{{ permission }}</span>
                } @empty {
                  @if (agent.enrolled) {
                    <span class="rounded bg-gray-100 px-2 py-0.5 text-gray-700">{{ 'APP.AGENTS.READ_ONLY' | translate }}</span>
                  }
                }
                @let found = problemsOf(agent);
                @if (found.active.length || found.accepted.length) {
                  <button type="button" class="cursor-pointer rounded border-0 px-2 py-0.5 text-xs"
                          [class]="found.active.length ? 'bg-amber-100 text-amber-800' : 'bg-gray-100 text-gray-700'"
                          [attr.aria-expanded]="expanded() === agent.id" (click)="toggleProblems(agent)" data-testid="agent-problems">
                    {{ (found.active.length ? 'APP.AGENTS.PROBLEMS' : 'APP.AGENTS.PROBLEMS_ACCEPTED') | translate: {count: found.active.length, accepted: found.accepted.length} }}
                    <i class="pi text-[0.65rem]" [class]="expanded() === agent.id ? 'pi-chevron-up' : 'pi-chevron-down'" aria-hidden="true"></i>
                  </button>
                }
              </div>

              @if (expanded() === agent.id) {
                @let found = problemsOf(agent);
                <div class="flex flex-col gap-2" data-testid="agent-problem-list">
                  @for (problem of found.active; track problem.id) {
                    <div class="rounded-lg border border-gray-200 p-2">
                      <app-problem-item [problem]="problem" (acknowledge)="problems.acknowledge(problem)" (unacknowledge)="problems.unacknowledge(problem)"/>
                    </div>
                  }
                  @if (found.accepted.length) {
                    <div class="text-xs font-semibold text-gray-500">{{ 'APP.AGENTS.ACCEPTED' | translate }}</div>
                    @for (problem of found.accepted; track problem.id) {
                      <div class="rounded-lg border border-dashed border-gray-200 p-2 opacity-80">
                        <app-problem-item [problem]="problem" (acknowledge)="problems.acknowledge(problem)" (unacknowledge)="problems.unacknowledge(problem)"/>
                      </div>
                    }
                  }
                  <a class="self-end text-xs" routerLink="/problems" [queryParams]="{q: agent.name}">{{ 'APP.AGENTS.SHOW_PROBLEMS' | translate }}</a>
                </div>
              }

              <div class="mt-auto flex flex-wrap items-center justify-end gap-2">
                <p-button icon="pi pi-history" severity="secondary" [text]="true" size="small" [label]="'APP.AGENTS.HISTORY' | translate"
                          [disabled]="!agent.enrolled" (onClick)="openHistory(agent)"/>
                <p-button icon="pi pi-key" severity="secondary" [text]="true" size="small" [label]="'APP.AGENTS.NEW_CODE' | translate"
                          [disabled]="!available()" (onClick)="openRenew(agent)"/>
                <p-button icon="pi pi-trash" severity="danger" [text]="true" size="small" [ariaLabel]="'APP.AGENTS.REMOVE' | translate"
                          (onClick)="remove(agent)"/>
              </div>
            </article>
          } @empty {
            @if (loaded()) {
              <p class="text-sm text-color-secondary">{{ 'APP.AGENTS.EMPTY' | translate }}</p>
            }
          }
        </div>
        <p class="m-0 text-xs text-color-secondary">{{ 'APP.AGENTS.HOWTO' | translate }}</p>
      </div>
    </div>

    <p-dialog [visible]="dialog() !== null" (visibleChange)="!$event && closeDialog()" [modal]="true" [style]="{width: '46rem'}"
              [header]="(dialog()?.renew ? 'APP.AGENTS.NEW_CODE_TITLE' : 'APP.AGENTS.ADD') | translate: {name: dialog()?.renew?.name}">
      @if (dialog(); as current) {
        @if (!result()) {
          <form class="flex flex-col gap-3" (ngSubmit)="submit()">
            @if (!current.renew) {
              <label class="flex flex-col gap-1 text-sm font-semibold">
                {{ 'APP.AGENTS.NAME' | translate }}
                <input pInputText name="name" [(ngModel)]="name" maxlength="100" required [placeholder]="'APP.AGENTS.NAME_HINT' | translate" data-testid="agent-name"/>
              </label>
            }
            <label class="flex items-start gap-2 rounded border border-blue-200 bg-blue-50 p-3 text-sm">
              <p-checkbox [binary]="true" name="agentUpdate" [(ngModel)]="allow.agentUpdate" data-testid="allow-agent-update"/>
              <span><strong>{{ 'APP.AGENTS.ALLOW_AGENT_UPDATE' | translate }}</strong>
                <small class="block text-color-secondary">{{ 'APP.AGENTS.ALLOW_AGENT_UPDATE_NOTE' | translate }}</small>
              </span>
            </label>
            <fieldset class="m-0 flex flex-col gap-2 rounded border border-gray-200 p-3">
              <legend class="px-1 text-sm font-semibold">{{ 'APP.AGENTS.ALLOW' | translate }}</legend>
              <p class="m-0 text-xs text-color-secondary">{{ 'APP.AGENTS.ALLOW_INTRO' | translate }}</p>
              <label class="flex items-center gap-2 text-sm"><p-checkbox [binary]="true" name="containers" [(ngModel)]="allow.containers"/>{{ 'APP.AGENTS.ALLOW_CONTAINERS' | translate }}</label>
              <label class="flex items-center gap-2 text-sm"><p-checkbox [binary]="true" name="updates" [(ngModel)]="allow.updates"/>{{ 'APP.AGENTS.ALLOW_UPDATES' | translate }}</label>
              <label class="flex items-center gap-2 text-sm"><p-checkbox [binary]="true" name="reboot" [(ngModel)]="allow.reboot"/>{{ 'APP.AGENTS.ALLOW_REBOOT' | translate }}</label>
              <label class="flex flex-col gap-1 text-sm">
                {{ 'APP.AGENTS.ALLOW_SERVICES' | translate }}
                <input pInputText name="services" [(ngModel)]="allow.services" placeholder="nginx, smartd" class="font-mono"/>
              </label>
            </fieldset>
            @if (error()) {
              <small class="text-red-600" role="alert">{{ error() }}</small>
            }
            <div class="flex justify-end gap-2">
              <p-button [label]="'APP.COMMON.CANCEL' | translate" severity="secondary" [text]="true" (onClick)="closeDialog()"/>
              <p-button type="submit" [label]="'APP.AGENTS.GET_COMMAND' | translate" icon="pi pi-angle-right" [loading]="busy()"
                        [disabled]="!current.renew && !name.trim()" data-testid="get-command"/>
            </div>
          </form>
        } @else {
          @let install = result()!;
          <div class="flex flex-col gap-3">
            <p class="m-0 text-sm">{{ 'APP.AGENTS.RUN_AS_ROOT' | translate }}</p>
            <div class="relative">
              <textarea readonly rows="5" class="w-full rounded border border-gray-300 bg-gray-50 p-2 pr-12 font-mono text-xs" spellcheck="false"
                        [value]="install.command" (focus)="$any($event.target).select()" data-testid="install-command"
                        [attr.aria-label]="'APP.AGENTS.COMMAND' | translate"></textarea>
              <p-button icon="pi pi-copy" [text]="true" size="small" class="absolute right-1 top-1" [ariaLabel]="'APP.AGENTS.COPY' | translate"
                        (onClick)="copy(install.command)"/>
            </div>
            <p class="m-0 text-xs text-color-secondary">{{ 'APP.AGENTS.COMMAND_NOTE' | translate: {time: time(install.expiresAt)} }}</p>
            @if (connected()) {
              <p class="m-0 rounded border border-green-300 bg-green-50 p-2 text-sm text-green-800" role="status" data-testid="connected">
                <i class="pi pi-check-circle" aria-hidden="true"></i> {{ 'APP.AGENTS.CONNECTED' | translate: {host: connected()} }}
              </p>
            } @else {
              <p class="m-0 flex items-center gap-2 text-sm text-color-secondary" role="status">
                <i class="pi pi-spin pi-spinner" aria-hidden="true"></i> {{ 'APP.AGENTS.WAITING' | translate }}
              </p>
            }
            <details class="text-xs text-color-secondary">
              <summary class="cursor-pointer">{{ 'APP.AGENTS.UNINSTALL' | translate }}</summary>
              <code class="mt-1 block break-all rounded bg-gray-50 p-2">{{ install.uninstall }}</code>
            </details>
            <div class="flex justify-end">
              <p-button [label]="'APP.AGENTS.DONE' | translate" (onClick)="closeDialog()"/>
            </div>
          </div>
        }
      }
    </p-dialog>

    <p-dialog [visible]="updating() !== null" (visibleChange)="!$event && updating.set(null)" [modal]="true" [style]="{width: '46rem'}"
              [header]="'APP.AGENTS.UPDATE_TITLE' | translate: {name: updating()?.name, version: version()}">
      <div class="flex flex-col gap-3">
        <p class="m-0 text-sm">{{ 'APP.AGENTS.UPDATE_INTRO' | translate: {current: updating()?.version} }}</p>
        @if (!updating()?.allowed?.includes('agent.update')) {
          <label class="flex items-start gap-2 text-sm">
            <p-checkbox [binary]="true" name="grantUpdate" [ngModel]="grantUpdate()" (ngModelChange)="grantUpdate.set($event)" data-testid="grant-update"/>
            <span>{{ 'APP.AGENTS.ALLOW_AGENT_UPDATE' | translate }}
              <small class="block text-color-secondary">{{ 'APP.AGENTS.ALLOW_AGENT_UPDATE_NOTE' | translate }}</small>
            </span>
          </label>
        }
        <div class="relative">
          <textarea readonly rows="4" class="w-full rounded border border-gray-300 bg-gray-50 p-2 pr-12 font-mono text-xs" spellcheck="false"
                    [value]="manualUpdate()" (focus)="$any($event.target).select()" [attr.aria-label]="'APP.AGENTS.COMMAND' | translate"></textarea>
          <p-button icon="pi pi-copy" [text]="true" size="small" class="absolute right-1 top-1" [ariaLabel]="'APP.AGENTS.COPY' | translate"
                    (onClick)="copy(manualUpdate())"/>
        </div>
        <div class="flex justify-end">
          <p-button [label]="'APP.AGENTS.DONE' | translate" (onClick)="updating.set(null)"/>
        </div>
      </div>
    </p-dialog>

    <p-dialog [visible]="historyOf() !== null" (visibleChange)="!$event && historyOf.set(null)" [modal]="true" [style]="{width: '50rem'}"
              [header]="'APP.AGENTS.HISTORY_TITLE' | translate: {name: historyOf()?.name}">
      <ul class="m-0 flex list-none flex-col divide-y divide-gray-100 p-0">
        @for (command of history(); track command.id) {
          <li class="flex flex-col gap-1 py-2 text-sm">
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-mono font-semibold">{{ command.action }} {{ command.target ?? '' }}</span>
              <span class="rounded px-2 py-0.5 text-xs font-semibold"
                    [class]="command.status === 'DONE' ? 'bg-green-100 text-green-800' : command.status === 'FAILED' || command.status === 'EXPIRED' ? 'bg-red-100 text-red-700' : 'bg-gray-100 text-gray-700'">
                {{ 'APP.AGENTS.STATUS_' + command.status | translate }}
              </span>
              <span class="ml-auto text-xs text-gray-500">{{ time(command.createdAt) }} · {{ command.requestedBy }}</span>
            </div>
            @if (command.output) {
              <pre class="m-0 max-h-32 overflow-auto whitespace-pre-wrap rounded bg-gray-50 p-2 text-xs">{{ command.output }}</pre>
            }
          </li>
        } @empty {
          <li class="py-2 text-sm text-color-secondary">{{ 'APP.AGENTS.NO_HISTORY' | translate }}</li>
        }
      </ul>
    </p-dialog>
  `,
})
export class AgentsPageComponent implements OnInit, OnDestroy {
  private service = inject(AgentService);
  private messages = inject(MessageService);
  private translate = inject(TranslateService);
  private language = inject(LanguageService);
  /** The problem log, kept current over the live stream; accepting a problem here is the same as in the log. */
  problems = inject(ProblemsService);
  expanded = signal<string | null>(null);

  agents = signal<AgentInfo[]>([]);
  available = signal(false);
  version = signal<string | null>(null);
  updateCommand = signal<string | null>(null);
  updating = signal<AgentInfo | null>(null);
  /** Adds the permission to update from here to the command that is run on the host. */
  grantUpdate = signal(false);
  manualUpdate = computed(() => (this.updateCommand() ?? '') + (this.grantUpdate() ? ' --allow agent-update' : ''));
  /** Agents asked to update, until they report the new version. */
  inProgress = signal<ReadonlySet<string>>(new Set());
  updatable = computed(() => this.agents().filter(agent => this.canUpdate(agent) && !this.inProgress().has(agent.id)));
  loaded = signal(false);
  dialog = signal<{renew: AgentInfo | null} | null>(null);
  result = signal<InstallCommand | null>(null);
  busy = signal(false);
  error = signal<string | null>(null);
  historyOf = signal<AgentInfo | null>(null);
  history = signal<AgentCommandInfo[]>([]);
  name = '';
  allow: AllowChoice = {containers: false, services: '', reboot: false, updates: false, agentUpdate: false};
  private locale = computed(() => localeFor(this.language.currentLanguage()));
  private timer?: ReturnType<typeof setInterval>;

  /** When the shown install command was issued. */
  private issuedAt = 0;

  /** The host of the agent the dialog is waiting for, once it used the code and reported. */
  connected = computed(() => {
    const waiting = this.result();
    const agent = waiting && this.agents().find(item => item.id === waiting.agent.id);
    if (!agent || !agent.enrolled || agent.codeExpiresAt || !agent.lastSeenAt || Date.parse(agent.lastSeenAt) < this.issuedAt) return null;
    return agent.hostname ?? agent.name;
  });

  ngOnInit() {
    this.problems.start();
    this.load();
    // Often enough to see a new agent connect while the dialog is open.
    this.timer = setInterval(() => this.load(), 5000);
  }

  ngOnDestroy() {
    clearInterval(this.timer);
    this.problems.stop();
  }

  private load() {
    this.service.list().subscribe({
      next: list => {
        this.agents.set(list.agents);
        this.available.set(list.available);
        this.version.set(list.version);
        this.updateCommand.set(list.updateCommand);
        this.loaded.set(true);
      },
      error: () => this.loaded.set(true),
    });
  }

  private t(key: string, params?: object): string {
    return this.translate.instant(key, params);
  }

  time(iso: string): string {
    return new Date(iso).toLocaleString(this.locale(), {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'});
  }

  /** The agent runs another version than this HomeLabUI hands out. */
  outdated(agent: AgentInfo): boolean {
    return !!this.version() && !!this.updateCommand() && agent.enrolled && !!agent.version && agent.version !== this.version();
  }

  /** Outdated, and its host lets HomeLabUI update it. */
  canUpdate(agent: AgentInfo): boolean {
    return this.outdated(agent) && agent.online && agent.allowed.includes('agent.update');
  }

  openUpdate(agent: AgentInfo) {
    this.grantUpdate.set(!agent.allowed.includes('agent.update'));
    this.updating.set(agent);
  }

  update(agent: AgentInfo) {
    if (this.inProgress().has(agent.id)) return;
    this.setInProgress(agent.id, true);
    this.service.update(agent.id).subscribe({
      next: () => {
        this.setInProgress(agent.id, false);
        // Its next report brings the new version; until then the old one would offer the update again.
        this.agents.update(list => list.map(item => item.id === agent.id ? {...item, version: this.version()} : item));
        this.messages.add({severity: 'success', summary: this.t('APP.AGENTS.UPDATED', {name: agent.name})});
      },
      error: (error: HttpErrorResponse) => {
        this.setInProgress(agent.id, false);
        this.messages.add({severity: 'error', summary: error.error?.message ?? this.t('APP.AGENTS.FAILED'), life: 10000});
      },
    });
  }

  updateAll() {
    this.updatable().forEach(agent => this.update(agent));
  }

  private setInProgress(id: string, active: boolean) {
    this.inProgress.update(ids => {
      const next = new Set(ids);
      if (active) next.add(id); else next.delete(id);
      return next;
    });
  }

  state(agent: AgentInfo): string {
    if (!agent.enrolled) return 'APP.AGENTS.NOT_INSTALLED';
    return agent.online ? 'APP.AGENTS.ONLINE' : 'APP.AGENTS.OFFLINE';
  }

  dot(agent: AgentInfo): string {
    return !agent.enrolled ? 'bg-gray-400' : agent.online ? 'bg-green-500' : 'bg-red-500';
  }

  badge(agent: AgentInfo): string {
    return !agent.enrolled ? 'bg-gray-100 text-gray-700' : agent.online ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-700';
  }

  /** An agent's open problems, new ones and accepted ones, worst first. Nothing is hidden. */
  problemsOf(agent: AgentInfo): {active: Problem[]; accepted: Problem[]} {
    const mine = this.problems.open().filter(problem => problem.integrationId === agent.integrationId);
    const worstFirst = (a: Problem, b: Problem) => (a.severity === b.severity ? 0 : a.severity === 'bad' ? -1 : 1);
    return {
      active: mine.filter(problem => !problem.acknowledgedAt).sort(worstFirst),
      accepted: mine.filter(problem => !!problem.acknowledgedAt).sort(worstFirst),
    };
  }

  toggleProblems(agent: AgentInfo) {
    this.expanded.update(id => id === agent.id ? null : agent.id);
  }

  round(value: number): number {
    return Math.round(value);
  }

  meters(agent: AgentInfo) {
    return [
      {label: 'APP.AGENTS.CPU', value: agent.cpuPercent},
      {label: 'APP.AGENTS.MEMORY', value: agent.memoryPercent},
      {label: 'APP.AGENTS.DISK', value: agent.diskPercent},
    ];
  }

  openAdd() {
    this.name = '';
    // Asked for every new agent and suggested: without it each update means a command on the host.
    this.allow = {containers: false, services: '', reboot: false, updates: false, agentUpdate: true};
    this.error.set(null);
    this.result.set(null);
    this.dialog.set({renew: null});
  }

  openRenew(agent: AgentInfo) {
    this.allow = {
      containers: agent.allowed.includes('container:*'),
      services: agent.allowed.filter(entry => entry.startsWith('service:')).map(entry => entry.slice(8)).join(', '),
      reboot: agent.allowed.includes('reboot'),
      updates: agent.allowed.includes('updates.refresh'),
      agentUpdate: agent.allowed.includes('agent.update'),
    };
    this.error.set(null);
    this.result.set(null);
    this.dialog.set({renew: agent});
  }

  closeDialog() {
    this.dialog.set(null);
    this.result.set(null);
  }

  submit() {
    const current = this.dialog();
    if (!current) return;
    this.busy.set(true);
    this.error.set(null);
    const allow = allowOption(this.allow);
    const request = current.renew ? this.service.renewCode(current.renew.id, allow) : this.service.create(this.name.trim(), allow);
    request.subscribe({
      next: install => {
        this.busy.set(false);
        this.issuedAt = Date.now() - 5000;
        this.result.set(install);
        this.load();
      },
      error: (error: HttpErrorResponse) => {
        this.busy.set(false);
        this.error.set(error.error?.message ?? this.t('APP.AGENTS.FAILED'));
      },
    });
  }

  copy(text: string) {
    navigator.clipboard?.writeText(text).then(
      () => this.messages.add({severity: 'success', summary: this.t('APP.AGENTS.COPIED')}),
      () => this.messages.add({severity: 'warn', summary: this.t('APP.AGENTS.COPY_FAILED')}));
  }

  openHistory(agent: AgentInfo) {
    this.history.set([]);
    this.historyOf.set(agent);
    this.service.history(agent.id).subscribe(list => this.history.set(list));
  }

  remove(agent: AgentInfo) {
    if (!confirm(this.t('APP.AGENTS.REMOVE_CONFIRM', {name: agent.name}))) return;
    this.service.remove(agent.id).subscribe({
      next: () => {
        this.messages.add({severity: 'success', summary: this.t('APP.AGENTS.REMOVED', {name: agent.name})});
        this.load();
      },
      error: (error: HttpErrorResponse) => this.messages.add({severity: 'error', summary: error.error?.message ?? this.t('APP.AGENTS.FAILED')}),
    });
  }
}
