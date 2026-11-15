import {presentMqtt} from './mqtt.presenter';

describe('MQTT presenter', () => {
  it('leaves out statistics the broker does not publish', () => {
    const content = presentMqtt('overview', {broker: null, uptimeSeconds: null, clientsConnected: null, clientsTotal: null, subscriptions: null,
      retainedMessages: null, receivedPerMinute: null, sentPerMinute: null, bytesReceived: null, bytesSent: null, topics: 4, devices: 2, devicesOffline: 1});

    expect(content.kind === 'tiles' && content.tiles.map(tile => tile.label)).toEqual(['Topics', 'Devices']);
    expect(content.kind === 'tiles' && content.tiles[1].value).toBe('1/2');
  });

  it('marks offline devices and binary payloads', () => {
    const devices = presentMqtt('devices', [{name: 'zigbee2mqtt/plug', topic: 'zigbee2mqtt/plug/availability', online: false, payload: 'offline'}]);
    const topics = presentMqtt('topics', [{topic: 'camera/snapshot', preview: null, bytes: 2048}, {topic: 'frigate/available', preview: 'online', bytes: 6}]);

    expect(devices.kind === 'rows' && devices.rows[0].status).toBe('bad');
    expect(topics.kind === 'rows' && topics.rows[0].meta?.[0]).toBe('Binary, 2.0 KiB');
    expect(topics.kind === 'rows' && topics.rows[1].subtitle).toBe('online');
  });
});
