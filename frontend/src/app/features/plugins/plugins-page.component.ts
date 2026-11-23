import {Component, inject, OnInit, signal} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {RouterLink} from '@angular/router';
import {HttpErrorResponse} from '@angular/common/http';
import {TranslatePipe, TranslateService} from '@ngx-translate/core';
import {ButtonModule} from 'primeng/button';
import {DialogModule} from 'primeng/dialog';
import {InputTextModule} from 'primeng/inputtext';
import {PasswordModule} from 'primeng/password';
import {MessageService} from 'primeng/api';
import {UserMenuComponent} from '../../shared/components/user-menu/user-menu.component';
import {PluginCheck, PluginInfo, PluginService} from '../../core/services/plugins/plugin.service';
import {IntegrationService} from '../../core/services/integrations/integration.service';
import {IntegrationAuthType, IntegrationRequest, IntegrationType} from '../../core/models/integrations/integration.model';

/** The credential fields each login method asks for, in order. */
export const AUTH_FIELDS: Record<string, {key: string; label: string; secret: boolean}[]> = {
  NONE: [],
  BASIC: [{key: 'username', label: 'APP.PLUGINS.USERNAME', secret: false}, {key: 'password', label: 'APP.PLUGINS.PASSWORD', secret: true}],
  BEARER_TOKEN: [{key: 'token', label: 'APP.PLUGINS.TOKEN', secret: true}],
  CUSTOM_HEADER: [{key: 'headerName', label: 'APP.PLUGINS.HEADER', secret: false}, {key: 'headerValue', label: 'APP.PLUGINS.KEY', secret: true}],
  QUERY_PARAM: [{key: 'paramName', label: 'APP.PLUGINS.PARAM', secret: false}, {key: 'paramValue', label: 'APP.PLUGINS.KEY', secret: true}],
};

/**
 * Declarative integration plugins for administrators: the installed ones, uploading a new one (checked before it is
 * saved), and adding an integration from a plugin.
 */
