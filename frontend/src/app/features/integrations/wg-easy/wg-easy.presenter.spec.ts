import {presentWgEasy} from './wg-easy.presenter';

describe('wg-easy presenter', () => {
  it('offers to disable an enabled client and to enable a disabled one', () => {
    const content = presentWgEasy('clients', [
      {id: '1', name: 'alice-phone', address: '10.8.0.2', enabled: true, connected: true, lastHandshake: 1_794_752_000, received: 92, sent: 180, expires: null, expired: false},
      {id: '4', name: 'old-router', address: '10.8.0.5', enabled: true, connected: false, lastHandshake: null, received: 0, sent: 0, expires: 1_793_491_200, expired: true},
      {id: '3', name: 'guest-tablet', address: '10.8.0.4', enabled: false, connected: false, lastHandshake: null, received: 0, sent: 0, expires: null, expired: false},
    ]);

    expect(content.kind).toBe('rows');
    if (content.kind === 'rows') {
      expect(content.rows.map(row => row.status)).toEqual(['good', 'warning', 'idle']);
      expect(content.rows.map(row => row.meta?.[0])).toEqual(['Connected', 'Expired', 'Disabled']);
      expect(content.rows[0].actions?.[0]).toEqual(expect.objectContaining({action: 'disable', params: {id: '1'}, danger: true}));
      expect(content.rows[2].actions?.[0]).toEqual(expect.objectContaining({action: 'enable', params: {id: '3'}}));
      expect(content.rows[0].tooltip).toBe('↓ 92 B · ↑ 180 B');
    }
  });
});
