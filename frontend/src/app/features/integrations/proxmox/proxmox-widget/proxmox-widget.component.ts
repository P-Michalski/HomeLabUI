import {Component, computed, DestroyRef, inject, input, OnInit, signal} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {filter, interval, timer} from 'rxjs';
import {formatBytes, formatDuration, formatPercent} from '../../shared/format';
import {WidgetDataService} from '../../../../core/services/integrations/widget-data.service';
import {LiveService} from '../../../../core/services/live/live.service';
import {
  ProxmoxClusterOverview,
  ProxmoxGuest,
  ProxmoxNode,
  ProxmoxNodeDetails,
  ProxmoxStorage,
  ProxmoxTask
} from '../../../../core/models/integrations/proxmox/proxmox.model';

export type ProxmoxView = 'overview' | 'nodes' | 'guests' | 'storage' | 'tasks' | 'node-details';

const REFRESH_INTERVAL_MS = 30_000;

type PowerCommand = 'start' | 'shutdown' | 'stop' | 'reboot';

const POWER_LABELS: Record<PowerCommand, string> = {
  start: 'Start',
  shutdown: 'Shut down',
  stop: 'Force stop',
  reboot: 'Reboot',
};

// Proxmox runs power commands in the background, so the status changes a moment later.
const RELOAD_DELAYS_AFTER_POWER_MS = [2000, 6000];

const TASK_LABELS: Record<string, string> = {
  vzdump: 'Backup',
  qmstart: 'VM start',
  qmstop: 'VM stop',
  qmshutdown: 'VM shutdown',
  qmreboot: 'VM reboot',
  qmreset: 'VM reset',
  qmsuspend: 'VM suspend',
  qmresume: 'VM resume',
  qmigrate: 'VM migration',
  qmclone: 'VM clone',
  qmcreate: 'VM create',
  qmdestroy: 'VM delete',
  vzstart: 'Container start',
  vzstop: 'Container stop',
  vzshutdown: 'Container shutdown',
  vzreboot: 'Container reboot',
  vzmigrate: 'Container migration',
  vzcreate: 'Container create',
  vzdestroy: 'Container delete',
  startall: 'Start all guests',
  stopall: 'Stop all guests',
  clustercreate: 'Cluster create',
  clusterjoin: 'Cluster join',
};

const TASK_ICONS: Record<ProxmoxTask['result'], string> = {
  RUNNING: 'pi-spin pi-spinner text-blue-500',
  OK: 'pi-check-circle text-green-500',
  WARNING: 'pi-exclamation-circle text-orange-500',
  FAILED: 'pi-times-circle text-red-500',
};

import {WidgetErrorComponent} from '../../shared/widget-error/widget-error.component';

import {WidgetTextPipe} from '../../../../shared/pipes/widget-text.pipe';

@Component({
  selector: 'app-proxmox-widget',
  standalone: true,
  imports: [WidgetTextPipe, WidgetErrorComponent],
  templateUrl: './proxmox-widget.component.html',
  host: {class: 'block h-full'},
})
export class ProxmoxWidgetComponent implements OnInit {
  widgetId = input.required<string>();
  view = input.required<ProxmoxView>();
  /** Whether the user may run actions on the widget's integration. */
  canExecute = input(false);

  private dataService = inject(WidgetDataService);
  private live = inject(LiveService);
  private destroyRef = inject(DestroyRef);

  private data = signal<unknown>(null);
  loadFailed = signal(false);
  loadError = signal<unknown>(null);
  // Fixed at each refresh, because a clock read during rendering can change between Angular's checks.
  private now = Date.now();

  confirming = signal<{vmid: number; command: PowerCommand} | null>(null);
  busyVmid = signal<number | null>(null);
  powerError = signal<string | null>(null);

  isLoaded = computed(() => this.data() !== null);

  overview = computed(() => this.data() as ProxmoxClusterOverview);
  nodes = computed(() => this.data() as ProxmoxNode[]);
  guests = computed(() => this.data() as ProxmoxGuest[]);
  storage = computed(() => this.data() as ProxmoxStorage[]);
  tasks = computed(() => this.data() as ProxmoxTask[]);
  nodeDetails = computed(() => this.data() as ProxmoxNodeDetails[]);

