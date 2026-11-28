import {presentNut, upsState} from './nut.presenter';

const lab = {name: 'labups', description: 'Lab UPS', manufacturer: 'APC', model: 'Smart-UPS 1500', status: ['OB', 'DISCHRG'],
  charge: 86, runtime: 1560, load: 25, inputVoltage: 0, outputVoltage: 230, batteryVoltage: 25.2, temperature: 31.5, nominalPower: 1000,
  testResult: 'Done and passed'};

describe('NUT presenter', () => {
  it('orders the flags by importance and takes the worst state', () => {
    expect(upsState(['OL', 'RB'])).toEqual({status: 'warning', labels: ['Replace battery', 'On mains']});
    expect(upsState(['OB', 'LB', 'DISCHRG']).status).toBe('bad');
    expect(upsState(['WAIT'])).toEqual({status: 'idle', labels: ['Unknown state']});
  });

  it('lists each UPS with its battery, runtime and load', () => {
    const content = presentNut('list', [lab]);

    expect(content.kind).toBe('rows');
    if (content.kind === 'rows') {
      expect(content.rows[0].status).toBe('warning');
      expect(content.rows[0].meta).toEqual(['On battery', '86% battery', '26m left', '25% load']);
      expect(content.rows[0].barPercent).toBe(86);
    }
  });

  it('shows the chosen UPS with its power draw in watts', () => {
    const content = presentNut('ups', {ups: lab, variables: []});

    expect(content.kind).toBe('tiles');
    if (content.kind === 'tiles') {
      expect(content.tiles.find(tile => tile.label === 'Load')).toEqual({label: 'Load', value: '25%', detail: '250 W'});
      expect(content.tiles.find(tile => tile.label === 'Input')?.value).toBe('0 V');
      expect(content.heading).toBe('On battery · Discharging · Self-test: Done and passed');
    }
  });
});
