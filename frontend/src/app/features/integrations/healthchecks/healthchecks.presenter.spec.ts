import {presentHealthchecks} from './healthchecks.presenter';

const base = {description: null, tags: [], running: false, lastPing: 1_794_696_011, nextPing: null, period: 86_400, schedule: null,
  timeZone: null, grace: 3600, pings: 3};

describe('Healthchecks presenter', () => {
  it('marks late and down checks and offers pause or resume only with a full API key', () => {
    const content = presentHealthchecks('checks', [
      {...base, id: 'a', name: 'Backup', status: 'down', canControl: true},
      {...base, id: 'b', name: 'Scrub', status: 'grace', canControl: false},
      {...base, id: 'c', name: 'Old job', status: 'paused', canControl: true, schedule: '0 3 * * *', timeZone: 'Europe/Warsaw'},
    ]);

    expect(content.kind).toBe('rows');
    if (content.kind === 'rows') {
      expect(content.rows.map(row => row.status)).toEqual(['bad', 'warning', 'idle']);
      expect(content.rows[0].subtitle).toBe('Every 1d 0h');
      expect(content.rows[0].actions?.[0]).toEqual(expect.objectContaining({action: "pause", params: {id: "a"}}));
      expect(content.rows[1].actions).toEqual([]);
      expect(content.rows[2].actions?.[0].action).toBe('resume');
      expect(content.rows[2].subtitle).toBe('0 3 * * * (Europe/Warsaw)');
    }
  });

  it('counts the states', () => {
    const content = presentHealthchecks('overview', {checks: 5, up: 2, late: 1, down: 1, paused: 1, waiting: 0, running: 0});

    expect(content.kind === 'tiles' && content.tiles.map(tile => tile.value)).toEqual(['2/5', '1', '1', '1']);
  });
});

