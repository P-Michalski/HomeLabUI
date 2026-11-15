import {Component, computed, inject, input, output} from '@angular/core';
import {TranslatePipe} from '@ngx-translate/core';
import {WidgetTextPipe} from '../../pipes/widget-text.pipe';
import {Problem, UNREACHABLE_SOURCE} from '../../../core/services/problems/problems.service';
import {LanguageService} from '../../../core/services/language.service';
import {localeFor} from '../../../core/i18n/widget-text';

/** One problem with its times and the action that fits its state (accept, restore). */
@Component({
  selector: 'app-problem-item',
  standalone: true,
  imports: [TranslatePipe, WidgetTextPipe],
  template: `
    <div class="flex items-start gap-2 text-sm">
      <span class="mt-1.5 h-2 w-2 shrink-0 rounded-full"
            [class]="problem().resolvedAt ? 'bg-gray-400' : problem().severity === 'bad' ? 'bg-red-500' : 'bg-orange-400'"></span>
      <span class="min-w-0 flex-1">
        @if (showIntegration()) {
          <span class="block text-xs font-semibold text-gray-500">{{ problem().integrationName }}</span>
        }
        @if (unreachable()) {
          <span class="block text-gray-800">{{ ('APP.WIDGET_ERROR.' + problem().title + '.TITLE') | translate: {service: problem().integrationName} }}</span>
        } @else {
          <span class="block break-words text-gray-800">{{ problem().title }}</span>
        }
        @if (problem().detail) {
          <span class="block truncate text-xs text-gray-500" [title]="problem().detail | wt">{{ problem().detail | wt }}</span>
        }
        <span class="block text-xs text-gray-400">{{ times() }}</span>
      </span>
      @if (!problem().resolvedAt) {
        @if (problem().acknowledgedAt) {
          <button type="button" class="problem-action" (click)="unacknowledge.emit()" [title]="'APP.PROBLEMS.RESTORE_HINT' | translate">
            {{ 'APP.PROBLEMS.RESTORE' | translate }}</button>
        } @else {
          <button type="button" class="problem-action" (click)="acknowledge.emit()" [title]="'APP.PROBLEMS.ACCEPT_HINT' | translate">
            <i class="pi pi-check text-xs"></i>{{ 'APP.PROBLEMS.ACCEPT' | translate }}</button>
        }
      } @else if (problem().acknowledgedAt) {
        <span class="shrink-0 text-xs text-gray-400">{{ 'APP.PROBLEMS.WAS_ACCEPTED' | translate }}</span>
      }
    </div>
  `,
  styles: [`
    .problem-action {
      display: flex; align-items: center; gap: 0.25rem; flex-shrink: 0;
      padding: 0.2rem 0.5rem; cursor: pointer; font: inherit; font-size: 0.75rem;
      border: 1px solid var(--p-content-border-color); border-radius: 0.375rem;
      background: transparent; color: var(--p-text-muted-color);
    }
    .problem-action:hover { color: var(--p-text-color); }
  `],
})
export class ProblemItemComponent {
  problem = input.required<Problem>();
  showIntegration = input(false);
  acknowledge = output<void>();
  unacknowledge = output<void>();

  private language = inject(LanguageService);

  unreachable = computed(() => this.problem().source === UNREACHABLE_SOURCE);

  /** "since 11 Nov 09:43" for open problems, "11 Nov 09:43 – 10:15 (32 min)" once it stopped. */
  times = computed(() => {
    const problem = this.problem();
    const language = this.language.currentLanguage();
    const locale = localeFor(language);
    const when = (iso: string) => new Date(iso).toLocaleString(locale, {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'});
    if (!problem.resolvedAt) {
      return `${SINCE[language] ?? SINCE['en']} ${when(problem.firstSeen)} · ${duration(problem.firstSeen, new Date().toISOString())}`;
    }
    return `${when(problem.firstSeen)} – ${when(problem.resolvedAt)} · ${duration(problem.firstSeen, problem.resolvedAt)}`;
  });
}

/** "since 11 Nov 09:43" in each language. */
const SINCE: Record<string, string> = {en: 'since', pl: 'od', de: 'seit', fr: 'depuis', es: 'desde', it: 'da', pt: 'desde'};

function duration(from: string, to: string): string {
  const minutes = Math.max(0, Math.round((new Date(to).getTime() - new Date(from).getTime()) / 60000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours} h ${minutes % 60} min`;
  return `${Math.floor(hours / 24)} d ${hours % 24} h`;
}
