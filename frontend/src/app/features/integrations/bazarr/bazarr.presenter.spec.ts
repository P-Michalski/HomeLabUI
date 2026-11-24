import {presentBazarr} from './bazarr.presenter';

describe('Bazarr presenter', () => {
  it('shows what is missing, the links and the search button', () => {
    const content = presentBazarr('overview', {version: '1.6.2', latestVersion: '1.6.2', updateAvailable: false, series: 3, movies: 4,
      missingEpisodes: 12, missingMovies: 0, throttledProviders: 1, sonarr: 'LIVE', radarr: 'DOWN', health: []});

    expect(content.kind).toBe('tiles');
    if (content.kind === 'tiles') {
      expect(content.heading).toBe('Bazarr 1.6.2');
      expect(content.tiles[0]).toEqual({label: 'Missing in episodes', value: '12', detail: '3 series'});
      expect(content.tiles[3]).toEqual({label: 'Health', value: 'OK', detail: 'Sonarr: Connected · Radarr: Disconnected'});
      expect(content.actions?.[0].action).toBe('search');
    }
  });

  it('lists episodes and movies with their missing languages', () => {
    const content = presentBazarr('wanted', [
      {kind: 'EPISODE', title: 'Severance', episode: '2x03', episodeTitle: 'Who Is Alive?', missing: ['Polish']},
      {kind: 'MOVIE', title: 'Dune', episode: null, episodeTitle: null, missing: []},
    ]);

    if (content.kind === 'rows') {
      expect(content.summary).toBe('2 missing');
      expect(content.rows[0].subtitle).toBe('2x03 · Who Is Alive?');
      expect(content.rows[0].meta).toEqual(['Polish']);
      expect(content.rows[1].subtitle).toBe('Movie');
      expect(content.rows[1].meta).toBeUndefined();
    }
  });
});
