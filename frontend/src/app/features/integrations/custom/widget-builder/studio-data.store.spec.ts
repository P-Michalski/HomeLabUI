import {TestBed} from '@angular/core/testing';
import {TranslateService} from '@ngx-translate/core';
import {of, throwError} from 'rxjs';

import {StudioDataStore} from './studio-data.store';
import {CustomRequestResult, WidgetDataService} from '../../../../core/services/integrations/widget-data.service';

describe('StudioDataStore', () => {
  let answer: () => ReturnType<WidgetDataService['testCustomRequest']>;
  let sent: Array<{method: string; endpoint: string; body: unknown}>;
  let store: StudioDataStore;

  const ok = (data: unknown): CustomRequestResult => ({ok: true, status: 200, durationMs: 12, data, error: null, contentType: 'application/json', truncated: false});

  beforeEach(() => {
    sent = [];
    answer = () => of(ok({}));
    TestBed.configureTestingModule({
      providers: [
        StudioDataStore,
        {provide: TranslateService, useValue: {instant: (key: string) => key}},
        {
          provide: WidgetDataService,
          useValue: {
            testCustomRequest: (_id: string, method: string, endpoint: string, body: unknown) => {
              sent.push({method, endpoint, body});
              return answer();
            }
          }
        }
      ]
    });
    store = TestBed.inject(StudioDataStore);
    store.integrationId.set('integration-1');
  });

  it('gives every source its own data, after its operations', () => {
    const second = store.add()!;
    store.setSample('main', {cpu: 40}, 'manual');
    store.setSample(second, {disks: [{name: 'sda', used: 90}, {name: 'sdb', used: 10}]}, 'manual');
    store.sources()[1].steps = [{id: 's1', kind: 'pick', path: 'disks'}, {id: 's2', kind: 'filter', condition: {path: 'used', op: 'gt', value: '50'}}];
    store.touch();

    expect(store.dataOf(undefined)).toEqual({cpu: 40});
    expect(store.dataOf(second)).toEqual([{name: 'sda', used: 90}]);
    // An element of a source that is gone reads the main one.
    expect(store.dataOf('gone')).toEqual({cpu: 40});
  });

  it('keeps a real answer as the sample and logs the request', async () => {
    answer = () => of(ok({status: 'up'}));
    store.sources()[0].endpoint = '/api/health';

    const result = await store.testSource('main');

    expect(result?.ok).toBe(true);
    expect(sent).toEqual([{method: 'GET', endpoint: '/api/health', body: null}]);
    expect(store.activeData()).toEqual({status: 'up'});
    expect(store.activeKind()).toBe('live');
    expect(store.log()[0]).toEqual(expect.objectContaining({kind: 'source', method: 'GET', endpoint: '/api/health', ok: true, status: 200}));
  });

  it('sends the body of a POST source', async () => {
    store.sources()[0].method = 'POST';
    store.sources()[0].body = {query: 'up'};
    await store.testSource('main');
    expect(sent[0]).toEqual({method: 'POST', endpoint: '/', body: {query: 'up'}});
  });

  it('keeps the old sample when the request fails, and shows the error', async () => {
    store.setSample('main', {cpu: 1}, 'manual');
    answer = () => of({ok: false, status: 500, durationMs: 3, data: 'disk full', error: 'HTTP 500: disk full', contentType: 'text/plain', truncated: false});

    await store.testSource('main');

    expect(store.activeData()).toEqual({cpu: 1});
    expect(store.errorOf(undefined)).toBe('HTTP 500: disk full');
    expect(store.log()[0].ok).toBe(false);
  });

  it('turns a refused call into a failed result', async () => {
    answer = () => throwError(() => ({status: 403, error: {message: 'Not allowed'}}));
    const result = await store.send('action', 'Restart', 'POST', '/restart', {});
    expect(result).toEqual(expect.objectContaining({ok: false, status: 403, error: 'Not allowed'}));
    expect(store.log()[0].name).toBe('Restart');
  });

  it('allows at most six sources and always keeps one', () => {
    for (let i = 0; i < 10; i++) store.add();
    expect(store.sources().length).toBe(6);
    for (const source of store.sources().slice()) store.remove(source.id);
    expect(store.sources().length).toBe(1);
  });
});
