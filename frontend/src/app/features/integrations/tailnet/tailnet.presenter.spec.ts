import {presentTailnet} from './tailnet.presenter';

const NOW = 1_794_752_000;

describe('Tailnet presenter', () => {
  it('marks expired keys, tagged servers that are offline and devices waiting for approval', () => {
    const content = presentTailnet('nodes', [
      {name: 'old-laptop', user: 'lab', addresses: ['100.64.0.4'], online: false, lastSeen: NOW - 9000, expires: NOW - 60, tags: []},
      {name: 'lab-nas', user: 'lab', addresses: ['100.64.0.3'], online: false, lastSeen: NOW - 600, expires: null, tags: ['tag:server']},
      {name: 'family-phone', user: 'family', addresses: ['100.64.0.2'], online: false, lastSeen: null, expires: null, tags: []},
      {name: 'pixel', user: 'kid@example.com', addresses: ['100.64.1.2'], online: true, expires: null, tags: [], authorized: false, os: 'android'},
    ], NOW);

    expect(content.kind).toBe('rows');
    if (content.kind === 'rows') {
      expect(content.rows.map(row => row.status)).toEqual(['bad', 'warning', 'idle', 'warning']);
      expect(content.rows[0].meta?.[0]).toMatch(/^Seen /);
      expect(content.rows[0].meta?.[1]).toBe('Key expired');
      expect(content.rows[2].meta).toEqual(['Offline']);
      expect(content.rows[3].meta?.[0]).toBe('Waiting for approval');
      expect(content.rows[3].subtitle).toBe('kid@example.com · 100.64.1.2 · android');
    }
  });

  it('shows client updates only when the server knows them', () => {
    const headscale = presentTailnet('overview', {version: 'v0.29.7', nodes: 3, online: 2, users: 2, expiringSoon: 0, expired: 0, updatesAvailable: null});
    const tailscale = presentTailnet('overview', {version: null, nodes: 5, online: 4, users: 2, expiringSoon: 1, expired: 0, updatesAvailable: 2});

    expect(headscale.kind === 'tiles' && headscale.tiles.map(tile => tile.label)).toEqual(['Nodes', 'Users', 'Keys expiring']);
    expect(tailscale.kind === 'tiles' && tailscale.tiles.map(tile => tile.label)).toEqual(['Nodes', 'Users', 'Keys expiring', 'Client updates']);
  });
});
