import {summarize} from './backup.service';

describe('backup summary', () => {
  it('reads what a backup holds', () => {
    const summary = summarize(JSON.stringify({
      format: 'homelab-ui-backup', version: 1, createdAt: '2026-11-23T20:00:00+01:00', createdBy: 'admin',
      secrets: {included: true}, integrations: [{}, {}], dashboards: [{}], users: [],
    }));

    expect(summary).toEqual(expect.objectContaining({createdBy: 'admin', secrets: true}));
    expect(summary?.counts['integrations']).toBe(2);
    expect(summary?.counts['dashboards']).toBe(1);
    expect(summary?.counts['plugins']).toBe(0);
  });

  it('knows a file that is not a backup', () => {
    expect(summarize('{"format": "homelab-ui-dashboard"}')).toBeNull();
    expect(summarize('not json')).toBeNull();
  });
});
