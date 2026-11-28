import {Component, computed, DestroyRef, inject, input, model, output, signal} from '@angular/core';
import {HttpErrorResponse} from '@angular/common/http';
import {TranslatePipe} from '@ngx-translate/core';
import {ButtonModule} from 'primeng/button';
import {DialogModule} from 'primeng/dialog';
import {Subscription, switchMap, timer} from 'rxjs';
import {DiscoveryService, FoundService, NetworkScan} from '../../../core/services/integrations/discovery.service';

const POLL_MS = 1500;

/**
 * Finds services in the homelab's network: the administrator picks a network (suggested from the server's and the
 * integrations' addresses), the server scans it in the background, and every recognised service can be added as an
 * integration with its type and address already filled in.
 */
@Component({
  selector: 'app-discovery-dialog',
  standalone: true,
  imports: [TranslatePipe, ButtonModule, DialogModule],
  templateUrl: './discovery-dialog.component.html',
})
export class DiscoveryDialogComponent {
  visible = model(false);
  /** The display name of an integration type. */
  typeLabel = input.required<(type: string) => string>();
  add = output<FoundService>();

  private api = inject(DiscoveryService);
  private polling?: Subscription;

  target = signal('');
  extraPorts = signal('');
  networks = signal<string[]>([]);
  scan = signal<NetworkScan | null>(null);
  error = signal<string | null>(null);
  showOther = signal(false);

  readonly running = computed(() => this.scan()?.status === 'RUNNING');
  readonly progress = computed(() => {
    const scan = this.scan();
    return scan && scan.hostsTotal ? Math.round(scan.hostsDone / scan.hostsTotal * 100) : 0;
  });
  /** New services first: they are what the scan is for. */
  readonly recognised = computed(() => (this.scan()?.found ?? []).filter(item => item.type)
    .sort((a, b) => Number(!!a.existingIntegration) - Number(!!b.existingIntegration)));
  readonly other = computed(() => (this.scan()?.found ?? []).filter(item => !item.type));
  readonly newCount = computed(() => this.recognised().filter(item => !item.existingIntegration).length);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.polling?.unsubscribe());
  }

  onShow() {
    this.error.set(null);
    this.api.networks().subscribe({
      next: networks => {
        this.networks.set(networks);
        if (!this.target() && networks.length) this.target.set(networks[0]);
      },
      error: () => undefined,
    });
  }

  start() {
    this.error.set(null);
    const ports = this.extraPorts().split(/[\s,;]+/).filter(Boolean).map(Number);
    if (ports.some(port => !Number.isInteger(port) || port < 1 || port > 65535)) {
      this.error.set('APP.DISCOVERY.BAD_PORTS');
      return;
    }
    this.api.start(this.target().trim(), ports).subscribe({
      next: scan => {
        this.scan.set(scan);
        this.showOther.set(false);
        this.poll(scan.id);
      },
      error: error => this.error.set(this.messageOf(error)),
    });
  }

  stop() {
    const scan = this.scan();
    if (!scan) return;
    this.api.cancel(scan.id).subscribe({next: view => this.scan.set(view), error: () => undefined});
  }

  private poll(id: string) {
    this.polling?.unsubscribe();
    this.polling = timer(POLL_MS, POLL_MS).pipe(switchMap(() => this.api.get(id))).subscribe({
      next: view => {
        this.scan.set(view);
        if (view.status !== 'RUNNING') this.polling?.unsubscribe();
      },
      error: () => this.polling?.unsubscribe(),
    });
  }

  label(item: FoundService): string {
    return item.type ? this.typeLabel()(item.type) : item.title || `HTTP ${item.port}`;
  }

  /** Marks a found service as added once its integration is saved. */
  markAdded(url: string, name: string) {
    const scan = this.scan();
    if (!scan) return;
    this.scan.set({...scan, found: scan.found.map(item => item.url === url ? {...item, existingIntegration: name} : item)});
  }

  /** Stops watching when the window closes; the scan itself finishes on the server. */
  onHide() {
    this.polling?.unsubscribe();
  }

  private messageOf(error: unknown): string {
    if (error instanceof HttpErrorResponse && error.status === 400) {
      const message = (error.error as {message?: string} | null)?.message ?? '';
      if (message.startsWith('Only private networks')) return 'APP.DISCOVERY.ERR_PRIVATE';
      if (message.startsWith('Use at most') || message.startsWith('Use a network')) return 'APP.DISCOVERY.ERR_TOO_BIG';
      if (message.startsWith('A scan is already running')) return 'APP.DISCOVERY.ERR_RUNNING';
      if (message.startsWith('Enter an address') || message.startsWith('Not an IPv4') || message.startsWith('The range')) return 'APP.DISCOVERY.ERR_TARGET';
      return message || 'COMMON.ERRORS.GENERIC_ERROR';
    }
    return 'COMMON.ERRORS.GENERIC_ERROR';
  }
}
