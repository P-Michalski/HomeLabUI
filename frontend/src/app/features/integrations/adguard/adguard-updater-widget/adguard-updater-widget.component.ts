import {Component, inject, input, OnInit, signal} from '@angular/core';
import {CommonModule} from '@angular/common';
import {ButtonModule} from 'primeng/button';
import {WidgetDataService} from '../../../../core/services/integrations/widget-data.service';
import {AdGuardUpdateDto} from '../../../../core/models/integrations/adguard/adguard.model';

@Component({
  selector: 'app-adguard-updater-widget',
  standalone: true,
  imports: [CommonModule, ButtonModule],
  templateUrl: './adguard-updater-widget.component.html',
  styleUrl: './adguard-updater-widget.component.scss',
})
export class AdguardUpdaterWidgetComponent implements OnInit {
  widgetId = input.required<string>();
  private dataService = inject(WidgetDataService);

  updateData = signal<AdGuardUpdateDto | null>(null);
  isUpdating = signal(false);

  ngOnInit() {
    this.loadData();
  }

  loadData() {
    this.dataService.getWidgetData<AdGuardUpdateDto>(this.widgetId()).subscribe(data => {
      this.updateData.set(data);
    });
  }

  triggerUpdate() {
    this.isUpdating.set(true);
    this.dataService.executeWidgetAction(this.widgetId(), 'UPDATE_SYSTEM').subscribe({
      next: () => {
        this.isUpdating.set(false);
        this.loadData();
      },
      error: (err) => {
        console.error('Update failed', err);
        this.isUpdating.set(false);
      }
    });
  }
}
