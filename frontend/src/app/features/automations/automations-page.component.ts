import {Component, computed, inject, OnInit, signal} from '@angular/core';
import {RouterLink} from '@angular/router';
import {TranslatePipe, TranslateService} from '@ngx-translate/core';
import {ButtonModule} from 'primeng/button';
import {MessageService} from 'primeng/api';
import {UserMenuComponent} from '../../shared/components/user-menu/user-menu.component';
import {
  ACTION_KINDS,
  Automation,
  AutomationAction,
  AutomationRun,
  AutomationsService
} from '../../core/services/automations/automations.service';
import {LanguageService} from '../../core/services/language.service';
import {AutomationEditorComponent} from './automation-editor.component';
import {localeFor} from '../../core/i18n/widget-text';

/** "When this happens, do that": the user's automations, with their last runs. */
@Component({
  selector: 'app-automations-page',
  standalone: true,
  imports: [RouterLink, TranslatePipe, ButtonModule, UserMenuComponent, AutomationEditorComponent],
  template: `
    <div class="hl-page min-h-screen bg-gray-100 p-4 pb-16 md:p-8">
      <div class="mx-auto flex max-w-4xl flex-col gap-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 class="m-0 text-2xl font-bold text-color">{{ 'APP.AUTOMATIONS.TITLE' | translate }}</h1>
            <p class="m-0 mt-1 text-sm text-color-secondary">{{ 'APP.AUTOMATIONS.INTRO' | translate }}</p>
          </div>
          <div class="flex items-center gap-2">
            <p-button [label]="'APP.AUTOMATIONS.NEW' | translate" icon="pi pi-plus" (onClick)="openEditor(null)"/>
            <p-button [label]="'APP.APPEARANCE.BACK' | translate" icon="pi pi-arrow-left" severity="secondary" routerLink="/dashboard"/>
            <app-user-menu></app-user-menu>
          </div>
        </div>

        @for (automation of automations(); track automation.id) {
          <article class="rounded-lg border border-gray-200 bg-white p-4" [class.opacity-60]="!automation.enabled">
            <div class="flex flex-wrap items-start gap-3">
              <div class="min-w-0 flex-1">
                <h2 class="m-0 flex flex-wrap items-center gap-2 text-lg font-semibold">
                  {{ automation.name }}
                  @if (!automation.enabled) {
                    <span class="rounded bg-gray-200 px-2 py-0.5 text-xs font-semibold text-gray-600">{{ 'APP.AUTOMATIONS.OFF' | translate }}</span>
                  }
                </h2>
                <p class="m-0 mt-1 text-sm">
                  <span class="font-semibold">{{ 'APP.AUTOMATIONS.WHEN' | translate }}</span> {{ describeTrigger(automation) }}
                </p>
                <ul class="m-0 mt-1 list-none p-0 text-sm">
                  @for (action of automation.actions; track $index) {
                    <li class="flex items-center gap-2">
                      <i class="pi text-xs text-color-secondary" [class]="kinds[action.type].icon" aria-hidden="true"></i>
                      {{ describeAction(action) }}
                    </li>
                  }
                </ul>
                @if (automation.lastRun; as run) {
                  <p class="m-0 mt-2 flex items-center gap-2 text-xs text-color-secondary">
                    <i class="pi" [class]="run.success ? 'pi-check-circle text-green-600' : 'pi-times-circle text-red-600'" aria-hidden="true"></i>
                    {{ 'APP.AUTOMATIONS.LAST_RUN' | translate }} {{ when(run.startedAt) }} · {{ reason(run.reason) }}
                  </p>
                } @else {
                  <p class="m-0 mt-2 text-xs text-color-secondary">{{ 'APP.AUTOMATIONS.NEVER_RAN' | translate }}</p>
                }
              </div>
              <div class="flex flex-wrap gap-1">
                <p-button [label]="'APP.AUTOMATIONS.RUN_NOW' | translate" icon="pi pi-play" size="small" severity="secondary" [outlined]="true"
                          [loading]="busy() === automation.id" (onClick)="runNow(automation)"/>
                <p-button icon="pi pi-history" size="small" severity="secondary" [text]="true" [ariaLabel]="'APP.AUTOMATIONS.HISTORY' | translate"
                          (onClick)="toggleHistory(automation)"/>
                <p-button [icon]="automation.enabled ? 'pi pi-pause' : 'pi pi-play-circle'" size="small" severity="secondary" [text]="true"
                          [ariaLabel]="(automation.enabled ? 'APP.AUTOMATIONS.TURN_OFF' : 'APP.AUTOMATIONS.TURN_ON') | translate"
                          (onClick)="toggleEnabled(automation)"/>
                <p-button icon="pi pi-pencil" size="small" severity="secondary" [text]="true" [ariaLabel]="'APP.AUTOMATIONS.EDIT' | translate"
                          (onClick)="openEditor(automation)"/>
                <p-button icon="pi pi-trash" size="small" severity="danger" [text]="true" [ariaLabel]="'APP.COMMON.DELETE' | translate"
                          (onClick)="remove(automation)"/>
              </div>
            </div>
            @if (historyOf() === automation.id) {
              <ul class="m-0 mt-3 flex list-none flex-col divide-y divide-gray-100 border-t border-gray-100 p-0">
                @for (run of history(); track run.id) {
                  <li class="py-2 text-sm">
                    <div class="flex items-center gap-2">
                      <i class="pi" [class]="run.success ? 'pi-check-circle text-green-600' : 'pi-times-circle text-red-600'" aria-hidden="true"></i>
                      <span class="font-medium">{{ when(run.startedAt) }}</span>
                      <span class="text-color-secondary">{{ reason(run.reason) }}</span>
                    </div>
                    @if (run.details) {
                      <pre class="m-0 mt-1 whitespace-pre-wrap break-words font-mono text-xs text-color-secondary">{{ run.details }}</pre>
                    }
                  </li>
                } @empty {
                  <li class="py-2 text-sm text-color-secondary">{{ 'APP.AUTOMATIONS.NEVER_RAN' | translate }}</li>
                }
              </ul>
            }
          </article>
        } @empty {
          <div class="rounded-lg border border-dashed border-gray-300 bg-white p-8 text-center text-color-secondary">
            <i class="pi pi-bolt mb-2 text-3xl" aria-hidden="true"></i>
            <p class="m-0">{{ 'APP.AUTOMATIONS.EMPTY' | translate }}</p>
            <p class="m-0 mt-1 text-sm">{{ 'APP.AUTOMATIONS.EMPTY_EXAMPLES' | translate }}</p>
          </div>
        }
      </div>
    </div>

    @if (editorOpen()) {
      <app-automation-editor [(visible)]="editorOpen" [existing]="editing()" (saved)="load()"></app-automation-editor>
    }
  `,
})
export class AutomationsPageComponent implements OnInit {
  private service = inject(AutomationsService);
  private translate = inject(TranslateService);
  private messages = inject(MessageService);
  private language = inject(LanguageService);

