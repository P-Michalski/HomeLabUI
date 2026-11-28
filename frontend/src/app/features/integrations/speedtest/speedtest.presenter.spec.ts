import {formatBits, presentSpeedtest} from './speedtest.presenter';
import {presentScrutiny} from '../scrutiny/scrutiny.presenter';

describe('Speedtest Tracker and Scrutiny presenters', () => {
  it('formats speeds in megabits, and gigabits above one', () => {
    expect(formatBits(938_792_144)).toBe('939 Mb/s');
    expect(formatBits(1_200_000_000)).toBe('1.20 Gb/s');
    expect(formatBits(null)).toBe('-');
  });

  it('shows the latest test as tiles with the unit under the number and a run button', () => {
    const content = presentSpeedtest('latest', {status: 'completed', downloadBits: 938_792_144, uploadBits: 391_736_496, ping: 2.017, jitter: 0.18, packetLoss: 0, time: 1794654665});

    expect(content.kind).toBe('tiles');
    if (content.kind === 'tiles') {
      expect(content.tiles[0]).toEqual({label: 'Download', value: '939', detail: 'Mb/s'});
      expect(content.actions?.[0].action).toBe('run');
    }
  });

  it('shows a failed test as an error', () => {
    const content = presentSpeedtest('latest', {status: 'failed', time: 1794654665});

    expect(content.kind === 'message' && content.tone).toBe('bad');
  });

  it('lists failing disks with their reason', () => {
    const content = presentScrutiny('disks', [
      {host: 'nas', device: 'sdb', model: 'WD Red', status: 1, temperature: 40, capacity: 0},
      {host: 'eredin', device: 'sda', model: 'SanDisk', status: 0, temperature: 33, capacity: 0},
    ]);

    expect(content.kind).toBe('rows');
    if (content.kind === 'rows') {
      expect(content.summary).toBe('1 of 2 healthy');
      expect(content.rows[0].status).toBe('bad');
      expect(content.rows[0].meta).toEqual(['Failed SMART', '40 °C']);
    }
  });
});
