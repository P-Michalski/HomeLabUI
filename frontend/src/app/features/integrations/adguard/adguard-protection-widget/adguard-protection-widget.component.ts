import {Component, input, signal} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {ButtonModule} from 'primeng/button';
import {InputNumberModule} from 'primeng/inputnumber';
import {SelectModule} from 'primeng/select';
import {AdguardStatusWidgetBase} from '../adguard-status-widget.base';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

import {WidgetErrorComponent} from '../../shared/widget-error/widget-error.component';

import {WidgetTextPipe} from '../../../../shared/pipes/widget-text.pipe';

@Component({
  selector: 'app-adguard-protection-widget',
  standalone: true,
  imports: [WidgetTextPipe, WidgetErrorComponent, FormsModule, ButtonModule, InputNumberModule, SelectModule],
  templateUrl: './adguard-protection-widget.component.html',
  styleUrl: './adguard-protection-widget.component.scss',
  host: {class: 'block h-full'},
})
export class AdguardProtectionWidgetComponent extends AdguardStatusWidgetBase {
  /** Whether the user may run actions on the widget's integration. */
  canExecute = input(false);

  readonly actionButton = 'rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-sm font-semibold '
    + 'cursor-pointer hover:border-gray-400 disabled:cursor-not-allowed disabled:opacity-50';

  readonly presets = [
    {label: '5 min', durationMs: 5 * MINUTE_MS},
    {label: '30 min', durationMs: 30 * MINUTE_MS},
    {label: '1 h', durationMs: HOUR_MS},
    {label: '24 h', durationMs: 24 * HOUR_MS},
  ];
  readonly units = [
    {label: 'min', value: MINUTE_MS},
    {label: 'h', value: HOUR_MS},
  ];

  customValue = signal<number | null>(15);
  customUnitMs = signal(MINUTE_MS);
  isSubmitting = signal(false);
  actionFailed = signal(false);

  disableFor(durationMs: number) {
    this.setProtection(false, durationMs);
  }

  disableForCustomTime() {
    const value = this.customValue();
    if (value && value > 0) {
      this.setProtection(false, value * this.customUnitMs());
    }
  }

  disableUntilTurnedOn() {
    this.setProtection(false, 0);
  }

  enable() {
    this.setProtection(true, 0);
  }

  private setProtection(enable: boolean, durationMs: number) {
    this.isSubmitting.set(true);
    this.actionFailed.set(false);

    this.dataService.executeWidgetAction(this.widgetId(), 'TOGGLE_PROTECTION', {enable, durationMs}).subscribe({
      next: () => this.isSubmitting.set(false),
      error: () => {
        this.isSubmitting.set(false);
        this.actionFailed.set(true);
      },
    });
  }
}
