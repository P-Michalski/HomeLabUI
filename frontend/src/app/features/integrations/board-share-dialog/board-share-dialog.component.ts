import {Component, effect, inject, input, model, signal, untracked} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {FormsModule} from '@angular/forms';
import {TranslatePipe} from '@ngx-translate/core';
import {ButtonModule} from 'primeng/button';
import {DialogModule} from 'primeng/dialog';
import {CheckboxModule} from 'primeng/checkbox';
import {DashboardSummary} from '../../../core/models/integrations/dashboard.model';
import {DashboardService} from '../../../core/services/integrations/dashboard.service';
import {AuthService} from '../../../core/services/auth/auth.service';
import {environment} from '../../../../environments/environment';

interface UserChoice {
  id: string;
  label: string;
}

/**
 * Passes a dashboard on: saves it as a template (for yourself or for everyone), or, for administrators,
 * gives another user a copy built from that user's integrations.
 */
@Component({
  selector: 'app-board-share-dialog',
  standalone: true,
  imports: [FormsModule, TranslatePipe, ButtonModule, DialogModule, CheckboxModule],
  templateUrl: './board-share-dialog.component.html',
})
export class BoardShareDialogComponent {
  visible = model(false);
  board = input<DashboardSummary | null>(null);
  mode = input<'template' | 'copy'>('template');

  private dashboards = inject(DashboardService);
  private http = inject(HttpClient);
  private auth = inject(AuthService);

  name = signal('');
  description = signal('');
  shared = signal(false);
  users = signal<UserChoice[] | null>(null);
  userId = signal('');
  busy = signal(false);
  error = signal<string | null>(null);
  done = signal<string | null>(null);

  constructor() {
    effect(() => {
      if (this.visible()) untracked(() => this.prepare());
    });
  }

  private prepare() {
    this.name.set(this.board()?.name ?? '');
    this.description.set('');
    this.shared.set(false);
    this.error.set(null);
    this.done.set(null);
    this.userId.set('');
    if (this.mode() === 'copy') {
      this.users.set(null);
      const me = this.auth.currentUser()?.id;
      this.http.get<{id: string; username: string; firstName?: string; lastName?: string}[]>(`${environment.apiUrl}/users`).subscribe({
        next: list => {
          const others = list.filter(user => user.id !== me).map(user => ({
            id: user.id,
            label: [user.firstName, user.lastName].filter(Boolean).join(' ') ? `${[user.firstName, user.lastName].filter(Boolean).join(' ')} (${user.username})` : user.username,
          }));
          this.users.set(others);
          this.userId.set(others[0]?.id ?? '');
        },
        error: () => this.users.set([]),
      });
    }
  }

  save() {
    const board = this.board();
    if (!board || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.dashboards.saveAsTemplate(board.id, {name: this.name().trim(), description: this.description().trim(), shared: this.shared()}).subscribe({
      next: () => {
        this.busy.set(false);
        this.done.set('APP.SHARE.TEMPLATE_SAVED');
      },
      error: response => {
        this.busy.set(false);
        this.error.set(response?.error?.message ?? 'APP.SHARE.FAILED');
      },
    });
  }

  copy() {
    const board = this.board();
    if (!board || !this.userId() || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.dashboards.copyToUser(board.id, this.userId()).subscribe({
      next: () => {
        this.busy.set(false);
        this.done.set('APP.SHARE.COPIED');
      },
      error: response => {
        this.busy.set(false);
        this.error.set(response?.error?.message ?? 'APP.SHARE.FAILED');
      },
    });
  }

  chosenUser(): string {
    return this.users()?.find(user => user.id === this.userId())?.label ?? '';
  }
}
