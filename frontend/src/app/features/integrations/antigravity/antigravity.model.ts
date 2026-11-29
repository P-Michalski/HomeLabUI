/** Shapes of the Google Antigravity widget data (AntigravityDtos on the server). */
export interface AntigravityOption {
  value: string;
  label: string;
}

export interface AntigravityLocalProject {
  environmentId: string;
  name: string;
  path: string | null;
  status: string | null;
  created: number | null;
  lastAccessed: number | null;
}

export interface AntigravityNewTaskForm {
  agent: string;
  agents: AntigravityOption[];
  defaultModel: string;
  models: AntigravityOption[];
  localProjects: AntigravityLocalProject[];
  githubConnected: boolean;
  recentRepositories: string[];
}

export interface AntigravityActivity {
  kind: 'thought' | 'command' | 'edit' | 'read' | 'search' | 'tool' | 'answer' | 'input' | string;
  text: string;
  error: boolean;
}

export type AntigravityState = 'QUEUED' | 'RUNNING' | 'NEEDS_INPUT' | 'REVIEW' | 'ACCEPTED' | 'REJECTED' | 'FAILED' | 'CANCELLED' | 'STOPPED';

export interface AntigravityTask {
  id: string;
  title: string;
  prompt: string;
  location: 'CLOUD' | 'LOCAL';
  repository: string | null;
  branch: string | null;
  localProject: string | null;
  agent: string;
  model: string | null;
  status: string;
  state: AntigravityState;
  review: 'PENDING' | 'ACCEPTED' | 'REJECTED';
  output: string | null;
  activity: AntigravityActivity[];
  files: string[];
  pullRequestUrl: string | null;
  error: string | null;
  turns: number;
  totalTokens: number | null;
  createdBy: string | null;
  created: number;
  updated: number;
  finished: number | null;
}

export interface AntigravityLocalProjectCreated {
  environmentId: string;
  name: string;
  path: string;
  environmentKey: string;
  command: string;
}

/** How each state reads and looks. */
export const STATE_LOOK: Record<AntigravityState, {label: string; dot: string}> = {
  QUEUED: {label: 'Queued', dot: 'bg-gray-400'},
  RUNNING: {label: 'Working', dot: 'bg-blue-500 animate-pulse'},
  NEEDS_INPUT: {label: 'Waiting for you', dot: 'bg-orange-400'},
  REVIEW: {label: 'Ready for review', dot: 'bg-emerald-500'},
  ACCEPTED: {label: 'Accepted', dot: 'bg-green-600'},
  REJECTED: {label: 'Rejected', dot: 'bg-gray-400'},
  FAILED: {label: 'Failed', dot: 'bg-red-500'},
  CANCELLED: {label: 'Stopped', dot: 'bg-gray-400'},
  STOPPED: {label: 'Stopped early', dot: 'bg-orange-400'},
};

export const ACTIVITY_ICONS: Record<string, string | undefined> = {
  thought: 'pi-lightbulb',
  command: 'pi-code',
  edit: 'pi-pencil',
  read: 'pi-file',
  search: 'pi-search',
  tool: 'pi-wrench',
  answer: 'pi-comment',
  input: 'pi-user',
};

export function isActive(task: AntigravityTask): boolean {
  return task.state === 'QUEUED' || task.state === 'RUNNING';
}

export function isFinished(task: AntigravityTask): boolean {
  return ['REVIEW', 'ACCEPTED', 'REJECTED', 'FAILED', 'CANCELLED', 'STOPPED'].includes(task.state);
}

/** Where the agent works, in a few words. */
export function whereLabel(task: AntigravityTask): string {
  if (task.location === 'LOCAL') return task.localProject ?? 'Local project';
  return task.branch ? `${task.repository} @ ${task.branch}` : task.repository ?? 'Cloud';
}
