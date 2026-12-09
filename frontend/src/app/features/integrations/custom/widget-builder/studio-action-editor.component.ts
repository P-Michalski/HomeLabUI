import {ChangeDetectionStrategy, Component, computed, inject, input, output} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {TranslatePipe, TranslateService} from '@ngx-translate/core';
import {SelectModule} from 'primeng/select';
import {InputTextModule} from 'primeng/inputtext';
import {CheckboxModule} from 'primeng/checkbox';
import {ButtonModule} from 'primeng/button';
import {TooltipModule} from 'primeng/tooltip';
import {
  ActionMethod,
  ConditionOperator,
  CustomElementConfig,
  ItemAction,
  StatusTone
} from '../../../../core/models/integrations/custom-widget.model';
import {DataField} from '../../../../core/models/integrations/custom-widget-data';
import {PathPickerComponent} from './path-picker.component';
import {JsonFieldComponent} from './json-field.component';
import {ACTION_TYPES, CONTROL_TYPES, newId} from './studio-helpers';

export const ACTION_METHODS: ActionMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
const ROW_ICONS = ['play', 'stop', 'refresh', 'power-off', 'trash', 'pencil', 'download', 'upload', 'check', 'times', 'bolt', 'external-link', 'cog', 'heart', 'moon', 'sun'];

/**
 * Widget Studio: what an element does when used (buttons, toggles, controls) and the buttons on every row of a list or
 * table. Changes are made in place on the element, then `changed` tells the studio; `test` asks it to send the request
 * for real, with the sample data (and the first row, for a row button).
 */
