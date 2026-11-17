import {presentFrigate} from './frigate.presenter';

describe('Frigate presenter', () => {
  it('marks cameras without a picture and poor connections', () => {
    const content = presentFrigate('cameras', [
      {name: 'garage', online: false, cameraFps: 0, expectedFps: 5, detectionFps: 0, detectionEnabled: true, quality: 'unusable', reconnectsLastHour: 0},
      {name: 'yard', online: true, cameraFps: 4.1, expectedFps: 5, detectionFps: 1.2, detectionEnabled: true, quality: 'poor', reconnectsLastHour: 3},
      {name: 'front_door', online: true, cameraFps: 5.2, expectedFps: 5, detectionFps: 3.1, detectionEnabled: false, quality: 'excellent', reconnectsLastHour: 0},
    ]);

    expect(content.kind).toBe('rows');
    if (content.kind === 'rows') {
      expect(content.rows.map(row => row.status)).toEqual(['bad', 'warning', 'good']);
      expect(content.rows[0].meta).toEqual(['No picture']);
      expect(content.rows[1].tooltip).toBe('3 reconnects in the last hour');
      expect(content.rows[2].meta).toEqual(['5.2/5 fps', 'Detection off']);
    }
  });

  it('shows a capped count of detections and leaves out unknown tiles', () => {
    const content = presentFrigate('overview', {version: '0.18.2-cfa08c5', latestVersion: '0.18.2', updateAvailable: false, cameras: 2, camerasOnline: 1,
      detectionFps: 3.1, inferenceMs: null, detector: null, eventsToday: 500, eventsTodayCapped: true, recordingsUsedPercent: null});

    expect(content.kind === 'tiles' && content.heading).toBe('Frigate 0.18.2-cfa08c5');
    expect(content.kind === 'tiles' && content.tiles.map(tile => tile.value)).toEqual(['1/2', '500+', '3.1 fps']);
  });

  it('names a detection by its label and sub label', () => {
    const content = presentFrigate('events', [{camera: 'front_door', label: 'person', subLabel: 'Alice', score: 81, start: 1_794_751_116, end: null,
      zones: ['porch'], hasSnapshot: true, hasClip: false}]);

    expect(content.kind === 'rows' && content.rows[0].title).toBe('Person · Alice');
    expect(content.kind === 'rows' && content.rows[0].subtitle).toBe('front_door · porch');
    expect(content.kind === 'rows' && content.rows[0].meta).toEqual(['In view', '81%', expect.any(String)]);
  });
});
