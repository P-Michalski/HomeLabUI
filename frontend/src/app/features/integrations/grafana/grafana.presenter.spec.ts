import {presentGrafana} from './grafana.presenter';

describe('Grafana presenter', () => {
  it('colours firing rules by their severity', () => {
    const content = presentGrafana('alerts', [
      {name: 'UPS on battery', folder: 'Power', state: 'firing', severity: 'critical', summary: null, activeSince: 1_794_699_794},
      {name: 'Lab test alert', folder: 'Lab', state: 'firing', severity: 'warning', summary: 'Always fires', activeSince: 1_794_699_790},
      {name: 'Disk almost full', folder: 'Lab', state: 'inactive', severity: null, summary: null, activeSince: null},
    ]);

    expect(content.kind).toBe('rows');
    if (content.kind === 'rows') {
      expect(content.rows.map(row => row.status)).toEqual(['bad', 'warning', 'good']);
      expect(content.summary).toBe('2 of 3 firing');
      expect(content.rows[1].subtitle).toBe('Lab · Always fires');
    }
  });

  it('shows the update Grafana found and how many datasources work', () => {
    const content = presentGrafana('overview', {version: '13.0.2', latestVersion: '13.3.1', updateAvailable: true, dashboards: 2,
      datasources: 2, datasourcesFailing: 1, alertsFiring: 1, alertsPending: 0});

    expect(content.kind === 'tiles' && content.heading).toBe('Grafana 13.0.2 · Update to 13.3.1');
    expect(content.kind === 'tiles' && content.tiles[2].value).toBe('1/2');
  });

  it('tells a datasource without a health check from a broken one', () => {
    const content = presentGrafana('datasources', [
      {name: 'Old Loki', type: 'Loki', isDefault: false, healthy: false, message: 'connection refused'},
      {name: 'TestData', type: 'TestData', isDefault: false, healthy: null, message: null},
    ]);

    expect(content.kind === 'rows' && content.rows.map(row => row.status)).toEqual(['bad', 'idle']);
    expect(content.kind === 'rows' && content.rows[0].tooltip).toBe('connection refused');
  });
});