@Component({
  selector: 'app-plugins-page',
  standalone: true,
  imports: [FormsModule, RouterLink, TranslatePipe, ButtonModule, DialogModule, InputTextModule, PasswordModule, UserMenuComponent],
  template: `
    <div class="hl-page min-h-screen bg-gray-100 p-4 pb-16 md:p-8">
      <div class="mx-auto flex max-w-6xl flex-col gap-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="min-w-0 flex-1">
            <h1 class="m-0 text-2xl font-bold text-color">{{ 'APP.PLUGINS.TITLE' | translate }}</h1>
            <p class="m-0 mt-1 text-sm text-color-secondary">{{ 'APP.PLUGINS.INTRO' | translate }}</p>
          </div>
          <div class="flex items-center gap-2">
            <p-button [label]="'APP.PLUGINS.UPLOAD' | translate" icon="pi pi-upload" (onClick)="openUpload()" data-testid="upload"/>
            <p-button [label]="'APP.APPEARANCE.BACK' | translate" icon="pi pi-arrow-left" severity="secondary" routerLink="/dashboard"/>
            <app-user-menu></app-user-menu>
          </div>
        </div>

        <div class="grid grid-cols-1 gap-4 md:grid-cols-2" data-testid="plugins">
          @for (plugin of service.plugins(); track plugin.id) {
            <article class="flex flex-col gap-3 rounded-lg border border-gray-200 bg-white p-4" [attr.data-id]="plugin.id">
              <div class="flex items-start gap-3">
                <i class="pi text-2xl text-primary" [class]="plugin.icon" aria-hidden="true"></i>
                <div class="min-w-0 flex-1">
                  <h2 class="m-0 flex flex-wrap items-center gap-2 text-lg font-bold">
                    {{ plugin.name }}
                    @if (plugin.builtIn) {
                      <span class="rounded bg-blue-100 px-2 py-0.5 text-xs font-semibold text-blue-700">{{ 'APP.PLUGINS.BUILT_IN' | translate }}</span>
                    }
                  </h2>
                  <div class="text-xs text-gray-500">
                    {{ plugin.id }}@if (plugin.version) { · v{{ plugin.version }} }@if (plugin.author) { · {{ plugin.author }} }
                  </div>
                </div>
              </div>
              @if (plugin.description) {
                <p class="m-0 text-sm text-color-secondary">{{ plugin.description }}</p>
              }
              <div class="flex flex-wrap gap-1 text-xs">
                @for (widget of plugin.widgets; track widget.key) {
                  <span class="rounded bg-gray-100 px-2 py-0.5 text-gray-700">{{ widget.name }}</span>
                }
                @if (plugin.problems) {
                  <span class="rounded bg-amber-100 px-2 py-0.5 text-amber-800">{{ 'APP.PLUGINS.PROBLEM_RULES' | translate: {count: plugin.problems} }}</span>
                }
              </div>
              <div class="mt-auto flex flex-wrap items-center gap-2">
                <span class="mr-auto text-xs text-gray-500">{{ 'APP.PLUGINS.USED_BY' | translate: {count: plugin.integrations} }}</span>
                <p-button icon="pi pi-download" severity="secondary" [text]="true" size="small" [ariaLabel]="'APP.PLUGINS.DOWNLOAD' | translate"
                          (onClick)="download(plugin)"/>
                @if (!plugin.builtIn) {
                  <p-button icon="pi pi-trash" severity="danger" [text]="true" size="small" [ariaLabel]="'APP.PLUGINS.REMOVE' | translate"
                            [disabled]="plugin.integrations > 0" (onClick)="remove(plugin)"/>
                }
                <p-button [label]="'APP.PLUGINS.ADD_INTEGRATION' | translate" icon="pi pi-plus" size="small" (onClick)="openAdd(plugin)" data-testid="add-integration"/>
              </div>
            </article>
          } @empty {
            <p class="text-sm text-color-secondary">{{ 'APP.PLUGINS.EMPTY' | translate }}</p>
          }
        </div>
        <p class="m-0 text-xs text-color-secondary">{{ 'APP.PLUGINS.HOWTO' | translate }}</p>
      </div>
    </div>

    <p-dialog [visible]="uploading()" (visibleChange)="uploading.set($event)" [modal]="true" [style]="{width: '44rem'}"
              [header]="'APP.PLUGINS.UPLOAD' | translate">
      <div class="flex flex-col gap-3">
        <p class="m-0 text-sm text-color-secondary">{{ 'APP.PLUGINS.UPLOAD_INTRO' | translate }}</p>
        <input type="file" accept="application/json,.json" (change)="readFile($event)" [attr.aria-label]="'APP.PLUGINS.FILE' | translate"/>
        <textarea [(ngModel)]="definition" rows="14" spellcheck="false" class="w-full rounded border border-gray-300 p-2 font-mono text-xs"
                  [attr.aria-label]="'APP.PLUGINS.JSON' | translate" data-testid="definition" (ngModelChange)="checked.set(null)"></textarea>
        @if (checked(); as result) {
          @if (result.valid) {
            <p class="m-0 rounded border border-green-300 bg-green-50 p-2 text-sm text-green-800" role="status">
              {{ 'APP.PLUGINS.VALID' | translate: {name: result.plugin!.name, count: result.plugin!.widgets.length} }}
            </p>
          } @else {
            <ul class="m-0 list-disc rounded border border-red-300 bg-red-50 py-2 pl-6 pr-2 text-sm text-red-800" role="alert" data-testid="errors">
              @for (error of result.errors; track $index) { <li>{{ error }}</li> }
            </ul>
          }
        }
        <div class="flex justify-end gap-2">
          <p-button [label]="'APP.COMMON.CANCEL' | translate" severity="secondary" [text]="true" (onClick)="uploading.set(false)"/>
          <p-button [label]="'APP.PLUGINS.CHECK' | translate" severity="secondary" [outlined]="true" [disabled]="!definition.trim()" (onClick)="check()" data-testid="check"/>
          <p-button [label]="'APP.PLUGINS.INSTALL' | translate" icon="pi pi-check" [disabled]="!checked()?.valid" [loading]="busy()" (onClick)="install()" data-testid="install"/>
        </div>
      </div>
    </p-dialog>

    <p-dialog [visible]="!!adding()" (visibleChange)="!$event && adding.set(null)" [modal]="true" [style]="{width: '30rem'}"
              [header]="('APP.PLUGINS.ADD_TITLE' | translate: {name: adding()?.name})">
      @if (adding(); as plugin) {
        <form class="flex flex-col gap-3" (ngSubmit)="add(plugin)">
          <label class="flex flex-col gap-1 text-sm font-semibold">
            {{ 'APP.PLUGINS.NAME' | translate }}
            <input pInputText name="name" [(ngModel)]="form.name" required/>
          </label>
          <label class="flex flex-col gap-1 text-sm font-semibold">
            {{ 'APP.PLUGINS.URL' | translate }}
            <input pInputText name="url" [(ngModel)]="form.url" placeholder="http://192.168.1.10:8080" required/>
          </label>
          @if (plugin.auth.length > 1) {
            <label class="flex flex-col gap-1 text-sm font-semibold">
              {{ 'APP.PLUGINS.LOGIN' | translate }}
              <select name="auth" [(ngModel)]="form.authType" (ngModelChange)="resetCredentials(plugin)" class="rounded border border-gray-300 bg-white px-2 py-1.5 font-normal">
                @for (method of plugin.auth; track method) { <option [ngValue]="method">{{ 'APP.PLUGINS.AUTH.' + method | translate }}</option> }
              </select>
            </label>
          }
          @for (field of fields(); track field.key) {
            <label class="flex flex-col gap-1 text-sm font-semibold">
              {{ field.label | translate }}
              @if (field.secret) {
                <p-password [name]="field.key" [(ngModel)]="form.credentials[field.key]" [feedback]="false" [toggleMask]="true"
                            styleClass="w-full" inputStyleClass="w-full" autocomplete="new-password"/>
              } @else {
                <input pInputText [name]="field.key" [(ngModel)]="form.credentials[field.key]" autocomplete="off"/>
              }
            </label>
          }
          @if (addMessage(); as message) {
            <small [class]="message.ok ? 'text-green-700' : 'text-red-600'" role="status">{{ message.text }}</small>
          }
          <div class="flex justify-end gap-2">
            <p-button [label]="'APP.COMMON.CANCEL' | translate" severity="secondary" [text]="true" (onClick)="adding.set(null)"/>
            <p-button [label]="'APP.PLUGINS.TEST' | translate" severity="secondary" [outlined]="true" [loading]="busy()" (onClick)="test(plugin)"/>
            <p-button type="submit" [label]="'APP.PLUGINS.ADD' | translate" icon="pi pi-plus" [disabled]="!form.name.trim() || !form.url.trim()" [loading]="busy()"/>
          </div>
        </form>
      }
    </p-dialog>
  `,
})
export class PluginsPageComponent implements OnInit {
  service = inject(PluginService);
  private integrations = inject(IntegrationService);
  private translate = inject(TranslateService);
  private messages = inject(MessageService);

