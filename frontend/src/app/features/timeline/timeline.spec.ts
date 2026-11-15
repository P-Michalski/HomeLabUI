import {buckets, byDay, foldFlapping, search, TimelineEvent} from './timeline';

function event(id: string, time: string, tone: TimelineEvent['tone'], extra: Partial<TimelineEvent> = {}): TimelineEvent {
  return {id, time, kind: 'PROBLEM_STARTED', tone, title: id, detail: null, integrationId: null, integrationName: null, actor: null, ...extra};
}

describe('timeline', () => {
  it('counts events per bucket and keeps the worst tone', () => {
    const from = Date.parse('2026-11-15T10:00:00Z');
    const result = buckets([event('a', '2026-11-15T10:10:00Z', 'info'), event('b', '2026-11-15T10:20:00Z', 'bad'),
      event('c', '2026-11-15T11:50:00Z', 'good')], from, from + 2 * 3_600_000, 4);

    expect(result.map(bucket => bucket.count)).toEqual([2, 0, 0, 1]);
    expect(result.map(bucket => bucket.tone)).toEqual(['bad', null, null, 'good']);
  });

  it('folds a problem that keeps coming back into one row', () => {
    const flap = (id: string, time: string, kind: TimelineEvent['kind']) => event(id, time, 'bad', {kind, title: 'Not responding', integrationId: 'pihole'});
    const rows = foldFlapping([flap('1', '2026-11-15T14:14:00Z', 'PROBLEM_STARTED'), event('login', '2026-11-15T14:13:00Z', 'info', {kind: 'SIGN_IN'}),
      flap('2', '2026-11-15T14:12:00Z', 'PROBLEM_ENDED'), flap('3', '2026-11-15T14:08:00Z', 'PROBLEM_STARTED'), flap('4', '2026-11-15T14:07:00Z', 'PROBLEM_ENDED')]);

    expect(rows.length).toBe(2);
    expect('flap' in rows[0] && rows[0].flap.events.length).toBe(4);
    expect('event' in rows[1] && rows[1].event.id).toBe('login');
  });

  it('groups by day in order and searches every field', () => {
    const events = [event('late', '2026-11-15T21:00:00Z', 'bad', {integrationName: 'Portainer'}),
      event('early', '2026-11-14T08:00:00Z', 'good', {actor: 'admin'})];

    expect(byDay(events, 'en-GB').map(group => group.events.length)).toEqual([1, 1]);
    expect(search(events, 'portainer', e => e.title).map(e => e.id)).toEqual(['late']);
    expect(search(events, 'ADMIN early', e => e.title).map(e => e.id)).toEqual(['early']);
  });
});
