import {Component, computed, inject, input} from '@angular/core';
import {TranslatePipe, TranslateService} from '@ngx-translate/core';
import {ButtonModule} from 'primeng/button';
import {MessageService} from 'primeng/api';
import {PwaService} from '../../../core/services/pwa/pwa.service';

/**
 * "Install app": the browser's own install prompt where there is one, otherwise the instructions for this device.
 * Shown only on phones and tablets without the app, unless [mobileOnly]="false" (the settings).
 */
@Component({
  selector: 'app-pwa-install-button',
  standalone: true,
  imports: [TranslatePipe, ButtonModule],
  template: `
    @if (visible()) {
      <p-button [label]="'APP.PWA.INSTALL' | translate" [icon]="pwa.mobile ? 'pi pi-mobile' : 'pi pi-download'"
                [outlined]="outlined()" [size]="size()" [styleClass]="styleClass()" data-testid="pwa-install"
                (onClick)="install()"/>
    }
  `,
})
export class PwaInstallButtonComponent {
  readonly pwa = inject(PwaService);
  private messages = inject(MessageService);
  private translate = inject(TranslateService);

  readonly mobileOnly = input(true);
  readonly outlined = input(true);
  readonly size = input<'small' | 'large' | undefined>(undefined);
  readonly styleClass = input('');

  readonly visible = computed(() => this.mobileOnly() ? this.pwa.showInstall() : this.pwa.canInstall());

  async install() {
    if (await this.pwa.install() === 'accepted') {
      this.messages.add({severity: 'success', summary: this.translate.instant('APP.PWA.INSTALLED_MSG')});
    }
  }
}
