import {Component, computed, ElementRef, inject, model, output, signal, viewChild} from '@angular/core';
import {ButtonModule} from 'primeng/button';
import {DialogModule} from 'primeng/dialog';
import {InputTextModule} from 'primeng/inputtext';
import {AddIntegrationDialogComponent} from '../add-integration-dialog/add-integration-dialog.component';
import {IntegrationService} from '../../../core/services/integrations/integration.service';
import {IntegrationResponse} from '../../../core/models/integrations/integration.model';
import {TranslatePipe} from '@ngx-translate/core';
import {DiscoveryDialogComponent} from '../discovery-dialog/discovery-dialog.component';
import {FoundService} from '../../../core/services/integrations/discovery.service';
import {AuthService} from '../../../core/services/auth/auth.service';
import {IntegrationType} from '../../../core/models/integrations/integration.model';

@Component({
  selector: 'app-integrations-manager-dialog',
  standalone: true,
  imports: [TranslatePipe, ButtonModule, DialogModule, InputTextModule, AddIntegrationDialogComponent, DiscoveryDialogComponent],
  templateUrl: './integrations-manager-dialog.component.html',
})
export class IntegrationsManagerDialogComponent {
  visible = model<boolean>(false);
  changed = output<void>();

  private integrationService = inject(IntegrationService);
  private integrationForm = viewChild.required(AddIntegrationDialogComponent);
  private discovery = viewChild(DiscoveryDialogComponent);
  /** The scanned service whose form is open, to mark it added once saved. */
  private pendingFound: FoundService | null = null;
  private searchBox = viewChild<ElementRef<HTMLInputElement>>('searchBox');

  integrations = signal<IntegrationResponse[]>([]);
  isLoading = signal(false);
  errorMessage = signal<string | null>(null);
  confirmingDeleteId = signal<string | null>(null);
  deletingId = signal<string | null>(null);
  search = signal('');
  discoveryOpen = signal(false);
  /** Only administrators add integrations, so only they scan the network. */
  private auth = inject(AuthService);
  readonly isAdmin = computed(() => this.auth.currentUser()?.role === 'ADMIN');
  readonly typeName = (type: string) => this.integrationForm().integrationTypes().find(t => t.value === type)?.label ?? type;

  /** Alphabetical by name, then by type, so integrations of one service with the same name stay together. */
  private sortedIntegrations = computed(() =>
    [...this.integrations()].sort((a, b) =>
      a.name.localeCompare(b.name, 'en', {sensitivity: 'base'}) || this.typeLabel(a).localeCompare(this.typeLabel(b), 'en', {sensitivity: 'base'})));

  /** Every typed word must appear in the name, the type or the address. */
  visibleIntegrations = computed(() => {
    const words = this.search().toLowerCase().split(/\s+/).filter(word => word.length > 0);
    return this.sortedIntegrations().filter(integration => {
      const text = [integration.name, this.typeLabel(integration), integration.url].join(' ').toLowerCase();
      return words.every(word => text.includes(word));
    });
  });

  onShow() {
    this.search.set('');
    this.load();
    this.searchBox()?.nativeElement.focus();
  }

  load() {
    this.isLoading.set(true);
    this.integrationService.getAllowedIntegrations().subscribe({
      next: integrations => {
        this.integrations.set(integrations);
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
        this.errorMessage.set('APP.INTEGRATIONS.LOAD_FAILED');
      },
    });
  }

  typeLabel(integration: IntegrationResponse): string {
    return this.integrationForm().integrationTypes().find(t => t.value === integration.type)?.label ?? integration.type;
  }

  add() {
    this.pendingFound = null;
    this.errorMessage.set(null);
    this.integrationForm().openForNew();
  }

  /** A service found by a scan: the form opens with its type, address and a name; unknown pages become Custom. */
  addFound(found: FoundService) {
    this.errorMessage.set(null);
    const type = (found.type ?? IntegrationType.CUSTOM) as IntegrationType;
    const name = found.type ? this.typeName(found.type) : (found.title || found.host);
    this.pendingFound = found;
    this.integrationForm().openPrefilled(type, found.url, name);
  }

  edit(integration: IntegrationResponse) {
    this.editById(integration.id);
  }

  /** Opens the form for one integration, for example from a widget whose key was rejected. */
  editById(integrationId: string) {
    this.pendingFound = null;
    this.errorMessage.set(null);
    this.confirmingDeleteId.set(null);
    this.integrationService.getIntegrationDetails(integrationId).subscribe({
      next: details => this.integrationForm().openForEdit(details),
      error: () => this.errorMessage.set('APP.INTEGRATIONS.OPEN_FAILED'),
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
        this.errorMessage.set('APP.INTEGRATIONS.DELETE_FAILED');
      },
    });
  }

  onSaved() {
    if (this.pendingFound) {
      this.discovery()?.markAdded(this.pendingFound.url, this.integrationForm().form.getRawValue().name || this.pendingFound.url);
      this.pendingFound = null;
    }
    this.load();
    this.changed.emit();
  }
}
