import {ChangeDetectionStrategy, Component, computed, input, model, signal, viewChild} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {TranslatePipe} from '@ngx-translate/core';
import {Popover, PopoverModule} from 'primeng/popover';
import {InputTextModule} from 'primeng/inputtext';
import {DataField} from '../../../../core/models/integrations/custom-widget-data';

/**
 * A path into the data, typed or picked from the fields of the sample answer. The list shows each field's type and a
 * sample of its value, so the user sees what the element will display before choosing.
 */
@Component({
  selector: 'app-path-picker',
  standalone: true,
  imports: [FormsModule, TranslatePipe, PopoverModule, InputTextModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex items-stretch gap-1">
      <input pInputText class="min-w-0 flex-1 font-mono text-xs" [ngModel]="value()" (ngModelChange)="value.set($event)"
             [placeholder]="placeholder()" [attr.aria-label]="ariaLabel() || placeholder()" (focus)="query.set('')"/>
      <button type="button" class="path-button" (click)="open($event)" [disabled]="!fields().length"
              [title]="'APP.STUDIO.PICK_FIELD' | translate" [attr.aria-label]="'APP.STUDIO.PICK_FIELD' | translate"
              data-testid="path-picker-open">
        <i class="pi pi-list"></i>
      </button>
    </div>
    <p-popover #pop appendTo="body" styleClass="path-pop">
      <div class="flex w-80 max-w-[90vw] flex-col gap-2">
        <input pInputText class="w-full text-xs" [ngModel]="query()" (ngModelChange)="query.set($event)"
               [placeholder]="'APP.STUDIO.SEARCH_FIELDS' | translate"/>
        <ul class="m-0 max-h-72 list-none overflow-y-auto p-0" role="listbox">
          @for (field of filtered(); track field.path) {
            <li>
              <button type="button" class="path-option" role="option" [attr.aria-selected]="field.path === value()"
                      [class.path-option--on]="field.path === value()" (click)="choose(field, pop)">
                <span class="path-kind" [attr.data-kind]="field.kind">{{ kindLabel(field.kind) }}</span>
                <span class="min-w-0 flex-1 truncate font-mono" [style.padding-left.px]="indent() ? field.depth * 6 : 0">{{ field.path || '$' }}</span>
                <span class="max-w-[7rem] truncate text-[10px] opacity-60">{{ field.preview }}</span>
              </button>
            </li>
          } @empty {
            <li class="p-2 text-center text-xs opacity-60">{{ 'APP.STUDIO.NO_FIELDS' | translate }}</li>
          }
        </ul>
      </div>
    </p-popover>`,
  styles: `
    :host { display: block; }
    .path-button {
      display: inline-flex; width: 2rem; flex: 0 0 auto; align-items: center; justify-content: center;
      border: 1px solid var(--p-inputtext-border-color, rgb(var(--hl-gray-300))); border-radius: var(--p-inputtext-border-radius, 6px);
      background: var(--p-content-background); color: var(--p-text-muted-color); cursor: pointer;
    }
    .path-button:hover:not(:disabled) { color: var(--p-primary-color); border-color: var(--p-primary-color); }
    .path-button:disabled { opacity: .45; cursor: default; }
    .path-option {
      display: flex; width: 100%; align-items: center; gap: .4rem; padding: .3rem .4rem; border: 0; border-radius: 6px;
      background: transparent; color: var(--p-text-color); font-size: 12px; text-align: left; cursor: pointer;
    }
    .path-option:hover, .path-option--on { background: rgb(var(--hl-gray-100)); }
    .path-option--on { color: var(--p-primary-color); }
    .path-kind {
      flex: 0 0 auto; min-width: 1.6rem; padding: 0 .25rem; border-radius: 4px; font-size: 9px; font-weight: 800; text-align: center;
      background: rgb(var(--hl-gray-200)); color: rgb(var(--hl-gray-700));
    }
    .path-kind[data-kind='number'] { background: rgb(var(--hl-blue-100)); color: rgb(var(--hl-blue-700)); }
    .path-kind[data-kind='string'] { background: rgb(var(--hl-emerald-100)); color: rgb(var(--hl-emerald-700)); }
    .path-kind[data-kind='boolean'] { background: rgb(var(--hl-amber-100)); color: rgb(var(--hl-amber-700)); }
    .path-kind[data-kind='array'] { background: rgb(var(--hl-violet-100)); color: rgb(var(--hl-violet-700)); }
  `
})
export class PathPickerComponent {
  value = model<string | undefined>('');
  fields = input<DataField[]>([]);
  placeholder = input('data.value');
  ariaLabel = input('');
  /** Only some kinds, e.g. arrays for a list's source. */
  kinds = input<string[] | null>(null);
  indent = input(true);

  readonly query = signal('');
  private pop = viewChild<Popover>('pop');

  readonly filtered = computed(() => {
    const words = this.query().toLowerCase().split(/\s+/).filter(Boolean);
    const kinds = this.kinds();
    return this.fields().filter(f => (!kinds || kinds.includes(f.kind)) &&
      words.every(w => f.path.toLowerCase().includes(w) || f.preview.toLowerCase().includes(w)));
  });

  kindLabel(kind: string): string {
    return {string: 'abc', number: '123', boolean: 'y/n', array: '[ ]', object: '{ }', null: '∅'}[kind] ?? kind;
  }

  open(event: Event) {
    this.query.set('');
    this.pop()?.toggle(event);
  }

  choose(field: DataField, pop: Popover) {
    this.value.set(field.path);
    pop.hide();
  }
}
