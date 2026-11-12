import {Component, inject, input, OnInit, signal} from '@angular/core';
import {CommonModule} from '@angular/common';
import {TableModule} from 'primeng/table';
import {WidgetDataService} from '../../../../core/services/integrations/widget-data.service';
import {TopClientDto} from '../../../../core/models/integrations/adguard/adguard.model';

import {WidgetTextPipe} from '../../../../shared/pipes/widget-text.pipe';

@Component({
  selector: 'app-adguard-top-clients-widget',
  standalone: true,
  imports: [WidgetTextPipe, CommonModule, TableModule],
  templateUrl: './adguard-top-clients-widget.component.html',
  styleUrl: './adguard-top-clients-widget.component.scss',
  host: {class: 'block h-full'},
})
export class AdguardTopClientsWidgetComponent implements OnInit {
  widgetId = input.required<string>();
  private dataService = inject(WidgetDataService);

  clients = signal<TopClientDto[]>([]);

  ngOnInit() {
    this.dataService.getWidgetData<TopClientDto[]>(this.widgetId()).subscribe(data => {
      this.clients.set(data.sort((a, b) => b.queriesCount - a.queriesCount));
    });
  }
}
