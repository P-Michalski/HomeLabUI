import {actionsOf, proxmoxGuestActions} from './command-palette.service';
import {presentDocker} from '../../../features/integrations/docker/docker.presenter';

describe('Command palette actions', () => {
  it('collects the buttons of every row with the row it belongs to', () => {
    const content = presentDocker('containers', [
      {id: 'a', name: 'jellyfin', image: 'jellyfin/jellyfin', state: 'running', status: 'Up', health: null, project: null, ports: []},
      {id: 'b', name: 'job', image: 'busybox', state: 'exited', status: 'Exited (0)', health: null, project: null, ports: []},
    ]);
    const found = actionsOf(content);
    expect(found.map(entry => `${entry.action.label} ${entry.subject}`)).toEqual(['Restart jellyfin', 'Stop jellyfin', 'Start job']);
    expect(found[0].action.params).toEqual({id: 'a'});
  });

  it('has nothing to do for widgets without buttons', () => {
    expect(actionsOf(null)).toEqual([]);
    expect(actionsOf({kind: 'message', icon: 'pi-info', tone: 'muted', text: 'Nothing'})).toEqual([]);
  });

  it('offers reboot and shutdown for running Proxmox guests and start for stopped ones', () => {
    const guest = {type: 'qemu' as const, node: 'pve', cpuUsage: 0, memoryUsed: 0, memoryTotal: 0, uptimeSeconds: 0};
    const found = proxmoxGuestActions([
      {...guest, vmid: 100, name: 'media', status: 'running'},
      {...guest, vmid: 101, name: null, status: 'stopped'},
    ]);
    expect(found.map(entry => `${entry.action.label} ${entry.subject}`)).toEqual(['Reboot media', 'Shutdown media', 'Start 101']);
    expect(found[2].action.params).toEqual({vmid: 101, command: 'start'});
    expect(proxmoxGuestActions(null as any)).toEqual([]);
  });
});
