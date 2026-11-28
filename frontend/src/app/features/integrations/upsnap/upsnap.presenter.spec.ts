import {deviceActions, presentUpSnap} from './upsnap.presenter';
import {loadWidgetLanguage, translateWidgetText, widgetTextLanguage} from '../../../core/i18n/widget-text';

const pc = {id: 'pc0000000000001', name: 'Gaming PC', ip: '192.168.1.50', mac: 'aa:bb:cc:dd:ee:ff', status: 'offline', groups: ['Office'],
  ports: [{name: 'SSH', number: 22, open: true}, {name: 'RDP', number: 3389, open: false}], canShutdown: true, canSleep: false};

describe('UpSnap presenter', () => {
  beforeAll(() => loadWidgetLanguage('pl'));
  afterEach(() => widgetTextLanguage.set('en'));

  it('offers only waking for an offline device', () => {
    expect(deviceActions(pc).map(action => action.action)).toEqual(['wake']);
    expect(deviceActions(pc)[0].params).toEqual({deviceId: 'pc0000000000001'});
  });

  it('offers shutting down only when UpSnap has a shutdown command', () => {
    expect(deviceActions({...pc, status: 'online'}).map(action => action.action)).toEqual(['reboot', 'shutdown']);
    expect(deviceActions({...pc, status: 'online', canShutdown: false, canSleep: true}).map(action => action.action)).toEqual(['sleep']);
    expect(deviceActions({...pc, status: 'online', canShutdown: false})).toEqual([]);
  });

  it('offers nothing while a device is switching', () => {
    expect(deviceActions({...pc, status: 'pending'})).toEqual([]);
  });

  it('lists devices with how many are online', () => {
    const content = presentUpSnap('devices', [pc, {...pc, id: 'nas', name: 'NAS', status: 'online'}]);

    expect(content.kind).toBe('rows');
    if (content.kind === 'rows') {
      expect(content.summary).toBe('1 of 2 online');
      expect(content.rows[0].subtitle).toBe('192.168.1.50 · Office');
      expect(content.rows[0].meta).toEqual(['Offline', '1/2 ports']);
    }
  });

  it('shows one device with its own actions, without a device ID', () => {
    const content = presentUpSnap('device', pc);

    expect(content.kind).toBe('message');
    if (content.kind === 'message') {
      expect(content.text).toBe('Gaming PC');
      expect(content.actions?.[0].params).toEqual({});
    }
  });

  it('translates its texts into Polish', () => {
    widgetTextLanguage.set('pl');

    expect(translateWidgetText('Wake Gaming PC?')).toBe('Wybudzić Gaming PC?');
    expect(translateWidgetText('Shut down NAS?')).toBe('Wyłączyć NAS?');
    expect(translateWidgetText('1 of 2 online')).toBe('włączone: 1 z 2');
    expect(translateWidgetText('Offline · 192.168.1.50 · SSH open · RDP closed')).toBe('Offline · 192.168.1.50 · SSH otwarty · RDP zamknięty');
    expect(translateWidgetText('5 devices')).toBe('5 urządzeń');
  });
});