@Component({
  selector: 'app-studio-action-editor',
  standalone: true,
  imports: [FormsModule, TranslatePipe, SelectModule, InputTextModule, CheckboxModule, ButtonModule, TooltipModule, PathPickerComponent, JsonFieldComponent],
  changeDetection: ChangeDetectionStrategy.Default,
  template: `
    @let el = element();
    @if (hasOwnAction()) {
      <div class="studio-box flex flex-col gap-2.5" data-testid="action-editor">
        <div class="flex items-center gap-1.5 text-xs font-bold text-color"><i class="pi pi-bolt text-primary"></i>{{ 'APP.STUDIO.ACTION' | translate }}</div>
        <div class="grid grid-cols-[5.4rem_1fr] gap-2">
          <select class="studio-native-select studio-method-select" [attr.data-method]="el.props.actionMethod || 'POST'" [ngModel]="el.props.actionMethod || 'POST'"
                  (ngModelChange)="el.props.actionMethod = $event; changed.emit()" [attr.aria-label]="'APP.STUDIO.METHOD' | translate" data-testid="action-method">
            @for (m of methods; track m) {
              <option [ngValue]="m">{{ m }}</option>
            }
          </select>
          <input pInputText [(ngModel)]="el.props.actionEndpoint" (ngModelChange)="changed.emit()" [placeholder]="endpointExample()"
                 class="min-w-0 font-mono text-xs" [attr.aria-label]="'APP.STUDIO.TARGET' | translate" data-testid="action-endpoint"/>
        </div>
        @if ((el.props.actionMethod || 'POST') !== 'GET') {
          <div class="studio-field-group">
            <label class="studio-label">{{ 'APP.STUDIO.BODY' | translate }}</label>
            <app-json-field [value]="el.props.payload" (valueChange)="el.props.payload = $any($event); changed.emit()" [ariaLabel]="'APP.STUDIO.BODY' | translate"/>
          </div>
        }
        <span class="studio-help">{{ (isControl() ? 'APP.STUDIO.ACTION_VALUE_HINT' : 'APP.STUDIO.ACTION_HINT') | translate }}
          <code class="font-mono">{{ isControl() ? valueExample : fieldExample }}</code></span>
        @if (el.type === 'TOGGLE') {
          <span class="studio-help">{{ 'APP.STUDIO.TOGGLE_HINT' | translate }}</span>
        }
        <input pInputText [(ngModel)]="el.props.successText" (ngModelChange)="changed.emit()" class="w-full text-xs"
               [placeholder]="'APP.STUDIO.SUCCESS_TEXT' | translate" [attr.aria-label]="'APP.STUDIO.SUCCESS_TEXT' | translate"/>
        <label class="flex items-center gap-2 text-xs"><p-checkbox [binary]="true" [(ngModel)]="el.props.confirm" (ngModelChange)="changed.emit()"/>{{ 'APP.STUDIO.CONFIRM_ACTION' | translate }}</label>
        <label class="flex items-center gap-2 text-xs"><p-checkbox [binary]="true" [ngModel]="el.props.refreshAfter !== false"
               (ngModelChange)="el.props.refreshAfter = $event; changed.emit()"/>{{ 'APP.STUDIO.REFRESH_AFTER' | translate }}</label>
        <p-button size="small" severity="secondary" [outlined]="true" icon="pi pi-send" [label]="'APP.STUDIO.TEST_ACTION' | translate"
                  [disabled]="!el.props.actionEndpoint || !canTest()" [pTooltip]="canTest() ? ('APP.STUDIO.TEST_ACTION_HINT' | translate) : ('APP.STUDIO.SELECT_INTEGRATION_FIRST' | translate)"
                  (onClick)="test.emit({})" data-testid="test-action"/>
      </div>
    }

    @if (hasRows()) {
      <div class="flex flex-col gap-2" data-testid="row-actions">
        <span class="flex items-center gap-1.5 text-xs font-bold text-color"><i class="pi pi-bolt text-primary"></i>{{ 'APP.STUDIO.ROW_ACTIONS' | translate }}</span>
        <p class="m-0 text-[11px] leading-snug text-color-secondary">{{ 'APP.STUDIO.ROW_ACTIONS_HINT' | translate }} <code class="font-mono">{{ rowExample }}</code></p>
        @for (act of el.props.itemActions ?? []; track act.id; let first = $first; let last = $last) {
          <div class="studio-item" data-testid="row-action">
            <div class="flex items-center gap-1">
              <select class="studio-native-select !flex-none w-[4.2rem]" [(ngModel)]="act.icon" (ngModelChange)="changed.emit()" [attr.aria-label]="'APP.STUDIO.ICON' | translate">
                @for (icon of rowIcons; track icon) {
                  <option [ngValue]="'pi pi-' + icon">{{ icon }}</option>
                }
              </select>
              <i [class]="(act.icon || 'pi pi-play') + ' text-xs text-primary'"></i>
              <input pInputText [(ngModel)]="act.label" (ngModelChange)="changed.emit()" class="min-w-0 flex-1 text-xs"
                     [placeholder]="'APP.STUDIO.LABEL' | translate" [attr.aria-label]="'APP.STUDIO.LABEL' | translate"/>
              <button type="button" class="studio-mini-btn" (click)="move(act, -1)" [disabled]="first"><i class="pi pi-arrow-up"></i></button>
              <button type="button" class="studio-mini-btn" (click)="move(act, 1)" [disabled]="last"><i class="pi pi-arrow-down"></i></button>
              <button type="button" class="studio-mini-btn text-red-600" (click)="remove(act)" [attr.aria-label]="'APP.COMMON.DELETE' | translate"><i class="pi pi-trash"></i></button>
            </div>
            <div class="grid grid-cols-[5.4rem_1fr] gap-1.5">
              <select class="studio-native-select studio-method-select" [attr.data-method]="act.method" [(ngModel)]="act.method" (ngModelChange)="changed.emit()"
                      [attr.aria-label]="'APP.STUDIO.METHOD' | translate">
                @for (m of methods; track m) {
                  <option [ngValue]="m">{{ m }}</option>
                }
              </select>
              <input pInputText [(ngModel)]="act.endpoint" (ngModelChange)="changed.emit()" class="min-w-0 font-mono text-xs" [placeholder]="rowEndpointExample"
                     [attr.aria-label]="'APP.STUDIO.TARGET' | translate"/>
            </div>
            @if (act.method !== 'GET') {
              <app-json-field [value]="act.payload" (valueChange)="act.payload = $any($event); changed.emit()" [rows]="3" [ariaLabel]="'APP.STUDIO.BODY' | translate"/>
            }
            <div class="grid grid-cols-2 gap-1.5">
              <p-select [options]="toneOptions()" optionLabel="label" optionValue="value" [(ngModel)]="act.tone" (ngModelChange)="changed.emit()"
                        appendTo="body" size="small" [ariaLabel]="'APP.STUDIO.TONE_LABEL' | translate"/>
              <label class="flex items-center gap-1.5 text-xs"><p-checkbox [binary]="true" [(ngModel)]="act.confirm" (ngModelChange)="changed.emit()"/>{{ 'APP.STUDIO.CONFIRM_SHORT' | translate }}</label>
            </div>
            <span class="studio-sublabel">{{ 'APP.STUDIO.SHOW_WHEN' | translate }}</span>
            <app-path-picker [value]="act.when?.path" (valueChange)="ensureWhen(act).path = $event; changed.emit()" [fields]="itemFields()" placeholder="state" [indent]="false"/>
            <div class="grid grid-cols-2 gap-1">
              <p-select [options]="operatorOptions()" optionLabel="label" optionValue="value" [ngModel]="act.when?.op" [showClear]="true"
                        (ngModelChange)="ensureWhen(act).op = $event; changed.emit()" appendTo="body" size="small" [placeholder]="'APP.STUDIO.ALWAYS' | translate"/>
              <input pInputText [ngModel]="act.when?.value" (ngModelChange)="ensureWhen(act).value = $event; changed.emit()" class="min-w-0 text-xs"
                     placeholder="running" [disabled]="!needsValue(act.when?.op)"/>
            </div>
            <p-button size="small" severity="secondary" [text]="true" icon="pi pi-send" [label]="'APP.STUDIO.TEST_ON_FIRST_ROW' | translate"
                      [disabled]="!act.endpoint || !canTest()" (onClick)="test.emit({itemAction: act})"/>
          </div>
        }
        <p-button size="small" severity="secondary" [outlined]="true" icon="pi pi-plus" [label]="'APP.STUDIO.ADD_ROW_ACTION' | translate"
                  (onClick)="add()" data-testid="add-row-action"/>
      </div>
    }
  `
})
export class StudioActionEditorComponent {
  element = input.required<CustomElementConfig>();
  itemFields = input<DataField[]>([]);
  /** Whether requests can be sent (an integration is chosen). */
  canTest = input(false);
  changed = output<void>();
  test = output<{itemAction?: ItemAction}>();