  uploading = signal(false);
  checked = signal<PluginCheck | null>(null);
  busy = signal(false);
  adding = signal<PluginInfo | null>(null);
  addMessage = signal<{ok: boolean; text: string} | null>(null);
  definition = '';
  form = {name: '', url: '', authType: 'NONE', credentials: {} as Record<string, string>};

  ngOnInit() {
    this.service.load(true);
  }

  private t(key: string, params?: object): string {
    return this.translate.instant(key, params);
  }

  private messageOf(error: HttpErrorResponse): string {
    return error.error?.message ?? this.t('APP.PLUGINS.FAILED');
  }

  fields() {
    return AUTH_FIELDS[this.form.authType] ?? [];
  }

  openUpload() {
    this.definition = '';
    this.checked.set(null);
    this.uploading.set(true);
  }

  readFile(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    file.text().then(text => {
      this.definition = text;
      this.check();
    });
  }

  check() {
    this.service.check(this.definition).subscribe({
      next: result => this.checked.set(result),
      error: error => this.checked.set({valid: false, errors: [this.messageOf(error)], plugin: null}),
    });
  }

  install() {
    this.busy.set(true);
    this.service.save(this.definition).subscribe({
      next: plugin => {
        this.busy.set(false);
        this.uploading.set(false);
        this.messages.add({severity: 'success', summary: this.t('APP.PLUGINS.INSTALLED', {name: plugin.name})});
      },
      error: error => {
        this.busy.set(false);
        this.checked.set({valid: false, errors: error.error?.errors ?? [this.messageOf(error)], plugin: null});
      },
    });
  }

  download(plugin: PluginInfo) {
    this.service.download(plugin.id).subscribe(json => {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([json], {type: 'application/json'}));
      link.download = `${plugin.id}.json`;
      link.click();
      URL.revokeObjectURL(link.href);
    });
  }

  remove(plugin: PluginInfo) {
    if (!confirm(this.t('APP.PLUGINS.REMOVE_CONFIRM', {name: plugin.name}))) return;
    this.service.remove(plugin.id).subscribe({
      error: error => this.messages.add({severity: 'error', summary: this.messageOf(error)}),
    });
  }

  openAdd(plugin: PluginInfo) {
    this.form = {name: plugin.name, url: '', authType: plugin.auth[0] ?? 'NONE', credentials: {}};
    this.resetCredentials(plugin);
    this.addMessage.set(null);
    this.adding.set(plugin);
  }

  /** Fills in the header an API key goes in, which the plugin knows. */
  resetCredentials(plugin: PluginInfo) {
    this.form.credentials = this.form.authType === 'CUSTOM_HEADER' && plugin.defaultHeader ? {headerName: plugin.defaultHeader} : {};
  }

  private request(plugin: PluginInfo): IntegrationRequest {
    return {
      name: this.form.name.trim(),
      type: IntegrationType.PLUGIN,
      url: this.form.url.trim(),
      authType: this.form.authType as IntegrationAuthType,
      authCredentials: this.form.credentials,
      settings: {pluginId: plugin.id},
      isActive: true,
    };
  }

  test(plugin: PluginInfo) {
    this.busy.set(true);
    this.integrations.testConnection(this.request(plugin)).subscribe({
      next: () => {
        this.busy.set(false);
        this.addMessage.set({ok: true, text: this.t('APP.PLUGINS.TEST_OK')});
      },
      error: error => {
        this.busy.set(false);
        this.addMessage.set({ok: false, text: this.messageOf(error)});
      },
    });
  }

  add(plugin: PluginInfo) {
    this.busy.set(true);
    this.integrations.createIntegration(this.request(plugin)).subscribe({
      next: () => {
        this.busy.set(false);
        this.adding.set(null);
        this.messages.add({severity: 'success', summary: this.t('APP.PLUGINS.ADDED', {name: this.form.name})});
        this.service.load(true);
      },
      error: error => {
        this.busy.set(false);
        this.addMessage.set({ok: false, text: this.messageOf(error)});
      },
    });
  }
}
