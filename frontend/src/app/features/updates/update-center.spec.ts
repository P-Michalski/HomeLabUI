import {filterReport, safeNotesUrl, Update, UpdateReport, upToDate} from './update-center';

function update(key: string, extra: Partial<Update> = {}): Update {
  return {key, kind: 'CONTAINER', target: key, current: '1.0', available: '1.1', important: false, notesUrl: null, installable: false, detail: null, ...extra};
}

const report: UpdateReport = {
  generatedAt: '2026-11-15T10:00:00Z', total: 3, important: 1, installable: 1,
  integrations: [
    {integrationId: 'a', name: "What's Up Docker", type: 'WHATS_UP_DOCKER', state: 'CHECKED', message: null, canInstall: true,
      updates: [update('jellyfin'), update('postgres', {important: true, available: '17.0'})]},
    {integrationId: 'b', name: 'Home Assistant', type: 'HOME_ASSISTANT', state: 'CHECKED', message: null, canInstall: true,
      updates: [update('Home Assistant Core', {kind: 'APP', installable: true})]},
    {integrationId: 'c', name: 'Pi-hole', type: 'PIHOLE', state: 'FAILED', message: 'Cannot reach Pi-hole.', canInstall: true, updates: []},
    {integrationId: 'd', name: 'Portainer', type: 'PORTAINER', state: 'CHECKED', message: null, canInstall: true, updates: []},
  ],
};

describe('update center', () => {
  it('keeps failed integrations visible until a filter is used', () => {
    expect(filterReport(report, {text: '', kind: 'ALL', onlyImportant: false}).map(i => i.integrationId)).toEqual(['a', 'b', 'c']);
    expect(filterReport(report, {text: 'postgres', kind: 'ALL', onlyImportant: false}).map(i => i.integrationId)).toEqual(['a']);
  });

  it('filters by kind and importance', () => {
    expect(filterReport(report, {text: '', kind: 'APP', onlyImportant: false})[0].updates.map(u => u.key)).toEqual(['Home Assistant Core']);
    expect(filterReport(report, {text: '', kind: 'ALL', onlyImportant: true})[0].updates.map(u => u.key)).toEqual(['postgres']);
  });

  it('lists integrations with nothing pending and links only web addresses', () => {
    expect(upToDate(report).map(i => i.name)).toEqual(['Portainer']);
    expect(safeNotesUrl('https://github.com/immich-app/immich/releases')).toBe('https://github.com/immich-app/immich/releases');
    expect(safeNotesUrl('javascript:alert(1)')).toBeNull();
  });
});
