import {Component, computed, inject} from '@angular/core';
import {TranslatePipe} from '@ngx-translate/core';
import {CardModule} from 'primeng/card';
import {ButtonModule} from 'primeng/button';
import {TagModule} from 'primeng/tag';
import {PwaService} from '../../../core/services/pwa/pwa.service';
import {PwaInstallButtonComponent} from './pwa-install-button.component';

interface StatusRow {
  label: string;
  value: string;
  good: boolean;
}

/** The settings card of the installable app: what this device is, whether the app is installed, and the install button. */
@Component({
  selector: 'app-pwa-settings',
  standalone: true,
  imports: [TranslatePipe, CardModule, ButtonModule, TagModule, PwaInstallButtonComponent],
  template: `
    <p-card>
      <div class="flex flex-col gap-4" data-testid="pwa-settings">
        <div class="flex flex-wrap items-center gap-3">
          <img src="icons/icon-96x96.png" alt="" width="40" height="40" class="shrink-0">
          <p class="m-0 flex-1 text-sm text-color-secondary min-w-[12rem]">
            {{ (pwa.displayMode() === 'standalone' ? 'APP.PWA.RUNNING_AS_APP' : 'APP.PWA.SETTINGS_INTRO') | translate }}
          </p>
          <app-pwa-install-button [mobileOnly]="false" [outlined]="false"/>
          @if (pwa.updateReady()) {
            <p-button [label]="'APP.PWA.UPDATE_NOW' | translate" icon="pi pi-refresh" severity="secondary"
                      (onClick)="pwa.applyUpdate()"/>
          }
        </div>

        <dl class="m-0 grid gap-x-6 gap-y-2 text-sm grid-cols-[auto_1fr]">
          @for (row of rows(); track row.label) {
            <dt class="text-color-secondary">{{ row.label | translate }}</dt>
            <dd class="m-0">
              <p-tag [value]="row.value | translate" [severity]="row.good ? 'success' : 'secondary'"/>
            </dd>
          }
        </dl>

        @if (!pwa.secureContext) {
          <p class="m-0 text-xs text-color-secondary">
            {{ 'APP.PWA.INSECURE' | translate }}
            <a [href]="pwa.rootCertificateUrl" download class="font-semibold text-primary">{{ 'APP.PWA.DOWNLOAD_CA' | translate }}</a>
          </p>
        }
      </div>
    </p-card>
  `,
})
export class PwaSettingsComponent {
  readonly pwa = inject(PwaService);

  readonly rows = computed<StatusRow[]>(() => [
    {
      label: 'APP.PWA.STATUS_DEVICE',
      value: {ios: 'APP.PWA.DEVICE_IOS', android: 'APP.PWA.DEVICE_ANDROID', desktop: 'APP.PWA.DEVICE_DESKTOP'}[this.pwa.platform],
      good: true,
    },
    {
      label: 'APP.PWA.STATUS_MODE',
      value: this.pwa.displayMode() === 'standalone' ? 'APP.PWA.MODE_APP' : 'APP.PWA.MODE_BROWSER',
      good: this.pwa.displayMode() === 'standalone',
    },
    {
      label: 'APP.PWA.STATUS_INSTALLED',
      value: this.pwa.installed() ? 'APP.PWA.YES' : 'APP.PWA.NOT_DETECTED',
      good: this.pwa.installed(),
    },
    {
      label: 'APP.PWA.STATUS_SECURE',
      value: this.pwa.secureContext ? 'APP.PWA.YES' : 'APP.PWA.NO',
      good: this.pwa.secureContext,
    },
    {
      label: 'APP.PWA.STATUS_OFFLINE',
      value: this.pwa.serviceWorkerEnabled ? 'APP.PWA.ON' : 'APP.PWA.OFF',
      good: this.pwa.serviceWorkerEnabled,
    },
  ]);
}
