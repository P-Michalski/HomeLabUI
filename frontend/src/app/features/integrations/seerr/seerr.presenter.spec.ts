import {presentSeerr, requestState} from './seerr.presenter';

const base = {id: 7, title: 'Game of Thrones', year: '2011', type: 'tv', seasons: [1, 2], is4k: false, requestedBy: 'family', created: 1_794_697_399};

describe('Jellyseerr presenter', () => {
  it('tells the request state first and the title state after approval', () => {
    expect(requestState({status: 1, mediaStatus: 2}).label).toBe('Waiting for approval');
    expect(requestState({status: 4, mediaStatus: 3}).status).toBe('bad');
    expect(requestState({status: 2, mediaStatus: 5}).label).toBe('Available');
    expect(requestState({status: 2, mediaStatus: 3}).label).toBe('Processing');
  });

  it('offers approve and decline only for requests that wait', () => {
    const content = presentSeerr('requests', [{...base, status: 1, mediaStatus: 2}, {...base, id: 8, type: 'movie', seasons: [], status: 2, mediaStatus: 5}]);

    expect(content.kind).toBe('rows');
    if (content.kind === 'rows') {
      expect(content.rows[0].title).toBe('Game of Thrones (2011)');
      expect(content.rows[0].subtitle).toBe('Seasons 1, 2 · family');
      expect(content.rows[0].actions?.map(action => action.action)).toEqual(['approve', 'decline']);
      expect(content.rows[1].subtitle).toBe('Movie · family');
      expect(content.rows[1].actions).toEqual([]);
    }
  });
});
