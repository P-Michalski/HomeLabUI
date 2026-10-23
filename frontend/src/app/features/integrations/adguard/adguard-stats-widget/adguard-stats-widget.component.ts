import {Component, inject, input, OnInit, signal} from '@angular/core';
import {WidgetDataService} from '../../../../core/services/integrations/widget-data.service';
import {AdGuardStatsDto} from '../../../../core/models/integrations/adguard/adguard.model';
import {CommonModule} from '@angular/common';

@Component({
  selector: 'app-adguard-stats-widget',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './adguard-stats-widget.component.html',
  styleUrl: './adguard-stats-widget.component.scss',
})
export class AdguardStatsWidgetComponent implements OnInit {
  widgetId = input.required<string>();
  private dataService = inject(WidgetDataService);

  stats = signal<AdGuardStatsDto | null>(null);

  ngOnInit() {
    this.dataService.getWidgetData<AdGuardStatsDto>(this.widgetId()).subscribe(data => {
      this.stats.set(data);
    });
  }
}
