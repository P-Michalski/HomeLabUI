import {Component, computed, DestroyRef, inject, model, OnInit, output, signal} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormBuilder, ReactiveFormsModule, Validators} from '@angular/forms';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {DialogModule} from 'primeng/dialog';
import {ButtonModule} from 'primeng/button';
import {InputTextModule} from 'primeng/inputtext';
import {PasswordModule} from 'primeng/password';
import {TooltipModule} from 'primeng/tooltip';
import {SelectModule} from 'primeng/select';
import {PopoverModule} from 'primeng/popover';
import {IntegrationService} from '../../../core/services/integrations/integration.service';
import {
  IntegrationAuthType,
  IntegrationDetailsResponse,
  IntegrationRequest,
  IntegrationType
} from '../../../core/models/integrations/integration.model';

// Mapa definiująca, jakie typy autoryzacji wspiera dana integracja
const AUTH_METHODS_MAP: Record<IntegrationType, { label: string; value: IntegrationAuthType }[]> = {
  [IntegrationType.ADGUARD_HOME]: [
    {label: 'Basic Auth', value: IntegrationAuthType.BASIC}
  ],
  // Uptime Kuma accepts its API key as the password of a Basic Auth login with an empty username.
  [IntegrationType.UPTIME_KUMA]: [
    {label: 'API Key', value: IntegrationAuthType.BASIC}
  ],
  [IntegrationType.CUSTOM]: [
    {label: 'None', value: IntegrationAuthType.NONE},
    {label: 'Basic Auth', value: IntegrationAuthType.BASIC},
    {label: 'Bearer Token', value: IntegrationAuthType.BEARER_TOKEN},
    {label: 'Custom Header', value: IntegrationAuthType.CUSTOM_HEADER},
    {label: 'Query Parameter', value: IntegrationAuthType.QUERY_PARAM}
  ]
};

@Component({
  selector: 'app-add-integration-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    DialogModule,
    ButtonModule,
    InputTextModule,
    PasswordModule,
    TooltipModule,
    SelectModule,
    PopoverModule,
  ],
  templateUrl: './add-integration-dialog.component.html',
  styleUrl: './add-integration-dialog.component.scss',
})
export class AddIntegrationDialogComponent implements OnInit {
  visible = model<boolean>(false);
  integrationSaved = output<void>();

  private fb = inject(FormBuilder);
  private integrationService = inject(IntegrationService);
  private destroyRef = inject(DestroyRef);

  integrationTypes = signal([
    {label: 'AdGuard Home', value: IntegrationType.ADGUARD_HOME},
    {label: 'Uptime Kuma', value: IntegrationType.UPTIME_KUMA},
    {label: 'Custom REST API', value: IntegrationType.CUSTOM}
  ]);

  // Lista autoryzacji zależy od wybranej integracji (domyślnie inicjowana dla AdGuard)
  authTypes = signal(AUTH_METHODS_MAP[IntegrationType.ADGUARD_HOME]);

  form = this.fb.group({
    name: ['', Validators.required],
    type: [IntegrationType.ADGUARD_HOME, Validators.required],
    url: ['', [Validators.required, Validators.pattern('https?://.+')]],
    authType: [IntegrationAuthType.BASIC, Validators.required],

    authCredentials: this.fb.group({
      username: [''],
      password: [''],
      token: [''],
      headerName: ['X-API-Key'],
      headerValue: [''],
      paramName: ['apikey'],
      paramValue: ['']
    }),

    isActive: [true]
  });

  get selectedAuthType(): IntegrationAuthType {
    return this.form.get('authType')?.value as IntegrationAuthType;
  }

  get usesApiKeyOnly(): boolean {
    return this.form.get('type')?.value === IntegrationType.UPTIME_KUMA;
  }

  isTesting = signal(false);
  isSaving = signal(false);
  saveFailed = signal(false);
  validationVisible = signal(false);
  testSuccess = signal<boolean | null>(null);

  private editing = signal<IntegrationDetailsResponse | null>(null);
  isEditing = computed(() => this.editing() !== null);

  secretPlaceholder(label: string): string {
    const editing = this.editing();
    const keepsStoredSecret = editing?.hasStoredSecret && editing.authType === this.selectedAuthType;
    return keepsStoredSecret ? 'Keep current' : label;
  }

  openForNew() {
    this.visible.set(true);
  }

  openForEdit(details: IntegrationDetailsResponse) {
    this.editing.set(details);
    this.form.patchValue({
      name: details.name,
      type: details.type,
      url: details.url,
      authType: details.authType,
      authCredentials: details.visibleCredentials,
      isActive: details.isActive,
    });
    this.form.get('type')?.disable({emitEvent: false});
    this.visible.set(true);
  }

