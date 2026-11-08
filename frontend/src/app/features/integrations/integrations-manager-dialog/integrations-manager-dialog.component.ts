import {Component, inject, model, output, signal, viewChild} from '@angular/core';
import {ButtonModule} from 'primeng/button';
import {DialogModule} from 'primeng/dialog';
import {AddIntegrationDialogComponent} from '../add-integration-dialog/add-integration-dialog.component';
import {IntegrationService} from '../../../core/services/integrations/integration.service';
import {IntegrationResponse} from '../../../core/models/integrations/integration.model';

@Component({
  selector: 'app-integrations-manager-dialog',
  standalone: true,
  imports: [ButtonModule, DialogModule, AddIntegrationDialogComponent],
  templateUrl: './integrations-manager-dialog.component.html',
})
export class IntegrationsManagerDialogComponent {
  visible = model<boolean>(false);
  changed = output<void>();

  private integrationService = inject(IntegrationService);
  private integrationForm = viewChild.required(AddIntegrationDialogComponent);

  integrations = signal<IntegrationResponse[]>([]);
  isLoading = signal(false);
  errorMessage = signal<string | null>(null);
  confirmingDeleteId = signal<string | null>(null);
  deletingId = signal<string | null>(null);

  load() {
    this.isLoading.set(true);
    this.integrationService.getAllowedIntegrations().subscribe({
      next: integrations => {
        this.integrations.set(integrations);
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
        this.errorMessage.set('Could not load integrations.');
      },
    });
  }

  typeLabel(integration: IntegrationResponse): string {
    return this.integrationForm().integrationTypes().find(t => t.value === integration.type)?.label ?? integration.type;
  }

  add() {
    this.errorMessage.set(null);
    this.integrationForm().openForNew();
  }

  edit(integration: IntegrationResponse) {
    this.errorMessage.set(null);
    this.confirmingDeleteId.set(null);
    this.integrationService.getIntegrationDetails(integration.id).subscribe({
      next: details => this.integrationForm().openForEdit(details),
      error: () => this.errorMessage.set('Could not open this integration.'),
    });
  }

  delete(integration: IntegrationResponse) {
    this.deletingId.set(integration.id);
    this.errorMessage.set(null);
    this.integrationService.deleteIntegration(integration.id).subscribe({
      next: () => {
        this.deletingId.set(null);
        this.confirmingDeleteId.set(null);
        this.onSaved();
      },
      error: () => {
        this.deletingId.set(null);
        this.errorMessage.set('Could not delete this integration.');
      },
    });
  }

  onSaved() {
    this.load();
    this.changed.emit();
  }
}
