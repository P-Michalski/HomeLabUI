import {presentUnifi} from './unifi.presenter';

describe('UniFi Network presenter', () => {
  it('shows subsystem health while no devices are adopted', () => {
    const content = presentUnifi('overview', {version: '10.6.109', updateAvailable: false, devices: 0, devicesOnline: 0, clients: 0, wirelessClients: 0,
      subsystems: [{name: 'wan', status: 'unknown'}, {name: 'wlan', status: 'ok'}]});

    expect(content.kind).toBe('rows');
    if (content.kind === 'rows') {
      expect(content.rows.map(row => row.title)).toEqual(['Internet (WAN)', 'WiFi']);
      expect(content.rows[1].status).toBe('good');
    }
  });

  it('marks offline devices and offers a restart only for online ones', () => {
    const content = presentUnifi('devices', [
      {mac: 'aa:bb:cc:dd:ee:01', name: 'Office AP', model: 'U6-Lite', state: 0, clients: null},
      {mac: 'aa:bb:cc:dd:ee:02', name: 'Core switch', model: 'USW-24', state: 1, clients: 12, upgradable: true},
    ]);

    expect(content.kind).toBe('rows');
    if (content.kind === 'rows') {
      expect(content.summary).toBe('1 of 2 online');
      expect(content.rows[0].status).toBe('bad');
      expect(content.rows[0].actions).toEqual([]);
      expect(content.rows[1].meta).toEqual(['Online', '12 clients', 'Update available']);
      expect(content.rows[1].actions?.[0].params).toEqual({mac: 'aa:bb:cc:dd:ee:02'});
    }
  });

  it('shows the signal of wireless clients and warns about weak ones', () => {
    const content = presentUnifi('clients', [{mac: 'm', name: 'Phone', ip: '192.168.1.40', connection: 'Home', signal: -80, uptime: 3600}]);

    expect(content.kind === 'rows' && content.rows[0].status).toBe('warning');
    expect(content.kind === 'rows' && content.rows[0].meta?.[0]).toBe('-80 dBm');
  });
});
