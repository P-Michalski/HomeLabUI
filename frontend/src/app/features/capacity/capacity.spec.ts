import {bytes, daysKey} from './capacity';

describe('capacity', () => {
  it('writes sizes in decimal units', () => {
    expect(bytes(1_800_000_000_000, 'en-GB')).toBe('1.8 TB');
    expect(bytes(512, 'en-GB')).toBe('512 B');
    expect(bytes(-2_500_000_000, 'en-GB')).toBe('−2.5 GB');
  });

  it('writes the time left in days, months or years', () => {
    expect(daysKey(0.4)).toEqual({key: 'APP.CAPACITY.TODAY', count: 0});
    expect(daysKey(12.6)).toEqual({key: 'APP.CAPACITY.IN_DAYS', count: 13});
    expect(daysKey(120)).toEqual({key: 'APP.CAPACITY.IN_MONTHS', count: 4});
    expect(daysKey(3650)).toEqual({key: 'APP.CAPACITY.IN_YEARS', count: 10});
  });
});
