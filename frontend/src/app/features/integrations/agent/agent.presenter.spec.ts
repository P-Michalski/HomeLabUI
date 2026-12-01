import {presentAgent} from './agent.presenter';

const GB = 1024 ** 3;

describe('Agent presenter', () => {
  it('sums up the host in tiles, leaving out what it does not have', () => {
    const content = presentAgent('overview', {
      hostname: 'pi', os: 'Debian GNU/Linux 13', cores: 4, cpuPercent: 12.5, load: [0.5, 0.4, 0.3], memoryTotal: 4 * GB, memoryUsed: GB,
      diskPercent: 40, uptimeSeconds: 90_000, containers: null, containersRunning: null, updates: 3, securityUpdates: 1,
      rebootRequired: false, temperature: null, failedServices: 0,
    });

    expect(content.kind).toBe('tiles');
    if (content.kind === 'tiles') {
      expect(content.heading).toBe('pi');
      expect(content.tiles.map(tile => tile.label)).toEqual(['CPU', 'Memory', 'Fullest disk', 'Load', 'Uptime', 'Updates']);
      expect(content.tiles[1]).toEqual({label: 'Memory', value: '25%', detail: '1.0 GiB / 4.0 GiB'});
      expect(content.tiles[5].detail).toBe('1 security');
    }
  });

  it('offers start, stop and restart only for containers the host allows', () => {
    const content = presentAgent('containers', [
      {name: 'db', image: 'postgres', state: 'exited', status: 'Exited (137) 5 minutes ago', controllable: true},
      {name: 'job', image: 'busybox', state: 'exited', status: 'Exited (0) 1 hour ago', controllable: false},
      {name: 'web', image: 'nginx', state: 'running', status: 'Up 2 hours', controllable: true},
    ]);

    expect(content.kind).toBe('rows');
    if (content.kind === 'rows') {
      expect(content.summary).toBe('1 of 3 running');
      expect(content.rows.map(row => row.status)).toEqual(['warning', 'idle', 'good']);
      expect(content.rows[0].actions?.map(action => action.label)).toEqual(['Start']);
      expect(content.rows[0].actions?.[0].params).toEqual({command: 'start', name: 'db'});
      expect(content.rows[1].actions).toBeUndefined();
      expect(content.rows[2].actions?.map(action => action.label)).toEqual(['Restart', 'Stop']);
      expect(content.rows[2].actions?.[0].action).toBe('container');
    }
  });

  it('colours disks by how full they are', () => {
    const content = presentAgent('disks', [
      {mount: '/srv', fs: 'ext4', device: '/dev/sdb1', total: 100 * GB, used: 96 * GB, percent: 96},
      {mount: '/', fs: 'zfs', device: 'rpool', total: 100 * GB, used: 91 * GB, percent: 91},
      {mount: '/boot', fs: 'vfat', device: '/dev/sda1', total: GB, used: 0.1 * GB, percent: 10},
    ]);

    expect(content.kind === 'rows' && content.rows.map(row => row.status)).toEqual(['bad', 'warning', 'good']);
  });

  it('offers checking for updates and rebooting when the host allows them', () => {
    const content = presentAgent('updates', {count: 2, security: 0, checkedAt: 1_800_000_000, packages: ['curl', 'openssl'],
      rebootRequired: true, canRefresh: true, canReboot: false});

    expect(content.kind).toBe('tiles');
    if (content.kind === 'tiles') {
      expect(content.actions?.map(action => action.action)).toEqual(['refresh-updates']);
      expect(content.tiles[2]).toEqual({label: 'Reboot needed', value: 'Yes'});
    }
  });

  it('shows ZFS pools with their errors and fill level', () => {
    const content = presentAgent('zfs', [
      {name: 'rpool', health: 'DEGRADED', size: 100 * GB, allocated: 10 * GB, capacity: 10, readErrors: 42, writeErrors: 59, checksumErrors: 0,
        problems: ['ssd DEGRADED 42 59 0'], scan: 'scrub', scanEnd: 1_800_000_000, scanRunning: false},
      {name: 'tank', health: 'ONLINE', size: 100 * GB, allocated: 85 * GB, capacity: 85, readErrors: 0, writeErrors: 0, checksumErrors: 0,
        problems: [], scan: null, scanEnd: null, scanRunning: false},
    ]);

    expect(content.kind === 'rows' && content.rows.map(row => row.status)).toEqual(['bad', 'warning']);
    if (content.kind === 'rows') {
      expect(content.rows[0].meta).toContain('42/59/0 errors');
      expect(content.rows[0].tooltip).toMatch(/^Last scrub /);
    }
  });

  it('lists what is wrong with each disk, one item each so each is translated', () => {
    const content = presentAgent('disk-health', [
      {device: '/dev/sda', model: 'SSD', serial: 'X1', status: 'warning', issues: ['8 reallocated sectors', '1 pending sectors'], temperature: 40, powerOnHours: 48},
      {device: '/dev/sdb', model: 'HDD', serial: null, status: 'good', issues: [], temperature: null, powerOnHours: null},
    ]);

    expect(content.kind === 'rows' && content.rows.map(row => row.meta)).toEqual([['8 reallocated sectors', '1 pending sectors', '40 °C'], ['Healthy']]);
  });

  it('sums up the Proxmox node, or says the host is none', () => {
    const content = presentAgent('proxmox', {version: '9.2.21', kernel: '7.0.14-25-pve', cluster: 'Test-Cluster', quorate: true,
      services: [{name: 'pveproxy', failed: false}, {name: 'pvestatd', failed: true}],
      nodes: [{name: 'eredin', online: true}, {name: 'dettlaff', online: false}]});

    expect(content.kind === 'tiles' && content.tiles.map(tile => [tile.label, tile.value, tile.detail])).toEqual([
      ['Version', '9.2.21', '7.0.14-25-pve'], ['Services running', '1 / 2', 'pvestatd'], ['Quorum', 'Yes', 'Test-Cluster'], ['Nodes online', '1 / 2', 'dettlaff']]);
    expect(presentAgent('proxmox', {version: null, services: [], nodes: []}).kind).toBe('message');
  });

  it('lists the inventory as label and value', () => {
    const content = presentAgent('inventory', {vendor: 'Dell Inc.', product: 'OptiPlex 3090', board: 'Dell Inc. 0MV368', cpu: 'i5-10500', cores: 12,
      memory: 16 * GB, bios: 'Dell Inc. 2.28.0', biosDate: '11/30/2025', system: 'Debian GNU/Linux 13 (trixie)', kernel: '7.0.14-25-pve', arch: 'amd64',
      virtualization: 'none', disks: [{name: 'nvme0n1', size: 480 * GB, model: 'CT480E100SSD8', rotational: false, transport: 'nvme'}],
      interfaces: [{name: 'nic0', mac: 'b0:4f:13:15:b0:0f', speedMbs: 1000}], packages: 743, packageManager: 'dpkg'});

    expect(content.kind === 'rows' && content.rows.map(row => [row.subtitle, row.title])).toEqual([
      ['Hardware', 'Dell Inc. OptiPlex 3090'], ['Processor', 'i5-10500'], ['Memory', '16.0 GiB'], ['BIOS', 'Dell Inc. 2.28.0'],
      ['System', 'Debian GNU/Linux 13 (trixie)'], ['Disk', 'CT480E100SSD8'], ['Network card', 'nic0'], ['Packages', '743']]);
    if (content.kind === 'rows') expect(content.rows[5].meta).toEqual(['480.0 GiB', 'NVMe', 'nvme0n1']);
    expect(presentAgent('inventory', {pending: true}).kind).toBe('message');
  });

  it('shows vulnerable packages worst first, and says when there are none', () => {
    const content = presentAgent('vulnerabilities', {supported: true, ecosystem: 'Debian:13', unfixed: 4, packages: [
      {source: 'curl', version: '8.14.1-2', fixed: '8.14.1-2+deb13u3', severity: 'CRITICAL',
        findings: [{cve: 'CVE-2025-1', score: 9.8, summary: 'Overflow.'}, {cve: 'CVE-2025-2', score: 5}]},
      {source: 'zlib', version: '1.3', fixed: '1.3+deb13u1', severity: 'UNKNOWN', findings: [{cve: 'CVE-2025-3', score: null, summary: ''}]},
    ]});

    expect(content.kind).toBe('rows');
    if (content.kind === 'rows') {
      expect(content.summary).toBe('2 packages to update');
      expect(content.rows[0]).toEqual({title: 'curl', subtitle: '8.14.1-2 → 8.14.1-2+deb13u3', status: 'bad',
        meta: ['CVE-2025-1 · 9.8', '2 CVEs'], tooltip: 'Overflow.'});
      expect(content.rows[1].meta).toEqual(['CVE-2025-3']);
    }
    expect(presentAgent('vulnerabilities', {supported: true, packages: [], unfixed: 3}).kind).toBe('message');
    expect(presentAgent('vulnerabilities', {supported: false, ecosystem: 'Alpine Linux'}).kind).toBe('message');
  });

  it('says so when the host has no package manager it knows', () => {
    const content = presentAgent('updates', {count: null, security: null, checkedAt: null, packages: [], rebootRequired: false, canRefresh: false, canReboot: true});

    expect(content.kind).toBe('message');
    expect(content.kind === 'message' && content.actions?.map(action => action.action)).toEqual(['reboot']);
  });
});
