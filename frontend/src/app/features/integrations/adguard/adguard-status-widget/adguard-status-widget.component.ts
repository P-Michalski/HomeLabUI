import {Component, inject, input, OnInit, signal} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {ToggleSwitchModule} from 'primeng/toggleswitch';
import {WidgetDataService} from '../../../../core/services/integrations/widget-data.service';
import {AdGuardStatusDto} from '../../../../core/models/integrations/adguard/adguard.model';

@Component({
  selector: 'app-adguard-status-widget',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ToggleSwitchModule
  ],
  templateUrl: './adguard-status-widget.component.html',
  styleUrl: './adguard-status-widget.component.scss',
})
export class AdguardStatusWidgetComponent implements OnInit {
  widgetId = input.required<string>();

  private dataService = inject(WidgetDataService);

  status = signal<AdGuardStatusDto | null>(null);

  ngOnInit() {
    this.loadData();
  }

  loadData() {
    this.dataService.getWidgetData<AdGuardStatusDto>(this.widgetId()).subscribe(data => {
      this.status.set(data);
    });
  }

  toggleProtection(event: any) {
    const enable = event.checked;
    this.dataService.executeWidgetAction(this.widgetId(), 'TOGGLE_PROTECTION', {enable, durationMs: 1800000})
      .subscribe({
        next: () => console.log('Protection toggled'),
        error: () => {
          this.status.update(s => s ? {...s, protectionEnabled: !enable} : null);
        }
      });
  }
}
