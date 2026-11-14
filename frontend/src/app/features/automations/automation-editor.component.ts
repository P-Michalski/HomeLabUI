import {Component, computed, inject, input, model, OnInit, output, signal} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {TranslatePipe} from '@ngx-translate/core';
import {ButtonModule} from 'primeng/button';
import {DialogModule} from 'primeng/dialog';
import {
  ACTION_KINDS,
  Automation,
  AutomationAction,
  AutomationActionType,
  AutomationRequest,
  AutomationsService,
  AutomationTrigger
} from '../../core/services/automations/automations.service';
import {IntegrationService} from '../../core/services/integrations/integration.service';
import {IntegrationResponse} from '../../core/models/integrations/integration.model';

const DAYS = [1, 2, 3, 4, 5, 6, 7];

/** One action while it is being edited, with the choices loaded for it. */
interface EditedAction extends AutomationAction {
  targets: {value: string; label: string}[];
  loadingTargets: boolean;
  targetError: string | null;
}

/** The form for creating or changing an automation. */
@Component({
  selector: 'app-automation-editor',
  standalone: true,
  imports: [FormsModule, TranslatePipe, ButtonModule, DialogModule],
  template: `
    <p-dialog [(visible)]="visible" [modal]="true" [style]="{width: '760px'}" [breakpoints]="{'800px': '96vw'}"
              [header]="(existing() ? 'APP.AUTOMATIONS.EDIT' : 'APP.AUTOMATIONS.NEW') | translate">
      <form class="flex flex-col gap-5" (ngSubmit)="save()">
        <label class="flex flex-col gap-1 text-sm font-semibold">
          {{ 'APP.AUTOMATIONS.NAME' | translate }}
          <input name="name" [(ngModel)]="name" maxlength="100" required class="rounded border border-gray-300 px-2 py-1.5 font-normal"
                 [placeholder]="'APP.AUTOMATIONS.NAME_EXAMPLE' | translate"/>
        </label>

        <fieldset class="m-0 flex flex-col gap-3 rounded border border-gray-200 p-3">
          <legend class="px-1 text-sm font-semibold">{{ 'APP.AUTOMATIONS.WHEN' | translate }}</legend>
          <div class="flex flex-wrap gap-2" role="radiogroup">
            @for (option of triggers; track option) {
              <button type="button" role="radio" [attr.aria-checked]="trigger() === option" (click)="trigger.set(option)"
                      class="cursor-pointer rounded border px-3 py-1.5 text-sm"
                      [class]="trigger() === option ? 'border-primary bg-primary text-primary-contrast' : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'">
                {{ 'APP.AUTOMATIONS.TRIGGER_' + option | translate }}
              </button>
            }
          </div>
          @if (trigger() === 'SCHEDULE') {
            <div class="flex flex-wrap items-end gap-4">
              <label class="flex flex-col gap-1 text-sm">
                {{ 'APP.AUTOMATIONS.TIME' | translate }}
                <input type="time" name="time" [(ngModel)]="time" required class="rounded border border-gray-300 px-2 py-1.5"/>
              </label>
              <div class="flex flex-col gap-1 text-sm" role="group" [attr.aria-label]="'APP.AUTOMATIONS.DAYS' | translate">
                {{ 'APP.AUTOMATIONS.DAYS' | translate }}
                <div class="flex gap-1">
                  @for (day of days; track day) {
                    <button type="button" (click)="toggleDay(day)" [attr.aria-pressed]="chosenDays().includes(day)"
                            class="h-8 w-9 cursor-pointer rounded border text-xs"
                            [class]="chosenDays().includes(day) ? 'border-primary bg-primary text-primary-contrast' : 'border-gray-300 bg-white text-gray-700'">
                      {{ 'APP.AUTOMATIONS.DAY_' + day | translate }}
                    </button>
                  }
                </div>
              </div>
            </div>
          } @else {
            <div class="flex flex-wrap items-end gap-4">
              <label class="flex flex-col gap-1 text-sm">
                {{ 'APP.AUTOMATIONS.FROM_INTEGRATION' | translate }}
                <select name="problemIntegration" [(ngModel)]="problemIntegration" class="rounded border border-gray-300 bg-white px-2 py-1.5">
                  <option [ngValue]="null">{{ 'APP.AUTOMATIONS.ANY_INTEGRATION' | translate }}</option>
                  @for (integration of integrations(); track integration.id) {
                    <option [ngValue]="integration.id">{{ integration.name }}</option>
                  }
                </select>
              </label>
              <label class="flex flex-col gap-1 text-sm">
                {{ 'APP.AUTOMATIONS.SEVERITY' | translate }}
                <select name="severity" [(ngModel)]="minSeverity" class="rounded border border-gray-300 bg-white px-2 py-1.5">
                  <option value="warning">{{ 'APP.AUTOMATIONS.SEVERITY_ANY' | translate }}</option>
                  <option value="bad">{{ 'APP.AUTOMATIONS.SEVERITY_BAD' | translate }}</option>
                </select>
              </label>
              <label class="flex min-w-48 flex-1 flex-col gap-1 text-sm">
                {{ 'APP.AUTOMATIONS.TEXT' | translate }}
                <input name="text" [(ngModel)]="text" maxlength="100" class="rounded border border-gray-300 px-2 py-1.5"
                       [placeholder]="'APP.AUTOMATIONS.TEXT_EXAMPLE' | translate"/>
              </label>
              <label class="flex flex-col gap-1 text-sm">
                {{ 'APP.AUTOMATIONS.COOLDOWN' | translate }}
                <input type="number" name="cooldown" [(ngModel)]="cooldown" min="0" max="1440" class="w-24 rounded border border-gray-300 px-2 py-1.5"/>
              </label>
            </div>
          }
        </fieldset>

        <fieldset class="m-0 flex flex-col gap-3 rounded border border-gray-200 p-3">
          <legend class="px-1 text-sm font-semibold">{{ 'APP.AUTOMATIONS.THEN' | translate }}</legend>
          @for (action of actions(); track $index; let i = $index) {
            <div class="flex flex-col gap-2 rounded border border-gray-200 bg-gray-50 p-3">
              <div class="flex flex-wrap items-end gap-3">
                <label class="flex flex-col gap-1 text-sm">
                  {{ 'APP.AUTOMATIONS.ACTION' | translate }} {{ i + 1 }}
                  <select [name]="'type' + i" [ngModel]="action.type" (ngModelChange)="setType(action, $event)" class="rounded border border-gray-300 bg-white px-2 py-1.5">
                    @for (type of actionTypes; track type) {
                      <option [ngValue]="type">{{ 'APP.AUTOMATIONS.ACTION_' + type | translate }}</option>
                    }
                  </select>
                </label>
                @if (kinds[action.type].integration) {
                  <label class="flex flex-col gap-1 text-sm">
                    {{ 'APP.AUTOMATIONS.INTEGRATION' | translate }}
                    <select [name]="'integration' + i" [ngModel]="action.integrationId" (ngModelChange)="setIntegration(action, $event)"
                            class="rounded border border-gray-300 bg-white px-2 py-1.5">
                      <option [ngValue]="undefined" disabled>{{ 'APP.WIDGET.CHOOSE' | translate }}</option>
                      @for (integration of integrationsOf(action.type); track integration.id) {
                        <option [ngValue]="integration.id">{{ integration.name }}</option>
                      }
                    </select>
                  </label>
                  @if (kinds[action.type].target) {
                    <label class="flex min-w-48 flex-1 flex-col gap-1 text-sm">
                      {{ 'APP.AUTOMATIONS.TARGET_' + action.type | translate }}
                      <select [name]="'target' + i" [ngModel]="action.target" (ngModelChange)="setTarget(action, $event)"
                              [disabled]="!action.integrationId || action.loadingTargets" class="rounded border border-gray-300 bg-white px-2 py-1.5">
                        <option [ngValue]="undefined" disabled>{{ (action.loadingTargets ? 'APP.AUDIT.LOADING' : 'APP.WIDGET.CHOOSE') | translate }}</option>
                        @if (action.target && !hasTarget(action)) {
                          <option [ngValue]="action.target">{{ action.targetLabel ?? action.target }}</option>
                        }
                        @for (target of action.targets; track target.value) {
                          <option [ngValue]="target.value">{{ target.label }}</option>
                        }
                      </select>
                    </label>
                  }
                  <label class="flex flex-col gap-1 text-sm">
                    {{ 'APP.AUTOMATIONS.COMMAND' | translate }}
                    <select [name]="'command' + i" [(ngModel)]="action.command" class="rounded border border-gray-300 bg-white px-2 py-1.5">
                      @for (command of kinds[action.type].commands; track command) {
                        <option [ngValue]="command">{{ 'APP.AUTOMATIONS.COMMAND_' + command | translate }}</option>
                      }
                    </select>
                  </label>
                  @if (action.type === 'PIHOLE_BLOCKING' && action.command === 'disable') {
                    <label class="flex flex-col gap-1 text-sm">
                      {{ 'APP.AUTOMATIONS.MINUTES' | translate }}
                      <input type="number" [name]="'minutes' + i" [(ngModel)]="action.minutes" min="1" max="1440" class="w-24 rounded border border-gray-300 px-2 py-1.5"/>
                    </label>
                  }
                }
                <p-button icon="pi pi-trash" severity="secondary" [text]="true" [ariaLabel]="'APP.AUTOMATIONS.REMOVE_ACTION' | translate"
                          [disabled]="actions().length === 1" (onClick)="removeAction(i)"/>
              </div>
              @if (action.type === 'NOTIFY') {
                <label class="flex flex-col gap-1 text-sm">
                  {{ 'APP.AUTOMATIONS.MESSAGE' | translate }}
                  <textarea [name]="'message' + i" [(ngModel)]="action.message" rows="2" maxlength="1000"
                            class="rounded border border-gray-300 px-2 py-1.5 font-normal"></textarea>
                  <span class="text-xs text-color-secondary">{{ 'APP.AUTOMATIONS.MESSAGE_HINT' | translate }}</span>
                </label>
              }
              @if (action.targetError) {
                <small class="text-red-600" role="alert">{{ action.targetError }}</small>
              }
            </div>
          }
          @if (actions().length < 10) {
            <p-button [label]="'APP.AUTOMATIONS.ADD_ACTION' | translate" icon="pi pi-plus" severity="secondary" [text]="true" (onClick)="addAction()"/>
          }
        </fieldset>

        <label class="flex items-center gap-2 text-sm">
          <input type="checkbox" name="enabled" [(ngModel)]="enabled"/>
          {{ 'APP.AUTOMATIONS.ENABLED' | translate }}
        </label>

        @if (error()) {
          <div class="rounded border border-red-200 bg-red-50 p-2 text-sm text-red-700" role="alert">{{ error() }}</div>
        }
        <div class="flex justify-end gap-2">
          <p-button [label]="'APP.COMMON.CANCEL' | translate" severity="secondary" [text]="true" (onClick)="visible.set(false)"/>
          <p-button type="submit" [label]="'APP.COMMON.SAVE' | translate" [loading]="saving()"/>
        </div>
      </form>
    </p-dialog>
  `,
})
export class AutomationEditorComponent implements OnInit {
  private service = inject(AutomationsService);
  private integrationService = inject(IntegrationService);

