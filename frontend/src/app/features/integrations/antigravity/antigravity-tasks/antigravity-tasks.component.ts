import {Component, computed, input, signal} from '@angular/core';
import {AntigravityWidgetBase} from '../antigravity-widget.base';
import {ACTIVITY_ICONS, AntigravityTask, isActive, isFinished, STATE_LOOK, whereLabel} from '../antigravity.model';
import {tokens} from '../antigravity.presenter';
import {WidgetErrorComponent} from '../../shared/widget-error/widget-error.component';
import {WidgetTextPipe} from '../../../../shared/pipes/widget-text.pipe';
import {shortDateTime} from '../../shared/data-widget/widget-content';

export type TaskFilter = 'all' | 'active' | 'review' | 'done';

const FILTERS: Record<TaskFilter, (task: AntigravityTask) => boolean> = {
  all: () => true,
  active: isActive,
  review: task => ['REVIEW', 'STOPPED', 'NEEDS_INPUT'].includes(task.state),
  done: task => ['ACCEPTED', 'REJECTED', 'FAILED', 'CANCELLED'].includes(task.state),
};

/** A confirmation that waits under the details: what is asked and which action runs. */
interface Pending {
  action: 'cancel' | 'accept' | 'reject' | 'remove';
  question: string;
  label: string;
  danger: boolean;
}

/**
 * The tasks of the agents (view "tasks") or only those waiting for the user (view "review"). A row opens the task:
 * the agent's summary, changed files, pull request, the newest steps, and what the user can do next.
 */
@Component({
  selector: 'app-antigravity-tasks',
  standalone: true,
  imports: [WidgetErrorComponent, WidgetTextPipe],
  templateUrl: './antigravity-tasks.component.html',
  host: {class: 'block h-full'},
})
export class AntigravityTasksComponent extends AntigravityWidgetBase<AntigravityTask[]> {
  view = input<'tasks' | 'review'>('tasks');

  readonly look = STATE_LOOK;
  readonly icons = ACTIVITY_ICONS;
  readonly filters: {value: TaskFilter; label: string}[] = [
    {value: 'all', label: 'All'},
    {value: 'active', label: 'Working'},
    {value: 'review', label: 'For you'},
    {value: 'done', label: 'Done'},
  ];

  filter = signal<TaskFilter>('all');
  openId = signal<string | null>(null);
  reply = signal('');
  pending = signal<Pending | null>(null);
  showPrompt = signal(false);

  tasks = computed(() => (this.data() ?? []).filter(this.view() === 'review' ? () => true : FILTERS[this.filter()]));
  counts = computed(() => {
    const all = this.data() ?? [];
    return Object.fromEntries(this.filters.map(filter => [filter.value, all.filter(FILTERS[filter.value]).length])) as Record<TaskFilter, number>;
  });
  open = computed(() => (this.data() ?? []).find(task => task.id === this.openId()) ?? null);

  where = whereLabel;
  active = isActive;
  finished = isFinished;
  tokens = tokens;
  date = shortDateTime;

  select(task: AntigravityTask) {
    this.openId.set(task.id);
    this.reply.set('');
    this.pending.set(null);
    this.showPrompt.set(false);
    this.actionError.set(null);
  }

  back() {
    this.openId.set(null);
    this.pending.set(null);
    this.actionError.set(null);
  }

  value(event: Event): string {
    return (event.target as HTMLTextAreaElement).value;
  }

  /** What sending a message means in each state. */
  replyLabel(task: AntigravityTask): string {
    if (task.state === 'NEEDS_INPUT') return 'Answer';
    if (task.state === 'STOPPED') return 'Continue';
    return 'Ask for changes';
  }

  replyPlaceholder(task: AntigravityTask): string {
    if (task.state === 'NEEDS_INPUT') return 'Your answer to the agent';
    if (task.state === 'STOPPED') return 'Leave empty to let the agent go on where it stopped';
    return 'What should the agent change? It keeps working in the same sandbox.';
  }

  canReply(task: AntigravityTask): boolean {
    return !this.active(task);
  }

  sendReply(task: AntigravityTask) {
    const message = this.reply().trim() || (task.state === 'STOPPED' ? 'Continue the task where you stopped.' : '');
    if (!message) return;
    this.act('reply', {taskId: task.id, message}, () => this.reply.set(''));
  }

  ask(task: AntigravityTask, action: Pending['action']) {
    this.actionError.set(null);
    const questions: Record<Pending['action'], Pending> = {
      cancel: {action, question: `Stop the agent working on ${task.title}?`, label: 'Stop', danger: true},
      accept: {action, question: `Accept the work on ${task.title}?`, label: 'Accept', danger: false},
      reject: {action, question: `Reject the work on ${task.title}?`, label: 'Reject', danger: true},
      remove: {
        action, danger: true, label: 'Remove',
        question: task.location === 'CLOUD'
          ? `Remove ${task.title}? Its cloud sandbox and the files in it are deleted.`
          : `Remove ${task.title} from the list? The files on the computer stay.`,
      },
    };
    this.pending.set(questions[action]);
  }

  confirm(task: AntigravityTask) {
    const pending = this.pending();
    if (!pending) return;
    this.act(pending.action, {taskId: task.id}, () => {
      this.pending.set(null);
      if (pending.action === 'remove') this.back();
    });
  }
}
