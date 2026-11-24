import {presentDockge} from './dockge.presenter';

describe('Dockge presenter', () => {
  it('shows the counts and an available update', () => {
    const content = presentDockge('overview', {stacks: 4, running: 2, stopped: 1, notManaged: 1, version: '1.5.0', latestVersion: '1.5.1', updateAvailable: true});

    expect(content.kind === 'tiles' && content.heading).toBe('Dockge 1.5.0 · Update to 1.5.1');
  });

  it('offers start for stopped stacks, restart and stop for running ones, nothing for unmanaged ones', () => {
    const content = presentDockge('stacks', [
      {name: 'demo-redis', status: 'STOPPED', managed: true, tags: ['cache']},
      {name: 'stack', status: 'RUNNING', managed: false, tags: []},
      {name: 'whoami', status: 'RUNNING', managed: true, tags: []},
    ]);

    expect(content.kind).toBe('rows');
    if (content.kind === 'rows') {
      expect(content.summary).toBe('2 of 3 running');
      expect(content.rows.map(row => row.status)).toEqual(['bad', 'good', 'good']);
      expect(content.rows[0].subtitle).toBe('cache');
      expect(content.rows[0].actions?.map(action => action.action)).toEqual(['start']);
      expect(content.rows[1].actions).toEqual([]);
      expect(content.rows[1].meta).toEqual(['Running', 'Not managed']);
      expect(content.rows[2].actions?.map(action => action.action)).toEqual(['restart', 'stop']);
      expect(content.rows[2].actions?.[0].params).toEqual({stack: 'whoami'});
    }
  });
});