  visible = model(false);
  /** The automation to change, or null for a new one. */
  existing = input<Automation | null>(null);
  saved = output<Automation>();

  readonly kinds = ACTION_KINDS;
  readonly actionTypes = Object.keys(ACTION_KINDS) as AutomationActionType[];
  readonly triggers: AutomationTrigger[] = ['PROBLEM_OPENED', 'PROBLEM_RESOLVED', 'SCHEDULE'];
  readonly days = DAYS;

  integrations = signal<IntegrationResponse[]>([]);
  trigger = signal<AutomationTrigger>('PROBLEM_OPENED');
  chosenDays = signal<number[]>([1, 2, 3, 4, 5]);
  actions = signal<EditedAction[]>([]);
  saving = signal(false);
  error = signal<string | null>(null);
  name = '';
  enabled = true;
  time = '07:30';
  problemIntegration: string | null = null;
  minSeverity = 'warning';
  text = '';
  cooldown = 10;

  private readonly integrationsByType = computed(() => {
    const byType = new Map<string, IntegrationResponse[]>();
    for (const integration of this.integrations()) {
      byType.set(integration.type, [...(byType.get(integration.type) ?? []), integration]);
    }
    return byType;
  });

  ngOnInit() {
    this.integrationService.getAllowedIntegrations().subscribe(list => this.integrations.set(list));
    const automation = this.existing();
    if (!automation) {
      this.actions.set([this.blankAction('NOTIFY')]);
      return;
    }
    this.name = automation.name;
    this.enabled = automation.enabled;
    this.trigger.set(automation.triggerType);
    this.cooldown = automation.cooldownMinutes;
    const config = automation.triggerConfig ?? {};
    if (automation.triggerType === 'SCHEDULE') {
      this.time = config['time'] ?? '07:30';
      this.chosenDays.set(config['days'] ?? []);
    } else {
      this.problemIntegration = config['integrationId'] ?? null;
      this.minSeverity = config['minSeverity'] ?? 'warning';
      this.text = config['text'] ?? '';
    }
    this.actions.set(automation.actions.map(action => ({...action, targets: [], loadingTargets: false, targetError: null})));
    this.actions().forEach(action => this.loadTargets(action));
  }

