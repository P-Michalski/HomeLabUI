import {presentPbs} from './pbs.presenter';

describe('Proxmox Backup Server presenter', () => {
  it('shows datastores with a usage bar and their task buttons', () => {
    const content = presentPbs('datastores', [{name: 'lab', total: 100, used: 95, available: 5, error: null, lastGarbageCollection: 1794657251}]);

    expect(content.kind).toBe('rows');
    if (content.kind === 'rows') {
      expect(content.rows[0].status).toBe('warning');
      expect(content.rows[0].barPercent).toBe(95);
      expect(content.rows[0].actions?.map(action => action.action)).toEqual(['gc', 'verify']);
      expect(content.rows[0].actions?.[0].params).toEqual({datastore: 'lab'});
    }
  });

  it('marks groups without a backup for a week and failed tasks', () => {
    const now = Math.floor(Date.now() / 1000);
    const groups = presentPbs('groups', [{datastore: 'lab', type: 'host', id: 'old', snapshots: 3, lastBackup: now - 8 * 86_400}]);
    const tasks = presentPbs('tasks', [
      {type: 'backup', target: 'lab:host/web', status: 'connection error', started: now},
      {type: 'garbage_collection', target: 'lab', status: 'OK', started: now},
      {type: 'verify', target: 'lab', status: null, started: now},
    ]);

    expect(groups.kind === 'rows' && groups.rows[0].status).toBe('warning');
    if (tasks.kind === 'rows') {
      expect(tasks.rows.map(row => row.status)).toEqual(['bad', 'good', 'warning']);
      expect(tasks.rows[1].title).toBe('Garbage collection');
      expect(tasks.rows[2].meta?.[0]).toBe('Running');
    }
  });
});
