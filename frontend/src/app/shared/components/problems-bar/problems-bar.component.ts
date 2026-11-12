import {Component, computed, inject, input, OnDestroy, OnInit, output, signal} from '@angular/core';
import {TranslatePipe} from '@ngx-translate/core';
import {PopoverModule} from 'primeng/popover';
import {WidgetTextPipe} from '../../pipes/widget-text.pipe';
import {firstValueFrom} from 'rxjs';
import {Problem, ProblemsService} from '../../../core/services/problems/problems.service';
import {DashboardService} from '../../../core/services/integrations/dashboard.service';

interface ProblemGroup {
  integrationId: string;
  integrationName: string;
  problems: Problem[];
}

/**
 * A toolbar button that counts the problems reported by all integrations, with the list in a popover.
 * In kiosk mode it is a small badge in the corner that only shows when something is wrong.
 */
@Component({
  selector: 'app-problems-bar',
  standalone: true,
  imports: [TranslatePipe, PopoverModule, WidgetTextPipe],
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
  /** The integration whose board is being looked up, to show a spinner on its row. */
  locating = signal<string | null>(null);
  notOnABoard = signal<string | null>(null);

  groups = computed<ProblemGroup[]>(() => {
    const groups = new Map<string, ProblemGroup>();
    for (const problem of this.service.problems()) {
      const group = groups.get(problem.integrationId) ?? {integrationId: problem.integrationId, integrationName: problem.integrationName, problems: []};
      group.problems.push(problem);
      groups.set(problem.integrationId, group);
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