  private blankAction(type: AutomationActionType): EditedAction {
    const kind = ACTION_KINDS[type];
    return {type, command: kind.commands[0], message: type === 'NOTIFY' ? '{integration}: {problem}' : undefined,
      minutes: type === 'PIHOLE_BLOCKING' ? 30 : undefined, targets: [], loadingTargets: false, targetError: null};
  }

  integrationsOf(type: AutomationActionType): IntegrationResponse[] {
    const integration = ACTION_KINDS[type].integration;
    return integration ? this.integrationsByType().get(integration) ?? [] : [];
  }

  hasTarget(action: EditedAction): boolean {
    return action.targets.some(target => target.value === action.target);
  }

  toggleDay(day: number) {
    this.chosenDays.update(days => days.includes(day) ? days.filter(d => d !== day) : [...days, day].sort());
  }

  setType(action: EditedAction, type: AutomationActionType) {
    Object.assign(action, this.blankAction(type), {integrationId: undefined, target: undefined, targetLabel: undefined});
    const candidates = this.integrationsOf(type);
    if (candidates.length === 1) this.setIntegration(action, candidates[0].id);
    this.actions.update(list => [...list]);
  }

  setIntegration(action: EditedAction, integrationId: string) {
    action.integrationId = integrationId;
    action.target = undefined;
    action.targetLabel = undefined;
    this.loadTargets(action);
  }

