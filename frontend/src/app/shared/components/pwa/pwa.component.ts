import {Component, computed, inject, signal} from '@angular/core';
import {TranslatePipe} from '@ngx-translate/core';
import {DialogModule} from 'primeng/dialog';
import {ButtonModule} from 'primeng/button';
import {MessageModule} from 'primeng/message';
import {PwaPlatform, PwaService} from '../../../core/services/pwa/pwa.service';

/** The steps to install the app by hand, for browsers without their own install prompt. */
const STEPS: Record<PwaPlatform, string[]> = {
  ios: ['APP.PWA.IOS_STEP_1', 'APP.PWA.IOS_STEP_2', 'APP.PWA.IOS_STEP_3'],
  android: ['APP.PWA.ANDROID_STEP_1', 'APP.PWA.ANDROID_STEP_2', 'APP.PWA.ANDROID_STEP_3'],
  desktop: ['APP.PWA.DESKTOP_STEP_1', 'APP.PWA.DESKTOP_STEP_2'],
};

/**
 * Lives once in the app's root: the install instructions any install button opens, and the notice that a new version
 * is ready.
 */
@Component({
  selector: 'app-pwa',
  standalone: true,
  imports: [TranslatePipe, DialogModule, ButtonModule, MessageModule],
  template: `
    <p-dialog [visible]="pwa.instructionsVisible()" (visibleChange)="pwa.instructionsVisible.set($event)" [modal]="true"
              [dismissableMask]="true" [draggable]="false" [style]="{width: '28rem'}" [breakpoints]="{'640px': '95vw'}"
              [header]="'APP.PWA.DIALOG_TITLE' | translate">
      <div class="flex flex-col gap-4" data-testid="pwa-instructions">
        <div class="flex items-center gap-3">
          <img src="icons/icon-96x96.png" alt="" width="48" height="48" class="shrink-0">
          <p class="m-0 text-sm text-color-secondary">{{ 'APP.PWA.INTRO' | translate }}</p>
        </div>

        @if (!pwa.secureContext) {
          <p-message severity="warn" styleClass="w-full">
            <div class="flex flex-col gap-2">
              <span class="font-semibold">{{ 'APP.PWA.INSECURE_TITLE' | translate }}</span>
              <span class="text-sm">{{ 'APP.PWA.INSECURE' | translate }}</span>
              <a [href]="pwa.rootCertificateUrl" download class="text-sm font-semibold text-primary">
                <i class="pi pi-download mr-1" aria-hidden="true"></i>{{ 'APP.PWA.DOWNLOAD_CA' | translate }}
              </a>
            </div>
          </p-message>
        }

        <ol class="m-0 flex list-decimal flex-col gap-2 pl-5 text-sm text-color">
          @for (step of steps(); track step) {
            <li>{{ step | translate }}</li>
          }
        </ol>

        <p class="m-0 text-xs text-color-secondary">{{ 'APP.PWA.REQUIREMENTS' | translate }}</p>
      </div>
      <ng-template #footer>
        <p-button [label]="'APP.PWA.CLOSE' | translate" severity="secondary" [text]="true"
                  (onClick)="pwa.instructionsVisible.set(false)"/>
      </ng-template>
    </p-dialog>

    @if (pwa.updateReady() && !updateDismissed()) {
      <div role="status" data-testid="pwa-update"
           class="fixed bottom-4 left-1/2 z-[1200] flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center gap-3 rounded-xl border border-surface-200 bg-surface-0 p-3 shadow-lg dark:border-surface-700 dark:bg-surface-900">
        <i class="pi pi-sparkles text-primary" aria-hidden="true"></i>
        <span class="flex-1 text-sm text-color">{{ 'APP.PWA.UPDATE_READY' | translate }}</span>
        <p-button [label]="'APP.PWA.UPDATE_NOW' | translate" size="small" (onClick)="pwa.applyUpdate()"/>
        <p-button icon="pi pi-times" size="small" severity="secondary" [text]="true" [rounded]="true"
                  [ariaLabel]="'APP.PWA.CLOSE' | translate" (onClick)="updateDismissed.set(true)"/>
      </div>
    }
  `,
})
export class PwaComponent {
  readonly pwa = inject(PwaService);
  readonly steps = computed(() => STEPS[this.pwa.platform]);
  readonly updateDismissed = signal(false);
}
