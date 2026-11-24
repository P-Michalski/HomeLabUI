import {presentBackrest} from './backrest.presenter';

const plan = {repo: 'local', lastDurationMs: 1849, lastBytesAdded: 7_535_729, nextBackupAt: 1_795_474_800_000,
  successes30Days: 3, warnings30Days: 0, failures30Days: 0, bytesAdded30Days: 7_535_729};

describe('Backrest presenter', () => {
  it('shows each plan with its result and offers a backup unless one is running', () => {
    const content = presentBackrest('plans', [
      {...plan, id: 'photos', status: 'ERROR', lastBackupAt: 1_795_460_000_000, schedule: 'every 1d'},
      {...plan, id: 'manual', status: 'NONE', lastBackupAt: null, schedule: null},
      {...plan, id: 'stack-configs', status: 'RUNNING', lastBackupAt: 1_795_455_627_907, schedule: '0 */6 * * *'},
    ]);

    expect(content.kind).toBe('rows');
    if (content.kind === 'rows') {
      expect(content.rows.map(row => row.status)).toEqual(['bad', 'idle', 'idle']);
      expect(content.rows.map(row => row.subtitle)).toEqual(['Every 1d', 'Only by hand', '0 */6 * * *']);
      expect(content.rows[0].meta?.[0]).toBe('Failed');
      expect(content.rows[0].meta?.[1]).toMatch(/^Last /);
      expect(content.rows[1].meta).toEqual(['Never ran']);
      expect(content.rows[0].actions?.[0]).toEqual(expect.objectContaining({action: 'backup', params: {plan: 'photos'}}));
      expect(content.rows[2].actions).toEqual([]);
    }
  });

  it('lists recent backups with their result, duration and size', () => {
    const content = presentBackrest('backups', [{plan: 'stack-configs', repo: 'local', at: 1_795_455_627_907, status: 'SUCCESS', durationMs: 1849, bytesAdded: 7_535_729}]);

    expect(content.kind === 'rows' && content.rows[0].meta).toEqual(['Succeeded', '2 s', '+7 MiB']);
  });

  it('sums up the instance', () => {
    const content = presentBackrest('overview', {instance: 'hl-extra', plans: 3, repos: 1, failingPlans: 1, lastBackupAt: null,
      lastStatus: 'NONE', nextBackupAt: null, protectedBytes: 0, backups30Days: 6, failures30Days: 2});

    expect(content.kind === 'tiles' && content.tiles.map(tile => tile.value)).toEqual(['3', '1', 'Never', '-', '6', '0 MiB']);
    expect(content.kind === 'tiles' && content.tiles[4].detail).toBe('2 failed');
  });
});