  readonly methods = ACTION_METHODS;
  readonly rowIcons = ROW_ICONS;
  /** Shown literally; translations cannot hold double braces. */
  readonly valueExample = '{"level": "{{value}}"}';
  readonly fieldExample = '/hosts/{{hostname}}/restart';
  readonly rowExample = '/vms/{{id}}/start';
  readonly rowEndpointExample = '/items/{{id}}/start';

  private readonly i18n = inject(TranslateService);

  readonly hasOwnAction = computed(() => ACTION_TYPES.includes(this.element().type));
  readonly isControl = computed(() => CONTROL_TYPES.includes(this.element().type));
  readonly hasRows = computed(() => this.element().type === 'LIST' || this.element().type === 'TABLE');
  readonly endpointExample = computed(() => (this.isControl() ? '/settings/{{value}}' : '/control/restart'));

  readonly toneOptions = computed(() => (['info', 'ok', 'warn', 'bad'] as StatusTone[])
    .map(value => ({value, label: this.i18n.instant(`APP.STUDIO.TONE.${value}`)})));
  readonly operatorOptions = computed(() => (['eq', 'neq', 'in', 'gt', 'lt', 'contains', 'empty', 'not_empty', 'truthy', 'falsy'] as ConditionOperator[])
    .map(value => ({value, label: this.i18n.instant(`APP.STUDIO.OP.${value}`)})));

  needsValue(op: ConditionOperator | undefined): boolean {
    return !!op && !['empty', 'not_empty', 'truthy', 'falsy'].includes(op);
  }

  ensureWhen(action: ItemAction) {
    if (!action.when) action.when = {op: undefined as unknown as ConditionOperator, path: '', value: ''};
    return action.when;
  }

  add() {
    const el = this.element();
    el.props.itemActions = [...(el.props.itemActions ?? []), {
      id: newId('a'),
      label: this.i18n.instant('APP.STUDIO.ROW_ACTION_N', {n: (el.props.itemActions?.length ?? 0) + 1}),
      icon: 'pi pi-play',
      endpoint: '',
      method: 'POST',
      tone: 'info'
    }];
    this.changed.emit();
  }

  remove(action: ItemAction) {
    const el = this.element();
    el.props.itemActions = (el.props.itemActions ?? []).filter(a => a !== action);
    this.changed.emit();
  }

  move(action: ItemAction, step: number) {
    const el = this.element();
    const list = (el.props.itemActions ?? []).slice();
    const index = list.indexOf(action);
    const target = index + step;
    if (index < 0 || target < 0 || target >= list.length) return;
    list.splice(index, 1);
    list.splice(target, 0, action);
    el.props.itemActions = list;
    this.changed.emit();
  }
}
