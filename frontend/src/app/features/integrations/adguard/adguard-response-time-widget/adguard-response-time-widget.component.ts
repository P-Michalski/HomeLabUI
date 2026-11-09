import {Component, DestroyRef, inject, input, OnInit, signal} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {DecimalPipe} from '@angular/common';
import {WidgetDataService} from '../../../../core/services/integrations/widget-data.service';
import {AdGuardResponseTimeDto} from '../../../../core/models/integrations/adguard/adguard.model';

@Component({
  selector: 'app-adguard-response-time-widget',
  standalone: true,
  imports: [DecimalPipe],
  templateUrl: './adguard-response-time-widget.component.html',
  styleUrl: './adguard-response-time-widget.component.scss',
  host: {class: 'block h-full'},
})
export class AdguardResponseTimeWidgetComponent implements OnInit {
  widgetId = input.required<string>();

  private dataService = inject(WidgetDataService);
  private destroyRef = inject(DestroyRef);

  data = signal<AdGuardResponseTimeDto | null>(null);
  loadFailed = signal(false);

  ngOnInit() {
    this.dataService.getWidgetData<AdGuardResponseTimeDto>(this.widgetId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: data => {
          this.data.set(data);
          this.loadFailed.set(false);
        },
        error: () => this.loadFailed.set(true),
      });
  }
}
