import {ChangeDetectionStrategy, Component, computed, inject, input, output} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {TranslatePipe, TranslateService} from '@ngx-translate/core';
import {SelectModule} from 'primeng/select';
import {InputTextModule} from 'primeng/inputtext';
import {InputNumberModule} from 'primeng/inputnumber';
import {ButtonModule} from 'primeng/button';
import {TooltipModule} from 'primeng/tooltip';
import {
  ConditionOperator,
  DataMethod,
  DataStep,
  DataStepKind,
  WidgetDataSource
} from '../../../../core/models/integrations/custom-widget.model';
import {DataField, listFields, listItemFields, previewValue} from '../../../../core/models/integrations/custom-widget-data';
import {applyDataSteps, MAX_SOURCES} from '../../../../core/models/integrations/custom-widget-sources';
import {EXPRESSION_FUNCTIONS, expressionError} from '../../../../core/models/integrations/custom-widget-expr';
import {CustomRequestResult} from '../../../../core/services/integrations/widget-data.service';
import {PathPickerComponent} from './path-picker.component';
import {JsonFieldComponent} from './json-field.component';
import {newId} from './studio-helpers';

/** Where a source's sample came from, and the last test of its request. */
export interface SourceStatus {
  kind: 'demo' | 'live' | 'manual';
  loading: boolean;
  result?: CustomRequestResult;
}

export const STEP_KINDS: DataStepKind[] = ['pick', 'filter', 'sort', 'limit', 'compute', 'entries', 'group', 'flatten'];

/**
 * Widget Studio's data sources: every request the widget reads (GET, or POST with a body), each with its operations
 * on the answer, a test that sends it for real and shows the status, the time and the error, and a preview of what
 * the elements will get. Sources are changed in place; `changed` tells the studio.
 */