  ngOnInit() {
    // Nasłuchujemy na zmianę typu integracji, aby dynamicznie podmieniać dostępne opcje autoryzacji
    this.form.get('type')?.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(type => {
        if (type) {
          const allowedAuths = AUTH_METHODS_MAP[type as IntegrationType];
          this.authTypes.set(allowedAuths);

          // Jeśli aktualnie wybrany typ autoryzacji nie jest obsługiwany przez nową integrację,
          // automatycznie przełączamy na pierwszy domyślny z listy wspieranych.
          const currentAuth = this.form.get('authType')?.value;
          if (!allowedAuths.find(a => a.value === currentAuth)) {
            this.form.get('authType')?.setValue(allowedAuths[0].value);
          }
        }
      });
  }

  close() {
    this.visible.set(false);
    this.editing.set(null);
    this.form.get('type')?.enable({emitEvent: false});
    this.form.reset({
      type: IntegrationType.ADGUARD_HOME,
      authType: IntegrationAuthType.BASIC,
      isActive: true,
      authCredentials: {headerName: 'X-API-Key', paramName: 'apikey'}
    });
    this.authTypes.set(AUTH_METHODS_MAP[IntegrationType.ADGUARD_HOME]);
    this.testSuccess.set(null);
    this.saveFailed.set(false);
    this.validationVisible.set(false);
  }

  private preparePayload(): IntegrationRequest {
    const rawValue = this.form.getRawValue();
    const creds = rawValue.authCredentials;

    let cleanedCredentials: Record<string, string>;

    switch (rawValue.authType) {
      case IntegrationAuthType.BASIC:
        cleanedCredentials = {username: creds?.username || '', password: creds?.password || ''};
        break;
      case IntegrationAuthType.BEARER_TOKEN:
        cleanedCredentials = {token: creds?.token || ''};
        break;
      case IntegrationAuthType.CUSTOM_HEADER:
        cleanedCredentials = {headerName: creds?.headerName || '', headerValue: creds?.headerValue || ''};
        break;
      case IntegrationAuthType.QUERY_PARAM:
        cleanedCredentials = {paramName: creds?.paramName || '', paramValue: creds?.paramValue || ''};
        break;
      case IntegrationAuthType.NONE:
      default:
        cleanedCredentials = {};
        break;
    }

    return {
      name: rawValue.name || '',
      type: rawValue.type as IntegrationType,
      url: rawValue.url || '',
      authType: rawValue.authType as IntegrationAuthType,
      authCredentials: cleanedCredentials,
      isActive: rawValue.isActive ?? true
    };
  }

  private isReadyToSubmit(): boolean {
    for (const field of ['name', 'url']) {
      const control = this.form.get(field);
      control?.setValue((control.value ?? '').trim());
    }

    this.form.markAllAsTouched();
    this.validationVisible.set(this.form.invalid);
    return this.form.valid;
  }

  get nameError(): string | null {
    return this.validationVisible() && this.form.get('name')?.invalid ? 'Name is required.' : null;
  }

  get urlError(): string | null {
    const url = this.form.get('url');
    if (!this.validationVisible() || !url?.invalid) {
      return null;
    }
    return url.hasError('required') ? 'URL is required.' : 'URL must start with http:// or https://';
  }

  testConnection() {
    if (!this.isReadyToSubmit()) {
      return;
    }

    this.isTesting.set(true);
    this.testSuccess.set(null);

    const editing = this.editing();
    const test$ = editing
      ? this.integrationService.testExistingConnection(editing.id, this.preparePayload())
      : this.integrationService.testConnection(this.preparePayload());

    test$.subscribe({
      next: () => {
        this.isTesting.set(false);
        this.testSuccess.set(true);
      },
      error: () => {
        this.isTesting.set(false);
        this.testSuccess.set(false);
      }
    });
  }

  save() {
    if (!this.isReadyToSubmit()) {
      return;
    }

    this.isSaving.set(true);
    this.saveFailed.set(false);

    const editing = this.editing();
    const save$ = editing
      ? this.integrationService.updateIntegration(editing.id, this.preparePayload())
      : this.integrationService.createIntegration(this.preparePayload());

    save$.subscribe({
      next: () => {
        this.isSaving.set(false);
        this.integrationSaved.emit();
        this.close();
      },
      error: () => {
        this.isSaving.set(false);
        this.saveFailed.set(true);
      }
    });
  }
}
