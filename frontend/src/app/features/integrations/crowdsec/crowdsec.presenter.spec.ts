import {presentCrowdSec} from './crowdsec.presenter';

describe('CrowdSec presenter', () => {
  it('shows bans with their reason, origin and time left, and offers to remove them', () => {
    const content = presentCrowdSec('decisions', [
      {id: 5, value: '203.0.113.50', scope: 'Ip', type: 'ban', reason: 'crowdsecurity/ssh-bf', origin: 'crowdsec', expiresIn: 14_370},
      {id: 7, value: '198.51.100.0/24', scope: 'Range', type: 'captcha', reason: 'bad range (test)', origin: 'cscli', expiresIn: null},
    ]);

    expect(content.kind).toBe('rows');
    if (content.kind === 'rows') {
      expect(content.rows[0]).toEqual(expect.objectContaining({title: '203.0.113.50', subtitle: 'ssh-bf', status: 'bad'}));
      expect(content.rows[0].meta).toEqual(['Ban', 'Detected', '3h 59m left']);
      expect(content.rows[1].meta).toEqual(['captcha', 'Added by hand']);
      expect(content.rows[0].actions?.[0]).toEqual(expect.objectContaining({action: 'unban', params: {id: 5}, danger: true}));
    }
  });

  it('lists alerts with their source', () => {
    const content = presentCrowdSec('alerts', [
      {id: 4, scenario: 'crowdsecurity/ssh-bf', source: '203.0.113.50', scope: 'Ip', country: 'NL', network: 'Example AS', events: 6, decisions: 1,
        origin: 'crowdsec', at: 1_795_457_647},
    ]);

    if (content.kind === 'rows') {
      expect(content.rows[0].subtitle).toBe('203.0.113.50 · NL');
      expect(content.rows[0].meta?.slice(0, 2)).toEqual(['Detected', '6 events']);
      expect(content.rows[0].status).toBe('warning');
    }
  });

  it('sums up', () => {
    const content = presentCrowdSec('overview', {activeDecisions: 4, blockedAddresses: 3, alerts24h: 5, alertsListed: 5,
      topScenario: 'crowdsecurity/ssh-bf', lastAlertAt: null});

    expect(content.kind === 'tiles' && content.tiles.map(tile => tile.value)).toEqual(['4', '3', '5', 'ssh-bf', '-']);
  });
});
