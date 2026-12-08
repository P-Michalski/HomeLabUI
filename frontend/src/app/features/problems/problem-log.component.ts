import {Component, computed, inject, OnDestroy, OnInit, signal} from '@angular/core';
import {Router} from '@angular/router';
import {TranslatePipe} from '@ngx-translate/core';
import {ButtonModule} from 'primeng/button';
import {SelectButtonModule} from 'primeng/selectbutton';
import {FormsModule} from '@angular/forms';
import {Problem, ProblemsService} from '../../core/services/problems/problems.service';
import {ProblemItemComponent} from '../../shared/components/problems-bar/problem-item.component';
import {widgetLocale} from '../../core/i18n/widget-text';
import {ActivatedRoute} from '@angular/router';

type Tab = 'active' | 'accepted' | 'history';
const TABS: Tab[] = ['active', 'accepted', 'history'];

/**
 * The problem log: new problems, accepted problems that still happen, and the history of problems that
 * stopped, newest first.
 */
@Component({
  selector: 'app-problem-log',
  standalone: true,
  imports: [TranslatePipe, ButtonModule, SelectButtonModule, FormsModule, ProblemItemComponent],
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
  private router = inject(Router);

  ngOnInit() {
    this.service.start();
    this.loadHistory();
    // /problems?tab=notifications opens a tab directly.
    const tab = this.route.snapshot.queryParamMap.get('tab');
    // Other pages link here with a search, such as the Agents page with an agent's name.
    const search = this.route.snapshot.queryParamMap.get('q');
    if (search) this.filter.set(search);
    // Notifications used to be a tab here; they have their own page now.
    if (tab === 'notifications') this.router.navigate(['/notifications'], {replaceUrl: true});
    else if (tab && TABS.includes(tab as Tab)) this.show(tab as Tab);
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