  overviewTiles = computed(() => {
    const o = this.overview();
    return [
      {label: 'Nodes', value: `${o.nodesOnline}/${o.nodesTotal}`, icon: 'pi-server', iconColor: o.nodesOnline < o.nodesTotal ? 'text-red-500' : 'text-green-500'},
      {label: 'Quorum', value: o.quorate ? 'OK' : 'Lost', icon: 'pi-sitemap', iconColor: o.quorate ? 'text-green-500' : 'text-red-500'},
      {label: 'VMs', value: `${o.vmsRunning}/${o.vmsTotal}`, icon: 'pi-desktop', iconColor: 'text-gray-400'},
      {label: 'Containers', value: `${o.containersRunning}/${o.containersTotal}`, icon: 'pi-box', iconColor: 'text-gray-400'},
      {label: 'CPU', value: this.percentLabel(o.cpuUsage * 100), icon: 'pi-microchip', iconColor: 'text-gray-400'},
      {label: 'Memory', value: this.percentLabel(this.percent(o.memoryUsed, o.memoryTotal)), icon: 'pi-chart-bar', iconColor: 'text-gray-400'},
    ];
  });

  ngOnInit() {
    this.loadData();
    interval(REFRESH_INTERVAL_MS).pipe(filter(() => !this.live.connected()), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.loadData());
    // Pushed data is used as it comes, without asking the server again.
    this.live.watch(this.widgetId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(update => {
      if (update.error) {
        this.loadError.set({status: update.error.status, error: update.error});
        this.loadFailed.set(true);
      } else {
        this.now = Date.now();
        this.data.set(update.data);
        this.loadFailed.set(false);
      }
    });
  }

  retry() {
    this.loadFailed.set(false);
    this.loadData();
  }

  private loadData() {
    this.dataService.getWidgetData<unknown>(this.widgetId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: data => {
          this.now = Date.now();
          this.data.set(data);
          this.loadFailed.set(false);
        },
        error: (error: unknown) => {
          this.loadError.set(error);
          this.loadFailed.set(true);
        },
      });
  }

  powerLabel(command: PowerCommand): string {
    return POWER_LABELS[command];
  }

  requestPower(guest: ProxmoxGuest, command: PowerCommand) {
    this.powerError.set(null);
    if (command === 'start') {
      this.runPower(guest, command);
    } else {
      this.confirming.set({vmid: guest.vmid, command});
    }
  }

  confirmPower(guest: ProxmoxGuest) {
    const pending = this.confirming();
    this.confirming.set(null);
    if (pending?.vmid === guest.vmid) {
      this.runPower(guest, pending.command);
    }
  }

  private runPower(guest: ProxmoxGuest, command: PowerCommand) {
    this.busyVmid.set(guest.vmid);
    this.dataService.executeWidgetAction(this.widgetId(), 'GUEST_POWER', {vmid: guest.vmid, command}).subscribe({
      next: () => {
        this.busyVmid.set(null);
        for (const delay of RELOAD_DELAYS_AFTER_POWER_MS) {
          timer(delay).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.loadData());
        }
      },
      error: () => {
        this.busyVmid.set(null);
        this.powerError.set(`${POWER_LABELS[command]} failed for ${guest.name ?? guest.vmid}. Check that the API token has the VM.PowerMgmt permission.`);
      },
    });
  }

  nodeMetrics(node: ProxmoxNode) {
    const memory = this.percent(node.memoryUsed, node.memoryTotal);
    const disk = this.percent(node.diskUsed, node.diskTotal);
    return [
      {label: 'CPU', detail: `${this.percentLabel(node.cpuUsage * 100)} of ${node.cpuCount}`, percent: node.cpuUsage * 100},
      {label: 'Memory', detail: `${this.bytes(node.memoryUsed)} / ${this.bytes(node.memoryTotal)}`, percent: memory},
      {label: 'Disk', detail: `${this.bytes(node.diskUsed)} / ${this.bytes(node.diskTotal)}`, percent: disk},
    ];
  }

  percent(used: number, total: number): number {
    return total > 0 ? used / total * 100 : 0;
  }

  percentLabel = formatPercent;
  bytes = formatBytes;
  duration = formatDuration;

  barColor(percent: number): string {
    if (percent >= 90) {
      return 'bg-red-500';
    }
    return percent >= 75 ? 'bg-orange-400' : 'bg-blue-400';
  }

  taskLabel(task: ProxmoxTask): string {
    return TASK_LABELS[task.type] ?? task.type;
  }

  taskIcon(task: ProxmoxTask): string {
    return TASK_ICONS[task.result];
  }

  timeAgo(epochSeconds: number): string {
    const elapsed = Math.max(0, this.now / 1000 - epochSeconds);
    return elapsed < 60 ? 'just now' : `${this.duration(elapsed)} ago`;
  }
}
