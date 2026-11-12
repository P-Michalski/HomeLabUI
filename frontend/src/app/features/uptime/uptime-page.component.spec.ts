import {formatUptime, uptimeTone} from './uptime-page.component';

describe('uptime formatting', () => {
  it('colours bars by uptime', () => {
    expect(uptimeTone(null)).toBe('none');
    expect(uptimeTone(100)).toBe('good');
    expect(uptimeTone(99.5)).toBe('good');
    expect(uptimeTone(99.4)).toBe('warning');
    expect(uptimeTone(94.9)).toBe('bad');
  });

  it('never shows less than 100 % as 100 %', () => {
    expect(formatUptime(100, 'en-GB')).toBe('100 %');
    expect(formatUptime(99.9999, 'en-GB')).toBe('99.999 %');
    expect(formatUptime(99.456, 'en-GB')).toBe('99.45 %');
    expect(formatUptime(93.75, 'pl-PL')).toBe('93,7 %');
    expect(formatUptime(null, 'en-GB')).toBe('–');
  });
});
