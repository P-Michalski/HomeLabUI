import {Component, computed, effect, inject, input, model, output, signal} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {TranslatePipe, TranslateService} from '@ngx-translate/core';
import {ButtonModule} from 'primeng/button';
import {DialogModule} from 'primeng/dialog';
import {environment} from '../../../../environments/environment';
import {LanguageService} from '../../../core/services/language.service';
import {localeFor} from '../../../core/i18n/widget-text';

export interface BoardVersion {
  id: string;
  name: string;
  icon: string | null;
  /** EDIT: before a change; RESTORE: before going back to an older version. */
  reason: 'EDIT' | 'RESTORE';
  widgets: number;
  createdAt: string;
}

/** Earlier states of a dashboard, with a button to go back to one. */
@Component({
  selector: 'app-board-history-dialog',
  standalone: true,
  imports: [TranslatePipe, ButtonModule, DialogModule],
  template: `
    <p-dialog [visible]="visible()" (visibleChange)="visible.set($event)" [modal]="true" [style]="{width: '32rem'}"
              [header]="'APP.BOARD_HISTORY.TITLE' | translate">
      <p class="m-0 mb-3 text-sm text-color-secondary">{{ 'APP.BOARD_HISTORY.INTRO' | translate }}</p>
      <ul class="m-0 flex max-h-[60vh] list-none flex-col divide-y divide-gray-100 overflow-y-auto p-0" data-testid="board-versions">
        @for (version of versions(); track version.id) {
          <li class="flex items-center gap-3 py-2">
            <i class="pi text-gray-500" [class]="version.reason === 'RESTORE' ? 'pi-replay' : 'pi-history'" aria-hidden="true"></i>
            <div class="min-w-0 flex-1">
              <div class="font-semibold">{{ when(version.createdAt) }}</div>
              <div class="text-xs text-color-secondary">
                {{ version.name }} · {{ 'APP.BOARD_HISTORY.WIDGETS' | translate: {count: version.widgets} }}
                @if (version.reason === 'RESTORE') { · {{ 'APP.BOARD_HISTORY.BEFORE_RESTORE' | translate }} }
              </div>
            </div>
            <p-button [label]="'APP.BOARD_HISTORY.RESTORE' | translate" size="small" [outlined]="true" [loading]="busy() === version.id"
                      (onClick)="restore(version)"/>
          </li>
        } @empty {
          <li class="py-3 text-sm text-color-secondary">{{ 'APP.BOARD_HISTORY.EMPTY' | translate }}</li>
        }
      </ul>
      @if (message(); as text) {
        <p class="m-0 mt-3 text-sm" role="status">{{ text }}</p>
      }
    </p-dialog>
  `,
})
export class BoardHistoryDialogComponent {
  private http = inject(HttpClient);
  private translate = inject(TranslateService);
  private language = inject(LanguageService);

  boardId = input.required<string>();
  visible = model(false);
  /** Emitted after the board was put back, so the page can reload it. */
  restored = output<void>();

  versions = signal<BoardVersion[]>([]);
  busy = signal<string | null>(null);
  message = signal<string | null>(null);
  private locale = computed(() => localeFor(this.language.currentLanguage()));
  private url = computed(() => `${environment.apiUrl}/dashboard/boards/${this.boardId()}/versions`);

  constructor() {
    effect(() => {
      if (this.visible()) {
        this.message.set(null);
        this.load();
      }
    });
  }

  private load() {
    this.http.get<BoardVersion[]>(this.url()).subscribe({next: versions => this.versions.set(versions)});
  }

  when(iso: string): string {
    return new Date(iso).toLocaleString(this.locale(), {day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'});
  }

  restore(version: BoardVersion) {
    if (!confirm(this.translate.instant('APP.BOARD_HISTORY.CONFIRM', {date: this.when(version.createdAt)}))) return;
    this.busy.set(version.id);
    this.http.post<{restored: number; skipped: number}>(`${this.url()}/${version.id}/restore`, {}).subscribe({
      next: result => {
        this.busy.set(null);
        this.message.set(this.translate.instant(result.skipped ? 'APP.BOARD_HISTORY.DONE_SKIPPED' : 'APP.BOARD_HISTORY.DONE', result));
        this.load();
        this.restored.emit();
      },
      error: () => {
        this.busy.set(null);
        this.message.set(this.translate.instant('APP.BOARD_HISTORY.FAILED'));
      },
    });
  }
}
