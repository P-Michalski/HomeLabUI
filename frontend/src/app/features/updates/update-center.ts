/** The update center data from GET /api/updates, and the pure helpers the page uses (tested on their own). */

export type UpdateKind = 'SERVICE' | 'HOST' | 'CONTAINER' | 'APP' | 'DEVICE' | 'COMPONENT';

export interface Update {
  key: string;
  kind: UpdateKind;
  target: string;
  current: string | null;
  available: string | null;
  important: boolean;
  notesUrl: string | null;
  installable: boolean;
  detail: string | null;
  /** When it cannot be installed from here: which explanation of the manual way to show. */
  howTo: string | null;
}

export type JobState = 'RUNNING' | 'DONE' | 'ACCEPTED' | 'FAILED';

export interface UpdateJob {
  id: string;
  integrationId: string;
  integrationName: string;
  key: string;
  target: string;
  from: string | null;
  to: string | null;
  state: JobState;
  message: string | null;
  startedAt: string;
  finishedAt: string | null;
}

/** The newest job of each update, to show next to it. */
export function latestJobs(jobs: UpdateJob[]): Map<string, UpdateJob> {
  const latest = new Map<string, UpdateJob>();
  for (const job of jobs) {
    const id = `${job.integrationId}|${job.key}`;
    const known = latest.get(id);
    if (!known || known.startedAt < job.startedAt) latest.set(id, job);
  }
  return latest;
}

export interface IntegrationUpdates {
  integrationId: string;
  name: string;
  type: string;
  state: 'CHECKED' | 'FAILED';
  message: string | null;
  canInstall: boolean;
  updates: Update[];
}

export interface UpdateReport {
  generatedAt: string;
  total: number;
  important: number;
  installable: number;
  integrations: IntegrationUpdates[];
}

export interface UpdateFilter {
  text: string;
  kind: UpdateKind | 'ALL';
  onlyImportant: boolean;
}

export const KIND_ICON: Record<UpdateKind, string> = {
  SERVICE: 'pi-server',
  HOST: 'pi-desktop',
  CONTAINER: 'pi-box',
  APP: 'pi-th-large',
  DEVICE: 'pi-wifi',
  COMPONENT: 'pi-cog',
};

/** The integrations to show with the updates that pass the filter; integrations left without any are dropped (failed ones stay). */
export function filterReport(report: UpdateReport, filter: UpdateFilter): IntegrationUpdates[] {
  const words = filter.text.toLowerCase().split(/\s+/).filter(Boolean);
  const filtering = words.length > 0 || filter.kind !== 'ALL' || filter.onlyImportant;
  return report.integrations
    .map(integration => ({
      ...integration,
      updates: integration.updates.filter(update =>
        (filter.kind === 'ALL' || update.kind === filter.kind)
        && (!filter.onlyImportant || update.important)
        && words.every(word => `${update.target} ${integration.name} ${update.detail ?? ''} ${update.available ?? ''}`.toLowerCase().includes(word))),
    }))
    .filter(integration => integration.updates.length > 0 || (integration.state === 'FAILED' && !filtering));
}

/** Integrations that were read and have nothing pending. */
export function upToDate(report: UpdateReport): IntegrationUpdates[] {
  return report.integrations.filter(integration => integration.state === 'CHECKED' && integration.updates.length === 0);
}

/** Release notes are linked only when they are web addresses. */
export function safeNotesUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : null;
  } catch {
    return null;
  }
}
