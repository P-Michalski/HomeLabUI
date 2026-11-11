import {Component, DestroyRef, inject, input, OnInit, signal} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {DecimalPipe} from '@angular/common';
import {WidgetDataService} from '../../../../core/services/integrations/widget-data.service';
import {AdGuardResponseTimeDto} from '../../../../core/models/integrations/adguard/adguard.model';

import {WidgetErrorComponent} from '../../shared/widget-error/widget-error.component';

import {WidgetTextPipe} from '../../../../shared/pipes/widget-text.pipe';

@Component({
  selector: 'app-adguard-response-time-widget',
  standalone: true,
  imports: [WidgetTextPipe, WidgetErrorComponent, DecimalPipe],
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
  loadError = signal<unknown>(null);

  retry() {
    this.loadFailed.set(false);
    this.ngOnInit();
  }

  ngOnInit() {
    this.dataService.getWidgetData<AdGuardResponseTimeDto>(this.widgetId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: data => {
          this.data.set(data);
          this.loadFailed.set(false);
        },
        error: (error: unknown) => {
          this.loadError.set(error);
          this.loadFailed.set(true);
        },
      });
  }
}
