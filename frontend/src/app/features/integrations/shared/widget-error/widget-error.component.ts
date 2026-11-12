import {Component, computed, inject, input, output} from '@angular/core';
import {TranslatePipe} from '@ngx-translate/core';
import {AuthService} from '../../../../core/services/auth/auth.service';
import {IntegrationEditorService} from '../../../../core/services/integrations/integration-editor.service';

export type WidgetErrorReason = 'AUTH' | 'FORBIDDEN' | 'UNREACHABLE' | 'NOT_FOUND' | 'SERVER_ERROR' | 'BAD_RESPONSE' | 'UNKNOWN';

const ICONS: Record<WidgetErrorReason, string> = {
  AUTH: 'pi pi-key',
  FORBIDDEN: 'pi pi-lock',
  UNREACHABLE: 'pi pi-wifi',
  NOT_FOUND: 'pi pi-link',
  SERVER_ERROR: 'pi pi-server',
  BAD_RESPONSE: 'pi pi-question-circle',
  UNKNOWN: 'pi pi-exclamation-triangle',
};

/** Problems that a change in the integration's settings can fix, so the widget offers to open them. */
const FIXED_IN_SETTINGS: WidgetErrorReason[] = ['AUTH', 'FORBIDDEN', 'UNREACHABLE', 'NOT_FOUND', 'BAD_RESPONSE'];

/** Reads the reason the backend attaches to a failed widget request. */
export function widgetErrorReason(error: unknown): WidgetErrorReason {
  const response = error as {error?: {reason?: string}; status?: number} | null;
  const reason = response?.error?.reason;
  if (reason && reason in ICONS) return reason as WidgetErrorReason;
  // No reason: the browser could not reach our own backend, or the backend failed without explaining.
  return response?.status === 0 ? 'UNREACHABLE' : 'UNKNOWN';
}

/**
 * What a widget shows when its data could not be loaded: what went wrong, what to do about it, and buttons
 * to try again or open the integration's settings.
 */
@Component({
  selector: 'app-widget-error',
  standalone: true,
  imports: [TranslatePipe],
  templateUrl: './widget-error.component.html',
  host: {class: 'block h-full'},
})
export class WidgetErrorComponent {
  /** The HttpErrorResponse (or anything else) the data request failed with. */
  error = input<unknown>(null);
  /** The service's name, shown in the title. */
  service = input<string>('');
  /** Set on dashboard widgets so the error can offer the integration's settings. */
  widgetId = input<string>('');
  retry = output<void>();

  private auth = inject(AuthService);
  private editor = inject(IntegrationEditorService);

  reason = computed(() => widgetErrorReason(this.error()));
  icon = computed(() => ICONS[this.reason()]);
  /** The backend's own sentence, which often names the exact problem. */
  detail = computed(() => (this.error() as {error?: {message?: string}} | null)?.error?.message ?? null);
  canEdit = computed(() => this.widgetId() !== '' && this.auth.currentUser()?.role === 'ADMIN'
    && FIXED_IN_SETTINGS.includes(this.reason()));

  editIntegration() {
    this.editor.editForWidget(this.widgetId());
  }
}
