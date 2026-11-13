import {Component, computed, inject, OnDestroy, OnInit, signal} from '@angular/core';
import {RouterLink} from '@angular/router';
import {TranslatePipe} from '@ngx-translate/core';
import {ButtonModule} from 'primeng/button';
import {SelectButtonModule} from 'primeng/selectbutton';
import {FormsModule} from '@angular/forms';
import {Problem, ProblemsService} from '../../core/services/problems/problems.service';
import {ProblemItemComponent} from '../../shared/components/problems-bar/problem-item.component';
import {UserMenuComponent} from '../../shared/components/user-menu/user-menu.component';
import {widgetLocale} from '../../core/i18n/widget-text';
import {NotificationSettingsComponent} from './notification-settings.component';
import {ActivatedRoute} from '@angular/router';

type Tab = 'active' | 'accepted' | 'history' | 'notifications';
const TABS: Tab[] = ['active', 'accepted', 'history', 'notifications'];

/**
 * The problem log: new problems, accepted problems that still happen, and the history of problems that
 * stopped, newest first, plus where and when problems are sent as notifications.
 */
@Component({
  selector: 'app-problem-log',
  standalone: true,
  imports: [RouterLink, TranslatePipe, ButtonModule, SelectButtonModule, FormsModule, ProblemItemComponent, UserMenuComponent,
    NotificationSettingsComponent],
  templateUrl: './problem-log.component.html',
})
export class ProblemLogComponent implements OnInit, OnDestroy {
  readonly service = inject(ProblemsService);
  tab = signal<Tab>('active');
  history = signal<Problem[] | null>(null);
  confirmingClear = signal(false);
  filter = signal('');

  tabs = computed(() => [
    {value: 'active' as Tab, key: 'APP.PROBLEMS.TAB_ACTIVE', count: this.service.active().length},
    {value: 'accepted' as Tab, key: 'APP.PROBLEMS.TAB_ACCEPTED', count: this.service.acknowledged().length},
    {value: 'history' as Tab, key: 'APP.PROBLEMS.TAB_HISTORY', count: this.history()?.length ?? null},
    {value: 'notifications' as Tab, key: 'APP.PROBLEMS.TAB_NOTIFICATIONS', count: null},
  ]);

  visible = computed(() => {
    const list = this.tab() === 'active' ? this.service.active()
      : this.tab() === 'accepted' ? this.service.acknowledged()
        : this.history() ?? [];
    const words = this.filter().toLowerCase().split(/\s+/).filter(Boolean);
    return list.filter(problem => {
      const text = [problem.integrationName, problem.title, problem.detail].join(' ').toLowerCase();
      return words.every(word => text.includes(word));
    });
  });

  private route = inject(ActivatedRoute);

  ngOnInit() {
    this.service.start();
    this.loadHistory();
    // /problems?tab=notifications opens a tab directly.
    const tab = this.route.snapshot.queryParamMap.get('tab') as Tab | null;
    if (tab && TABS.includes(tab)) this.show(tab);
  }

  ngOnDestroy() {
    this.service.stop();
  }

  show(tab: Tab) {
    this.tab.set(tab);
    this.confirmingClear.set(false);
    if (tab === 'history') this.loadHistory();
  }

  loadHistory() {
    this.service.history().subscribe(list => this.history.set(list));
  }

  clearHistory() {
    this.service.clearHistory().subscribe(() => {
      this.confirmingClear.set(false);
      this.history.set([]);
    });
  }

  lastCheckTime(time: Date): string {
    return time.toLocaleTimeString(widgetLocale());
  }
}
