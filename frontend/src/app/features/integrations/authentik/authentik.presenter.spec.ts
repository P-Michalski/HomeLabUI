import {presentAuthentik} from './authentik.presenter';

describe('authentik presenter', () => {
  it('marks failed sign-ins', () => {
    const content = presentAuthentik('sign-ins', [
      {user: 'bob', action: 'login_failed', ip: '192.168.0.207', time: 1_794_699_794, place: null},
      {user: 'alice', action: 'login', ip: '10.0.0.5', time: 1_794_699_790, place: 'Kraków, PL'},
    ]);

    expect(content.kind).toBe('rows');
    if (content.kind === 'rows') {
      expect(content.rows.map(row => row.status)).toEqual(['bad', 'good']);
      expect(content.rows[1].subtitle).toBe('10.0.0.5 · Kraków, PL');
    }
  });

  it('counts connected outposts and leaves out the task tile on old versions', () => {
    const content = presentAuthentik('overview', {version: '2026.8.5', latestVersion: '2026.8.5', outdated: false, users: 3, applications: 3,
      sessions: 1, failedSignIns24h: 5, outposts: 2, outpostsDown: 1, failedTasks: null});

    expect(content.kind === 'tiles' && content.tiles.map(tile => tile.label)).toEqual(['Users', 'Applications', 'Sessions', 'Failed sign-ins', 'Outposts']);
    expect(content.kind === 'tiles' && content.tiles[4].value).toBe('1/2');
  });
});
