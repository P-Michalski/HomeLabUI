import {presentVaultwarden} from './vaultwarden.presenter';

describe('Vaultwarden presenter', () => {
  it('warns about active accounts without two-step login only', () => {
    const content = presentVaultwarden('users', [
      {name: 'alice', email: 'alice@lab.test', status: 'ACTIVE', twoStep: true, lastActive: 1_794_699_794, created: 1_794_600_000, organizations: 1},
      {name: 'bob', email: 'bob@lab.test', status: 'ACTIVE', twoStep: false, lastActive: null, created: 1_794_600_000, organizations: 0},
      {name: 'family', email: 'family@lab.test', status: 'INVITED', twoStep: false, lastActive: null, created: 1_794_600_000, organizations: 0},
    ]);

    expect(content.kind).toBe('rows');
    if (content.kind === 'rows') {
      expect(content.rows.map(row => row.status)).toEqual(['good', 'warning', 'idle']);
      expect(content.rows[1].meta).toEqual(['No two-step login']);
      expect(content.rows[2].meta).toEqual(['Invited']);
      expect(content.rows[1].tooltip).toBeUndefined();
    }
  });

  it('leaves out the disabled tile when nobody is disabled', () => {
    const content = presentVaultwarden('overview', {version: '1.37.5', users: 3, active: 2, invited: 1, disabled: 0, withTwoStep: 1, organizations: 1});

    expect(content.kind === 'tiles' && content.tiles.map(tile => tile.label)).toEqual(['Users', 'Active users', 'Pending invitations', 'With 2FA', 'Organizations']);
    expect(content.kind === 'tiles' && content.heading).toBe('Vaultwarden 1.37.5');
  });
});
