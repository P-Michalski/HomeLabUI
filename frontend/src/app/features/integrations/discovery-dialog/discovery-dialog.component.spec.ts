import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {provideHttpClientTesting} from '@angular/common/http/testing';
import {TranslateModule} from '@ngx-translate/core';
import {DiscoveryDialogComponent} from './discovery-dialog.component';
import {FoundService, NetworkScan} from '../../../core/services/integrations/discovery.service';
import {IntegrationType} from '../../../core/models/integrations/integration.model';

describe('DiscoveryDialogComponent', () => {
  const found = (url: string, type: IntegrationType | null, existing: string | null = null): FoundService =>
    ({host: '192.168.1.5', port: 80, url, type, product: type, title: '', existingIntegration: existing});

  function create(scanFound: FoundService[]) {
    TestBed.configureTestingModule({
      imports: [DiscoveryDialogComponent, TranslateModule.forRoot()],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(DiscoveryDialogComponent);
    fixture.componentRef.setInput('typeLabel', (type: string) => type);
    const scan: NetworkScan = {
      id: '1', target: '192.168.1.5', status: 'DONE', hostsTotal: 1, hostsDone: 1, hostsAlive: 1, found: scanFound,
      startedAt: '', finishedAt: '',
    };
    fixture.componentInstance.scan.set(scan);
    return fixture.componentInstance;
  }

  it('lists new services first and keeps unknown pages apart', () => {
    const dialog = create([
      found('http://a:3000', IntegrationType.GRAFANA, 'Grafana'),
      found('http://a:8096', IntegrationType.JELLYFIN),
      found('http://a:80', null),
    ]);

    expect(dialog.recognised().map(item => item.url)).toEqual(['http://a:8096', 'http://a:3000']);
    expect(dialog.other().map(item => item.url)).toEqual(['http://a:80']);
    expect(dialog.newCount()).toBe(1);
  });

  it('marks a service added once its integration is saved', () => {
    const dialog = create([found('http://a:8096', IntegrationType.JELLYFIN)]);

    dialog.markAdded('http://a:8096', 'Jellyfin');

    expect(dialog.recognised()[0].existingIntegration).toBe('Jellyfin');
    expect(dialog.newCount()).toBe(0);
  });
});