  setTarget(action: EditedAction, value: string) {
    action.target = value;
    action.targetLabel = action.targets.find(target => target.value === value)?.label;
  }

  private loadTargets(action: EditedAction) {
    if (!ACTION_KINDS[action.type].target || !action.integrationId) return;
    action.loadingTargets = true;
    action.targetError = null;
    this.service.targets(action.type, action.integrationId).subscribe({
      next: targets => {
        action.targets = targets;
        action.loadingTargets = false;
        this.actions.update(list => [...list]);
      },
      error: response => {
        action.loadingTargets = false;
        action.targetError = response?.error?.message ?? null;
        this.actions.update(list => [...list]);
      },
    });
  }

  addAction() {
    this.actions.update(list => [...list, this.blankAction('NOTIFY')]);
  }

  removeAction(index: number) {
    this.actions.update(list => list.filter((_, i) => i !== index));
  }

  save() {
    this.error.set(null);
    const trigger = this.trigger();
    const request: AutomationRequest = {
      name: this.name.trim(),
      enabled: this.enabled,
      triggerType: trigger,
      triggerConfig: trigger === 'SCHEDULE'
        ? {time: this.time, days: this.chosenDays()}
        : {integrationId: this.problemIntegration, minSeverity: this.minSeverity, text: this.text.trim() || null},
      actions: this.actions().map(({targets, loadingTargets, targetError, ...action}) => action),
      cooldownMinutes: Number(this.cooldown) || 0,
    };
    this.saving.set(true);
    const existing = this.existing();
    (existing ? this.service.update(existing.id, request) : this.service.create(request)).subscribe({
      next: automation => {
        this.saving.set(false);
        this.saved.emit(automation);
        this.visible.set(false);
      },
      error: response => {
        this.saving.set(false);
        const fields = response?.error?.validationErrors;
        this.error.set(fields ? Object.values(fields).join(' ') : response?.error?.message ?? 'Error');
      },
    });
  }
}
