import {Row, WidgetAction, WidgetContent} from '../shared/data-widget/widget-content';

const SEARCH: WidgetAction[] = [{label: 'Search for missing subtitles', icon: 'pi-search', action: 'search',
  confirm: 'Search the providers for every missing subtitle now?'}];

/** Bazarr's live link to Sonarr or Radarr; null when it does not use that service. */
function link(state: string | null): string | null {
  if (!state) return null;
  return state === 'LIVE' ? 'Connected' : 'Disconnected';
}

export function presentBazarr(view: string, data: any): WidgetContent {
  switch (view) {
    case 'overview': {
      const links = [data.sonarr ? `Sonarr: ${link(data.sonarr)}` : null, data.radarr ? `Radarr: ${link(data.radarr)}` : null];
      return {kind: 'tiles', minTileWidth: 90,
        heading: [data.version ? `Bazarr ${data.version}` : null, data.updateAvailable && data.latestVersion ? `Update to ${data.latestVersion}` : null]
          .filter(Boolean).join(' · ') || undefined,
        tiles: [
          {label: 'Missing in episodes', value: String(data.missingEpisodes), detail: `${data.series} series`},
          {label: 'Missing in movies', value: String(data.missingMovies), detail: `${data.movies} movies`},
          {label: 'Paused providers', value: String(data.throttledProviders)},
          {label: 'Health', value: data.health?.length ? `${data.health.length} issues` : 'OK',
            detail: links.filter(Boolean).join(' · ') || undefined},
        ],
        actions: SEARCH};
    }
    case 'wanted':
      return {kind: 'rows', summary: data.length ? `${data.length} missing` : undefined, emptyText: 'No subtitles missing',
        rows: data.map((item: any): Row => ({
          title: item.title,
          subtitle: item.kind === 'EPISODE' ? [item.episode, item.episodeTitle].filter(Boolean).join(' · ') : 'Movie',
          status: 'warning',
          meta: item.missing?.length ? item.missing : undefined,
        }))};
    default:
      return {kind: 'message', icon: 'pi-question-circle', tone: 'muted', text: 'Unknown widget'};
  }
}
