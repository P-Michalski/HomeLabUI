import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {Problem, ProblemsService} from './problems.service';

function problem(id: number, severity: 'bad' | 'warning', acknowledged = false): Problem {
  return {
    id, integrationId: 'i', integrationName: 'Kuma', source: 'UPTIME_KUMA_PROBLEMS', severity, title: `Problem ${id}`, detail: null,
    firstSeen: '2026-11-12T10:00:00Z', lastSeen: '2026-11-12T10:00:00Z', acknowledgedAt: acknowledged ? '2026-11-12T10:01:00Z' : null, resolvedAt: null,
  };
}

describe('ProblemsService', () => {
  let service: ProblemsService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({providers: [provideHttpClient(), provideHttpClientTesting()]});
    service = TestBed.inject(ProblemsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => service.stop());

  it('reads the open problems kept by the backend and splits new from accepted ones', () => {
    service.start();
    http.expectOne('/api/problems/open').flush([problem(1, 'warning'), problem(2, 'bad'), problem(3, 'bad', true)]);

    expect(service.checked()).toBe(true);
    expect(service.active().map(p => p.id)).toEqual([2, 1]);
    expect(service.acknowledged().map(p => p.id)).toEqual([3]);
    expect(service.count()).toBe(2);
    expect(service.badCount()).toBe(1);
  });

  it('asks the backend to check now when refreshed', () => {
    service.start();
    http.expectOne('/api/problems/open').flush([]);
    service.refresh();
    expect(service.checking()).toBe(true);
    http.expectOne(request => request.method === 'POST' && request.url === '/api/problems/check').flush([problem(4, 'bad')]);
    expect(service.checking()).toBe(false);
    expect(service.count()).toBe(1);
  });

  it('keeps the last known list when the backend is unavailable', () => {
    service.start();
    http.expectOne('/api/problems/open').flush([problem(1, 'bad')]);
    service.refresh();
    http.expectOne('/api/problems/check').flush('down', {status: 502, statusText: 'Bad Gateway'});
    expect(service.count()).toBe(1);
  });
});
