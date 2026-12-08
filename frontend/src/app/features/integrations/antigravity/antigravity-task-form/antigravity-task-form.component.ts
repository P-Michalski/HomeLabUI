import {Component, computed, effect, inject, signal} from '@angular/core';
import {AntigravityWidgetBase} from '../antigravity-widget.base';
import {AntigravityLocalProjectCreated, AntigravityNewTaskForm} from '../antigravity.model';
import {AntigravityApiService} from '../antigravity-api.service';
import {WidgetErrorComponent} from '../../shared/widget-error/widget-error.component';
import {WidgetTextPipe} from '../../../../shared/pipes/widget-text.pipe';

type Where = 'CLOUD' | 'LOCAL';
type Network = 'open' | 'github' | 'none';

/** Gives a task to an Antigravity agent: where it works, on what, with which model, budget and network. */
@Component({
  selector: 'app-antigravity-task-form',
  standalone: true,
  imports: [WidgetErrorComponent, WidgetTextPipe],
  templateUrl: './antigravity-task-form.component.html',
  host: {class: 'block h-full'},
})
export class AntigravityTaskFormComponent extends AntigravityWidgetBase<AntigravityNewTaskForm> {
  private api = inject(AntigravityApiService);

  where = signal<Where>('CLOUD');
  repository = signal('');
  branch = signal('');
  openPullRequest = signal(false);
  environmentId = signal('');
  model = signal('');
  title = signal('');
  prompt = signal('');
  showMore = signal(false);
  agent = signal('');
  budget = signal('');
  network = signal<Network>('open');
  instructions = signal('');
  started = signal(false);

  connecting = signal(false);
  projectName = signal('');
  projectPath = signal('');
  connectError = signal<string | null>(null);
  connectBusy = signal(false);
  created = signal<AntigravityLocalProjectCreated | null>(null);
  copied = signal<string | null>(null);

  readonly inputClass = 'w-full rounded border border-gray-300 bg-white px-2 py-1 text-sm text-gray-800 focus:border-blue-500 focus:outline-none';
  readonly labelClass = 'text-xs font-medium text-gray-600';

  localProjects = computed(() => this.data()?.localProjects ?? []);
  canStart = computed(() => {
    if (!this.prompt().trim() || this.busy()) return false;
    return this.where() === 'CLOUD' ? this.repository().trim().length > 0 : this.environmentId().length > 0;
  });

  constructor() {
    super();
    // The first connected computer is picked once the list arrives, and the agent version once it is known.
    effect(() => {
      const data = this.data();
      if (!data) return;
      if (!this.agent()) this.agent.set(data.agent);
      const projects = data.localProjects;
      if (projects.length && !projects.some(project => project.environmentId === this.environmentId())) {
        this.environmentId.set(projects[0].environmentId);
      }
      if (!data.githubConnected && this.openPullRequest()) this.openPullRequest.set(false);
    });
  }

  value(event: Event): string {
    return (event.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement).value;
  }

  checked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  start() {
    if (!this.canStart()) return;
    const params: Record<string, unknown> = {
      location: this.where(),
      prompt: this.prompt().trim(),
      title: this.title().trim() || null,
      model: this.model().trim() || null,
      agent: this.agent().trim() || null,
      maxTotalTokens: this.budget().trim() || null,
      instructions: this.instructions().trim() || null,
    };
    if (this.where() === 'CLOUD') {
      Object.assign(params, {
        repository: this.repository().trim(),
        branch: this.branch().trim() || null,
        openPullRequest: this.openPullRequest(),
        network: this.network(),
      });
    } else {
      params['environmentId'] = this.environmentId();
    }
    this.started.set(false);
    this.act('create', params, () => {
      this.prompt.set('');
      this.title.set('');
      this.started.set(true);
    });
  }

  connectComputer() {
    const name = this.projectName().trim();
    const path = this.projectPath().trim();
    if (!name || !path || this.connectBusy()) return;
    this.connectBusy.set(true);
    this.connectError.set(null);
    this.api.createLocalProject(this.widgetId(), name, path).subscribe({
      next: created => {
        this.connectBusy.set(false);
        this.created.set(created);
        this.environmentId.set(created.environmentId);
        this.reload();
      },
      error: response => {
        this.connectBusy.set(false);
        this.connectError.set(response?.error?.message ?? 'The computer could not be added.');
      },
    });
  }

  finishConnecting() {
    this.created.set(null);
    this.connecting.set(false);
    this.projectName.set('');
    this.projectPath.set('');
  }

  copy(text: string, what: string) {
    navigator.clipboard?.writeText(text).then(() => this.copied.set(what), () => this.copied.set(null));
  }
}
