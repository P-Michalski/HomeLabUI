import {Component, DestroyRef, inject, model, OnInit, output, signal} from '@angular/core';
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
  integrationAdded = output<void>();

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
  testSuccess = signal<boolean | null>(null);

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
    this.form.reset({
      type: IntegrationType.ADGUARD_HOME,
      authType: IntegrationAuthType.BASIC,
      isActive: true
    });
    this.authTypes.set(AUTH_METHODS_MAP[IntegrationType.ADGUARD_HOME]);
    this.testSuccess.set(null);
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

  testConnection() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isTesting.set(true);
    this.testSuccess.set(null);

    this.integrationService.testConnection(this.preparePayload()).subscribe({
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
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isSaving.set(true);

    this.integrationService.createIntegration(this.preparePayload()).subscribe({
      next: () => {
        this.isSaving.set(false);
        this.integrationAdded.emit();
        this.close();
      },
      error: (err) => {
        console.error('Błąd zapisu', err);
        this.isSaving.set(false);
      }
    });
  }
}
