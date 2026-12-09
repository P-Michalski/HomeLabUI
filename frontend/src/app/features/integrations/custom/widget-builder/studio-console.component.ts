import {ChangeDetectionStrategy, Component, input, output, signal} from '@angular/core';
import {DatePipe} from '@angular/common';
import {TranslatePipe} from '@ngx-translate/core';
import {TooltipModule} from 'primeng/tooltip';

/** One request the studio sent: a data source or an action, and what came back. */
export interface StudioLogEntry {
  id: number;
  at: number;
  kind: 'source' | 'action';
  /** The source's or element's name. */
  name: string;
  method: string;
  endpoint: string;
  ok: boolean;
  status: number;
  durationMs: number;
  error: string | null;
  /** The body sent, and the start of the answer, for the details. */
  sent?: unknown;
  answer?: string;
}

/**
 * Widget Studio's test log: every request of the test mode with its status, time and error, newest first; a row opens
 * to show what was sent and what came back.
 */
@Component({
  selector: 'app-studio-console',
  standalone: true,
  imports: [DatePipe, TranslatePipe, TooltipModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex items-center gap-2 border-b border-[rgb(var(--hl-gray-200))] px-3 py-1.5">
      <i class="pi pi-list text-xs text-primary"></i>
      <span class="text-xs font-bold text-color">{{ 'APP.STUDIO.TEST_LOG' | translate }}</span>
      <span class="studio-tag">{{ entries().length }}</span>
      <span class="flex-1"></span>
      <button type="button" class="studio-mini-btn" (click)="clear.emit()" [disabled]="!entries().length"
              [attr.aria-label]="'APP.STUDIO.CLEAR_LOG' | translate" [pTooltip]="'APP.STUDIO.CLEAR_LOG' | translate"><i class="pi pi-eraser"></i></button>
      <button type="button" class="studio-mini-btn" (click)="close.emit()" [attr.aria-label]="'APP.STUDIO.CLOSE_LOG' | translate"><i class="pi pi-times"></i></button>
    </div>
    <ul class="studio-log max-h-48 overflow-y-auto" data-testid="test-log" aria-live="polite">
      @for (entry of entries(); track entry.id) {
        <li>
          <button type="button" class="studio-log__row w-full text-left" [attr.data-ok]="entry.ok" (click)="toggle(entry.id)"
                  [attr.aria-expanded]="open() === entry.id">
            <span class="studio-status" [attr.data-ok]="entry.ok">{{ entry.status || '—' }}</span>
            <span class="studio-method" [attr.data-method]="entry.method">{{ entry.method }}</span>
            <span class="truncate" [title]="entry.endpoint"><span class="text-color-secondary">{{ entry.name }} ·</span> {{ entry.endpoint }}</span>
            <span class="text-color-secondary">{{ entry.durationMs }} ms</span>
            <span class="text-color-secondary">{{ entry.at | date: 'HH:mm:ss' }}</span>
          </button>
          @if (!entry.ok && entry.error) {
            <div class="px-3 pb-1 text-[11px] text-red-600 dark:text-red-400">{{ entry.error }}</div>
          }
          @if (open() === entry.id) {
            <div class="flex flex-col gap-1 px-3 pb-2">
              @if (entry.sent !== undefined && entry.sent !== null) {
                <span class="studio-sublabel">{{ 'APP.STUDIO.SENT' | translate }}</span>
                <pre class="studio-result">{{ json(entry.sent) }}</pre>
              }
              <span class="studio-sublabel">{{ 'APP.STUDIO.ANSWER' | translate }}</span>
              <pre class="studio-result">{{ entry.answer || '—' }}</pre>
            </div>
          }
        </li>
      } @empty {
        <li class="p-3 text-center text-xs text-color-secondary">{{ 'APP.STUDIO.TEST_LOG_EMPTY' | translate }}</li>
      }
    </ul>
  `,
  host: {class: 'block'}
})
export class StudioConsoleComponent {
  entries = input<StudioLogEntry[]>([]);
  clear = output<void>();
  close = output<void>();
  readonly open = signal<number | null>(null);

  toggle(id: number) {
    this.open.update(current => (current === id ? null : id));
  }

  json(value: unknown): string {
    return JSON.stringify(value, null, 2);
  }
}
