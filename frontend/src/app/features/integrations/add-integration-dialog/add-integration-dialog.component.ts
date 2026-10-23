import {Component, DestroyRef, inject, model, output, signal} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormBuilder, ReactiveFormsModule, Validators} from '@angular/forms';
import {DialogModule} from 'primeng/dialog';
import {ButtonModule} from 'primeng/button';
import {InputTextModule} from 'primeng/inputtext';
import {PasswordModule} from 'primeng/password';
import {TooltipModule} from 'primeng/tooltip';
import {SelectModule} from 'primeng/select';
import {IntegrationService} from '../../../core/services/integrations/integration.service';
import {MessageService} from 'primeng/api';
import {IntegrationType} from '../../../core/models/integrations/integration.model';
import {PopoverModule} from 'primeng/popover';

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
    SelectModule,
    PopoverModule,
  ],
  templateUrl: './add-integration-dialog.component.html',
  styleUrl: './add-integration-dialog.component.scss',
})
export class AddIntegrationDialogComponent {
  visible = model<boolean>(false);
  integrationAdded = output<void>();

  private fb = inject(FormBuilder);
  private integrationService = inject(IntegrationService);

  integrationTypes = signal([
    {label: 'AdGuard Home', value: IntegrationType.ADGUARD_HOME}
  ]);

  form = this.fb.group({
    name: ['', Validators.required],
    type: [IntegrationType.ADGUARD_HOME, Validators.required],
    url: ['', [Validators.required, Validators.pattern('https?://.+')]],
    username: [''],
    apiKey: [''],
    isActive: [true]
  });

  isTesting = signal(false);
  isSaving = signal(false);
  testSuccess = signal<boolean | null>(null);

  close() {
    this.visible.set(false);
    this.form.reset({type: IntegrationType.ADGUARD_HOME, isActive: true});
    this.testSuccess.set(null);
  }

  testConnection() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isTesting.set(true);
    this.testSuccess.set(null);

    this.integrationService.testConnection(this.form.value as any).subscribe({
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
    this.integrationService.createIntegration(this.form.value as any).subscribe({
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
