import {presentNetAlertX} from './netalertx.presenter';

const device = {mac: 'aa:bb:cc:00:00:01', name: null, ip: '192.168.1.5', vendor: 'CANON INC.', type: null, online: true, isNew: false,
  favorite: false, alertDown: false, firstSeen: 1_795_456_683, lastSeen: 1_795_457_373};

describe('NetAlertX presenter', () => {
  it('names devices by name, maker or address and marks down and new ones', () => {
    const content = presentNetAlertX('devices', [
      {...device, mac: 'aa:bb:cc:00:00:02', name: 'nas', vendor: 'Dell Inc.', online: false, alertDown: true},
      {...device, isNew: true},
      {...device, mac: 'aa:bb:cc:00:00:03', vendor: null, ip: null},
    ]);

    expect(content.kind).toBe('rows');
    if (content.kind === 'rows') {
      expect(content.summary).toBe('2 of 3 online');
      expect(content.rows.map(row => row.title)).toEqual(['nas', 'CANON INC.', 'aa:bb:cc:00:00:03']);
      expect(content.rows.map(row => row.status)).toEqual(['bad', 'warning', 'good']);
      expect(content.rows[0].subtitle).toBe('192.168.1.5 · Dell Inc.');
      expect(content.rows[0].meta?.[1]).toMatch(/^Last seen /);
      expect(content.rows[1].meta).toEqual(['Online', 'New']);
    }
  });

  it('offers to mark a new device as known', () => {
    const content = presentNetAlertX('new-devices', [{...device, isNew: true}]);

    expect(content.kind === 'rows' && content.rows[0].actions?.[0]).toEqual(expect.objectContaining({action: 'known', params: {mac: 'aa:bb:cc:00:00:01'}}));
  });

  it('reads event types', () => {
    const content = presentNetAlertX('events', [
      {at: 1_795_457_373, type: 'New Device', mac: 'aa', ip: '192.168.1.9', device: null, info: null},
      {at: 1_795_457_000, type: 'Device Down', mac: 'bb', ip: null, device: 'nas', info: null},
      {at: 1_795_456_000, type: 'Something else', mac: 'cc', ip: null, device: null, info: null},
    ]);

    if (content.kind === 'rows') {
      expect(content.rows.map(row => row.meta?.[0])).toEqual(['New device', 'Went offline', 'Something else']);
      expect(content.rows.map(row => row.title)).toEqual(['192.168.1.9', 'nas', 'cc']);
    }
  });
});
