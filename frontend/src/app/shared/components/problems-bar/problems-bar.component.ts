import {Component, computed, inject, input, OnDestroy, OnInit, output, signal} from '@angular/core';
import {TranslatePipe} from '@ngx-translate/core';
import {PopoverModule} from 'primeng/popover';
import {RouterLink} from '@angular/router';
import {firstValueFrom} from 'rxjs';
import {Problem, ProblemsService} from '../../../core/services/problems/problems.service';
import {DashboardService} from '../../../core/services/integrations/dashboard.service';
import {ProblemItemComponent} from './problem-item.component';

interface ProblemGroup {
  integrationId: string;
  integrationName: string;
  problems: Problem[];
}

/**
 * A toolbar button that counts new problems from all integrations, with the list in a popover where they
 * can be accepted. Accepted problems and the history live on the problem log page. In kiosk mode it is a
 * small badge in the corner that only shows while there is something new.
 */
@Component({
  selector: 'app-problems-bar',
  standalone: true,
  imports: [TranslatePipe, PopoverModule, RouterLink, ProblemItemComponent],
  templateUrl: './problems-bar.component.html',
  styleUrl: './problems-bar.component.scss',
})
export class ProblemsBarComponent implements OnInit, OnDestroy {
  /** The kiosk shows a badge without a button. */
  compact = input(false);
  /** Asks the dashboard to switch to a board. */
  openBoard = output<string>();

  readonly service = inject(ProblemsService);
  private dashboards = inject(DashboardService);
  locating = signal<string | null>(null);
  notOnABoard = signal<string | null>(null);

  groups = computed<ProblemGroup[]>(() => {
    const groups = new Map<string, ProblemGroup>();
    for (const problem of this.service.active()) {
      const key = problem.integrationId ?? problem.integrationName;
      const group = groups.get(key) ?? {integrationId: key, integrationName: problem.integrationName, problems: []};
      group.problems.push(problem);
      groups.set(key, group);
    }
    return [...groups.values()];
  });

  tone = computed(() => this.service.badCount() > 0 ? 'bad' : this.service.count() > 0 ? 'warning' : 'good');

  ngOnInit() {
    this.service.start();
  }

  ngOnDestroy() {
    this.service.stop();
  }

  /** Finds the first board with a widget of this integration and opens it. */
  async show(group: ProblemGroup, popover: {hide(): void}) {
    this.locating.set(group.integrationId);
    this.notOnABoard.set(null);
    try {
      const boards = await firstValueFrom(this.dashboards.getDashboards());
      for (const board of boards) {
        const widgets = await firstValueFrom(this.dashboards.getDashboardWidgets(board.id));
        if (widgets.some(widget => widget.integrationId === group.integrationId)) {
          popover.hide();
          this.openBoard.emit(board.id);
          return;
        }
      }
      this.notOnABoard.set(group.integrationId);
    } finally {
      this.locating.set(null);
    }
  }
}