@Component({
  selector: 'app-studio-sources',
  standalone: true,
  imports: [FormsModule, TranslatePipe, SelectModule, InputTextModule, InputNumberModule, ButtonModule, TooltipModule, PathPickerComponent, JsonFieldComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-col gap-2" data-testid="sources">
      @for (source of sources(); track source.id; let i = $index) {
        <div class="studio-item" [class.studio-item--on]="source.id === activeId()" (click)="activate.emit(source.id)" [attr.data-testid]="'source-' + i">
          <div class="flex items-center gap-1.5">
            <span class="studio-tag" [class.studio-tag--primary]="source.id === activeId()">{{ i === 0 ? ('APP.STUDIO.MAIN_SOURCE' | translate) : '#' + (i + 1) }}</span>
            <input pInputText [(ngModel)]="source.name" (ngModelChange)="changed.emit()" class="min-w-0 flex-1 text-xs font-semibold"
                   [placeholder]="'APP.STUDIO.SOURCE_NAME' | translate" [attr.aria-label]="'APP.STUDIO.SOURCE_NAME' | translate"/>
            @if (sources().length > 1) {
              <button type="button" class="studio-mini-btn text-red-600" (click)="$event.stopPropagation(); remove.emit(source.id)"
                      [attr.aria-label]="'APP.COMMON.DELETE' | translate" [pTooltip]="'APP.STUDIO.REMOVE_SOURCE' | translate"><i class="pi pi-trash"></i></button>
            }
          </div>
          <div class="grid grid-cols-[4.6rem_1fr] gap-1.5">
            <select class="studio-native-select studio-method-select" [attr.data-method]="source.method || 'GET'" [ngModel]="source.method || 'GET'"
                    (ngModelChange)="source.method = $event; changed.emit()" (click)="$event.stopPropagation()"
                    [attr.aria-label]="'APP.STUDIO.METHOD' | translate" [attr.data-testid]="'source-method-' + i">
              @for (m of methods; track m) {
                <option [ngValue]="m">{{ m }}</option>
              }
            </select>
            <input pInputText [(ngModel)]="source.endpoint" (ngModelChange)="changed.emit()" class="min-w-0 font-mono text-xs" placeholder="/api/status"
                   (keydown.enter)="test.emit(source.id)" [attr.aria-label]="'APP.STUDIO.ENDPOINT' | translate" [attr.data-testid]="'source-endpoint-' + i"/>
          </div>
          @if (source.method === 'POST') {
            <div class="studio-field-group">
              <label class="studio-sublabel">{{ 'APP.STUDIO.BODY' | translate }}</label>
              <app-json-field [value]="source.body" (valueChange)="source.body = $event; changed.emit()" [rows]="3" [ariaLabel]="'APP.STUDIO.BODY' | translate"/>
              <span class="studio-help">{{ 'APP.STUDIO.POST_SOURCE_HINT' | translate }}</span>
            </div>
          }

          <div class="flex flex-wrap items-center gap-1.5">
            <p-button size="small" icon="pi pi-play" [label]="'APP.STUDIO.TEST_SOURCE' | translate" [loading]="!!status()[source.id]?.loading"
                      [disabled]="!canTest()" (onClick)="test.emit(source.id)" [attr.data-testid]="'test-source-' + i"
                      [pTooltip]="canTest() ? null : ('APP.STUDIO.SELECT_INTEGRATION_FIRST' | translate)"/>
            @if (status()[source.id]; as st) {
              @if (st.result; as r) {
                <span class="studio-status" [attr.data-ok]="r.ok">{{ r.status || '—' }}</span>
                <span class="text-[11px] text-color-secondary">{{ r.durationMs }} ms</span>
              } @else {
                <span class="studio-source" [attr.data-source]="st.kind"><i class="pi" [class.pi-sparkles]="st.kind === 'demo'" [class.pi-pencil]="st.kind === 'manual'"
                      [class.pi-cloud-download]="st.kind === 'live'"></i>{{ ('APP.STUDIO.SOURCE_' + st.kind.toUpperCase()) | translate }}</span>
              }
            }
          </div>
          @if (status()[source.id]?.result; as r) {
            @if (!r.ok) {
              <div class="rounded-md bg-red-50 p-2 text-[11px] text-red-700 dark:bg-red-950/40 dark:text-red-300" role="alert" data-testid="source-error">
                <i class="pi pi-exclamation-circle mr-1"></i>{{ r.error }}
              </div>
              @if (r.data) {
                <pre class="studio-result">{{ preview(r.data) }}</pre>
              }
            }
          }

          <!-- Operations on the answer -->
          <details class="mt-0.5" [open]="!!source.steps?.length" (click)="$event.stopPropagation()">
            <summary class="cursor-pointer text-[11px] font-semibold text-color">
              {{ 'APP.STUDIO.STEPS' | translate }} ({{ source.steps?.length ?? 0 }})
            </summary>
            <p class="my-1 text-[11px] leading-snug text-color-secondary">{{ 'APP.STUDIO.STEPS_HINT' | translate }}</p>
            <div class="flex flex-col gap-1.5">
              @for (step of source.steps ?? []; track step.id; let s = $index; let first = $first; let last = $last) {
                <div class="studio-column" data-testid="data-step">
                  <div class="flex items-center gap-1">
                    <span class="studio-tag">{{ s + 1 }}</span>
                    <select class="studio-native-select !py-1 text-xs font-semibold" [(ngModel)]="step.kind" (ngModelChange)="changed.emit()"
                            [attr.aria-label]="'APP.STUDIO.STEP' | translate">
                      @for (opt of stepOptions(); track opt.value) {
                        <option [ngValue]="opt.value">{{ opt.label }}</option>
                      }
                    </select>
                    <button type="button" class="studio-mini-btn" (click)="moveStep(source, step, -1)" [disabled]="first"><i class="pi pi-arrow-up"></i></button>
                    <button type="button" class="studio-mini-btn" (click)="moveStep(source, step, 1)" [disabled]="last"><i class="pi pi-arrow-down"></i></button>
                    <button type="button" class="studio-mini-btn text-red-600" (click)="removeStep(source, step)" [attr.aria-label]="'APP.COMMON.DELETE' | translate"><i class="pi pi-trash"></i></button>
                  </div>
                  @switch (step.kind) {
                    @case ('pick') {
                      <app-path-picker [(value)]="step.path" (valueChange)="changed.emit()" [fields]="fieldsBefore(source, s)" placeholder="data.items"/>
                    }
                    @case ('filter') {
                      <app-path-picker [value]="step.condition?.path" (valueChange)="condition(step).path = $event; changed.emit()" [fields]="fieldsBefore(source, s)" placeholder="state" [indent]="false"/>
                      <div class="grid grid-cols-2 gap-1">
                        <p-select [options]="operatorOptions()" optionLabel="label" optionValue="value" [ngModel]="step.condition?.op"
                                  (ngModelChange)="condition(step).op = $event; changed.emit()" appendTo="body" size="small"/>
                        <input pInputText [ngModel]="step.condition?.value" (ngModelChange)="condition(step).value = $event; changed.emit()" class="min-w-0 text-xs"
                               placeholder="running" [disabled]="!needsValue(step.condition?.op)"/>
                      </div>
                    }
                    @case ('sort') {
                      <div class="grid grid-cols-[1fr_5.5rem] gap-1">
                        <app-path-picker [(value)]="step.path" (valueChange)="changed.emit()" [fields]="fieldsBefore(source, s)" placeholder="cpu" [indent]="false"/>
                        <p-select [options]="dirOptions()" optionLabel="label" optionValue="value" [ngModel]="step.dir ?? 'asc'" (ngModelChange)="step.dir = $event; changed.emit()"
                                  appendTo="body" size="small"/>
                      </div>
                    }
                    @case ('limit') {
                      <p-inputNumber [(ngModel)]="step.limit" (ngModelChange)="changed.emit()" [min]="1" [max]="1000" [showButtons]="true" size="small" [fluid]="true"/>
                    }
                    @case ('compute') {
                      <input pInputText [(ngModel)]="step.target" (ngModelChange)="changed.emit()" class="w-full font-mono text-xs"
                             [placeholder]="'APP.STUDIO.NEW_FIELD' | translate" [attr.aria-label]="'APP.STUDIO.NEW_FIELD' | translate"/>
                      <input pInputText [(ngModel)]="step.expression" (ngModelChange)="changed.emit()" class="w-full font-mono text-xs"
                             placeholder="round(used / total * 100, 1)" [attr.aria-label]="'APP.STUDIO.EXPRESSION' | translate" data-testid="step-expression"/>
                      @if (step.expression && exprError(source, s, step); as err) {
                        <span class="text-[11px] text-red-600">{{ err }}</span>
                      }
                      <span class="studio-help">{{ 'APP.STUDIO.EXPRESSION_HINT' | translate }} {{ functions }}</span>
                    }
                    @case ('group') {
                      <app-path-picker [(value)]="step.path" (valueChange)="changed.emit()" [fields]="fieldsBefore(source, s)" placeholder="node" [indent]="false"/>
                      <app-path-picker [(value)]="step.sumPath" (valueChange)="changed.emit()" [fields]="fieldsBefore(source, s)" [placeholder]="'APP.STUDIO.SUM_OF' | translate" [indent]="false"/>
                    }
                    @case ('flatten') {
                      <app-path-picker [(value)]="step.path" (valueChange)="changed.emit()" [fields]="fieldsBefore(source, s)" placeholder="disks" [indent]="false"/>
                    }
                  }
                  <span class="studio-help">{{ ('APP.STUDIO.STEP_HINT.' + step.kind) | translate }}</span>
                </div>
              }
              <p-button size="small" severity="secondary" [outlined]="true" icon="pi pi-plus" [label]="'APP.STUDIO.ADD_STEP' | translate"
                        (onClick)="addStep(source)" data-testid="add-step"/>
              @if (source.steps?.length) {
                <span class="studio-sublabel">{{ 'APP.STUDIO.RESULT' | translate }}</span>
                <pre class="studio-result" data-testid="steps-result">{{ preview(after(source)) }}</pre>
              }
            </div>
          </details>
        </div>
      }
      @if (sources().length < maxSources) {
        <p-button size="small" severity="secondary" [outlined]="true" icon="pi pi-plus" [label]="'APP.STUDIO.ADD_SOURCE' | translate"
                  (onClick)="add.emit()" data-testid="add-source"/>
      }
    </div>
  `
})
export class StudioSourcesComponent {
  sources = input.required<WidgetDataSource[]>();
  activeId = input.required<string>();
  /** The raw sample of every source (before its operations). */
  raw = input<Record<string, unknown>>({});
  status = input<Record<string, SourceStatus>>({});
  canTest = input(false);
  /** Bumped by the studio after a change in place, so this view draws again. */
  version = input(0);

  changed = output<void>();
  activate = output<string>();
  test = output<string>();
  add = output<void>();
  remove = output<string>();

  private readonly i18n = inject(TranslateService);
  readonly methods: DataMethod[] = ['GET', 'POST'];
  readonly maxSources = MAX_SOURCES;
  readonly functions = EXPRESSION_FUNCTIONS.join(', ');

  readonly stepOptions = computed(() => STEP_KINDS.map(value => ({value, label: this.i18n.instant(`APP.STUDIO.STEP_KIND.${value}`)})));
  readonly operatorOptions = computed(() => (['eq', 'neq', 'in', 'gt', 'gte', 'lt', 'lte', 'contains', 'not_contains', 'matches', 'empty', 'not_empty', 'truthy', 'falsy'] as ConditionOperator[])
    .map(value => ({value, label: this.i18n.instant(`APP.STUDIO.OP.${value}`)})));
  readonly dirOptions = computed(() => ['asc', 'desc'].map(value => ({value, label: this.i18n.instant(`APP.STUDIO.SORT_DIR.${value}`)})));

  /** The data a step works on: the answer after the steps before it. */
  private before(source: WidgetDataSource, index: number): unknown {
    return applyDataSteps(this.raw()[source.id], (source.steps ?? []).slice(0, index));
  }

  after(source: WidgetDataSource): unknown {
    return applyDataSteps(this.raw()[source.id], source.steps);
  }

  /** Fields to pick in a step: of a list's elements when the step works on a list, else of the whole data. */
  fieldsBefore(source: WidgetDataSource, index: number): DataField[] {
    const data = this.before(source, index);
    const step = source.steps?.[index];
    if (Array.isArray(data) && step?.kind !== 'pick') return listItemFields(data, '$');
    return listFields(data);
  }

  exprError(source: WidgetDataSource, index: number, step: DataStep): string | null {
    const data = this.before(source, index);
    const sample = Array.isArray(data) ? data[0] : data;
    const scope = sample && typeof sample === 'object' ? {root: this.raw()[source.id], item: sample, ...(sample as object)} : {root: data, value: sample};
    return expressionError(step.expression ?? '', scope);
  }

  preview(data: unknown): string {
    if (data === undefined) return '—';
    if (typeof data === 'string') return data.length > 1500 ? `${data.slice(0, 1500)}…` : data;
    const text = JSON.stringify(data, null, 2) ?? previewValue(data);
    return text.length > 1500 ? `${text.slice(0, 1500)}…` : text;
  }

  needsValue(op: ConditionOperator | undefined): boolean {
    return !!op && !['empty', 'not_empty', 'truthy', 'falsy'].includes(op);
  }

  condition(step: DataStep) {
    if (!step.condition) step.condition = {op: 'eq', path: '', value: ''};
    return step.condition;
  }

  addStep(source: WidgetDataSource) {
    const data = this.after(source);
    // A first step that fits: keep a list when the answer has one, else add a computed field.
    const kind: DataStepKind = Array.isArray(data) ? 'filter' : listFields(data).some(f => f.kind === 'array') ? 'pick' : 'compute';
    const firstList = kind === 'pick' ? listFields(data).find(f => f.kind === 'array')?.path : undefined;
    source.steps = [...(source.steps ?? []), {
      id: newId('st'), kind,
      ...(kind === 'filter' ? {condition: {op: 'eq', path: '', value: ''}} : {}),
      ...(firstList ? {path: firstList} : {})
    }];
    this.changed.emit();
  }

  removeStep(source: WidgetDataSource, step: DataStep) {
    source.steps = (source.steps ?? []).filter(s => s !== step);
    this.changed.emit();
  }

  moveStep(source: WidgetDataSource, step: DataStep, by: number) {
    const steps = (source.steps ?? []).slice();
    const index = steps.indexOf(step);
    const target = index + by;
    if (target < 0 || target >= steps.length) return;
    steps.splice(index, 1);
    steps.splice(target, 0, step);
    source.steps = steps;
    this.changed.emit();
  }
}
