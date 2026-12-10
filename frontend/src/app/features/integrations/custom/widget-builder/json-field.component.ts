import {ChangeDetectionStrategy, Component, input, linkedSignal, output, signal} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {TextareaModule} from 'primeng/textarea';
import {TranslatePipe} from '@ngx-translate/core';

/**
 * A JSON value edited as text: the value changes only when the text is valid JSON, and the text the user types is
 * kept as typed (not reformatted under the cursor) until the value is changed from outside.
 */
@Component({
  selector: 'app-json-field',
  standalone: true,
  imports: [FormsModule, TextareaModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <textarea pTextarea class="studio-code" [rows]="rows()" [ngModel]="text()" (ngModelChange)="edit($event)" spellcheck="false"
              [attr.aria-label]="ariaLabel()" [placeholder]="placeholder()" [attr.data-testid]="testId()"></textarea>
    @if (error()) {
      <span class="text-[11px] text-red-600">{{ 'APP.STUDIO.JSON_INVALID' | translate }}</span>
    }
  `,
  host: {class: 'flex flex-col gap-1'}
})
export class JsonFieldComponent {
  value = input<unknown>(undefined);
  rows = input(4);
  ariaLabel = input('');
  placeholder = input('{}');
  testId = input<string | null>(null);
  valueChange = output<unknown>();

  private lastSent = '';
  readonly text = linkedSignal<unknown, string>({
    source: this.value,
    computation: (value, previous) => {
      const json = value === undefined || value === null ? '' : JSON.stringify(value);
      // The value we just sent comes back: keep the text as the user typed it.
      if (previous && json === this.lastSent) return previous.value;
      return value === undefined || value === null ? '' : JSON.stringify(value, null, 2);
    }
  });
  readonly error = signal(false);

  edit(text: string) {
    this.text.set(text);
    if (!text.trim()) {
      this.error.set(false);
      this.lastSent = '';
      this.valueChange.emit(undefined);
      return;
    }
    try {
      const parsed = JSON.parse(text);
      this.error.set(false);
      this.lastSent = JSON.stringify(parsed);
      this.valueChange.emit(parsed);
    } catch {
      this.error.set(true);
    }
  }
}