  readonly kinds = ACTION_KINDS;
  automations = signal<Automation[]>([]);
  editorOpen = signal(false);
  editing = signal<Automation | null>(null);
  busy = signal<string | null>(null);
  historyOf = signal<string | null>(null);
  history = signal<AutomationRun[]>([]);
  private locale = computed(() => localeFor(this.language.currentLanguage()));

  ngOnInit() {
    this.load();
  }

  load() {
    this.service.list().subscribe(list => this.automations.set(list));
    const open = this.historyOf();
    if (open) this.service.runs(open).subscribe(runs => this.history.set(runs));
  }

  private t(key: string, params?: object): string {
    return this.translate.instant(key, params);
  }

  when(iso: string): string {
    return new Date(iso).toLocaleString(this.locale(), {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'});
  }

  /** The server writes why a run happened in English ("problem appeared: ..."); the known beginnings are translated. */
  reason(text: string): string {
    const known: [RegExp, string][] = [
      [/^run by hand$/, 'APP.AUTOMATIONS.REASON_HAND'],
      [/^problem appeared: /, 'APP.AUTOMATIONS.REASON_OPENED'],
      [/^problem stopped: /, 'APP.AUTOMATIONS.REASON_RESOLVED'],
      [/^schedule /, 'APP.AUTOMATIONS.REASON_SCHEDULE'],
    ];
    for (const [pattern, key] of known) {
      if (pattern.test(text)) return this.t(key) + text.replace(pattern, ' ').trimEnd();
    }
    return text;
  }

  describeTrigger(automation: Automation): string {
    const config = automation.triggerConfig ?? {};
    if (automation.triggerType === 'SCHEDULE') {
      const days = (config['days'] ?? []).map((day: number) => this.t(`APP.AUTOMATIONS.DAY_${day}`)).join(', ');
      return this.t('APP.AUTOMATIONS.SUMMARY_SCHEDULE', {time: config['time'], days});
    }
    const parts = [this.t(`APP.AUTOMATIONS.TRIGGER_${automation.triggerType}`).toLowerCase()];
    parts.push(config['minSeverity'] === 'bad' ? this.t('APP.AUTOMATIONS.SEVERITY_BAD').toLowerCase() : '');
    if (config['text']) parts.push(`„${config['text']}”`);
    if (automation.cooldownMinutes) parts.push(this.t('APP.AUTOMATIONS.SUMMARY_COOLDOWN', {minutes: automation.cooldownMinutes}));
    return parts.filter(Boolean).join(' · ');
  }

  describeAction(action: AutomationAction): string {
    const kind = this.t(`APP.AUTOMATIONS.ACTION_${action.type}`);
    if (action.type === 'NOTIFY') return `${kind}: ${action.message}`;
    const command = action.command ? this.t(`APP.AUTOMATIONS.COMMAND_${action.command}`) : '';
    const minutes = action.type === 'PIHOLE_BLOCKING' && action.command === 'disable' ? ` (${action.minutes} min)` : '';
    return `${kind}: ${command}${action.targetLabel ? ' · ' + action.targetLabel : ''}${minutes}`;
  }

  openEditor(automation: Automation | null) {
    this.editing.set(automation);
    this.editorOpen.set(true);
  }

  runNow(automation: Automation) {
    this.busy.set(automation.id);
    this.service.runNow(automation.id).subscribe({
      next: run => {
        this.busy.set(null);
        this.messages.add({
          severity: run.success ? 'success' : 'warn',
          summary: this.t(run.success ? 'APP.AUTOMATIONS.RAN_OK' : 'APP.AUTOMATIONS.RAN_FAILED'),
          detail: run.details ?? undefined,
        });
        this.load();
      },
      error: response => {
        this.busy.set(null);
        this.messages.add({severity: 'error', summary: this.t('APP.AUTOMATIONS.RAN_FAILED'), detail: response?.error?.message});
      },
    });
  }

  toggleHistory(automation: Automation) {
    if (this.historyOf() === automation.id) {
      this.historyOf.set(null);
      return;
    }
    this.historyOf.set(automation.id);
    this.history.set([]);
    this.service.runs(automation.id).subscribe(runs => this.history.set(runs));
  }

  toggleEnabled(automation: Automation) {
    const {id, lastRun, lastRunAt, ...request} = automation;
    this.service.update(id, {...request, enabled: !automation.enabled}).subscribe({
      next: () => this.load(),
      error: response => this.messages.add({severity: 'error', summary: response?.error?.message}),
    });
  }

  remove(automation: Automation) {
    if (!confirm(this.t('APP.AUTOMATIONS.DELETE_CONFIRM', {name: automation.name}))) return;
    this.service.delete(automation.id).subscribe(() => this.load());
  }
}
