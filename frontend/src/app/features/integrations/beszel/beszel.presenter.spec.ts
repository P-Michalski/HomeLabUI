import {presentBeszel} from './beszel.presenter';

describe('Beszel presenter', () => {
  it('shows machines with their use, and only the state of those that do not answer', () => {
    const content = presentBeszel('systems', [
      {id: 'c', name: 'backup-box', host: '192.168.1.50', status: 'down', cpu: null, memory: null, disk: null, uptimeSeconds: null,
        load: [], agentVersion: null, outdatedAgent: false},
      {id: 'b', name: 'hl-ai-net', host: '192.168.1.166', status: 'up', cpu: 3.2, memory: 70.9, disk: 29.4, uptimeSeconds: 90_000,
        load: [0.2, 0.3, 0.5], agentVersion: '0.18.0', outdatedAgent: true},
    ]);

    expect(content.kind).toBe('rows');
    if (content.kind === 'rows') {
      expect(content.summary).toBe('1 of 2 up');
      expect(content.rows[0]).toEqual(expect.objectContaining({status: 'bad', meta: ['Down']}));
      expect(content.rows[1].meta).toEqual(['CPU 3.2%', 'RAM 71%', 'Disk 29%', 'Agent update']);
      expect(content.rows[1].barPercent).toBe(70.9);
      expect(content.rows[1].tooltip).toContain('Agent 0.18.0');
    }
  });

  it('marks firing alerts with their threshold', () => {
    const content = presentBeszel('alerts', [
      {system: 'hl-ai-net', name: 'Memory', value: 60, minutes: 1, triggered: true},
      {system: 'hl-tools', name: 'Temperature', value: 70.5, minutes: 10, triggered: false},
    ]);

    expect(content.kind === 'rows' && content.summary).toBe('1 of 2 firing');
    if (content.kind === 'rows') {
      expect(content.rows[0].meta).toEqual(['Firing', '> 60%']);
      expect(content.rows[1].meta).toEqual(['OK', '> 70.5 °C', 'For 10 min']);
    }
  });

  it('sums up the hub', () => {
    const content = presentBeszel('overview', {systems: 4, up: 4, down: 0, paused: 0, pending: 0, averageCpu: 10.2,
      highestMemory: 70.9, highestMemorySystem: 'hl-ai-net', alertsTriggered: 2, hubVersion: '0.21.2'});

    expect(content.kind === 'tiles' && content.tiles.map(tile => tile.value)).toEqual(['4/4', '0', '10%', '71%', '2', '0.21.2']);
  });
});
