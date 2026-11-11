import {Component} from '@angular/core';
import {AdguardStatusWidgetBase} from '../adguard-status-widget.base';

import {WidgetErrorComponent} from '../../shared/widget-error/widget-error.component';

import {WidgetTextPipe} from '../../../../shared/pipes/widget-text.pipe';

@Component({
  selector: 'app-adguard-status-widget',
  standalone: true,
  imports: [WidgetTextPipe, WidgetErrorComponent],
  templateUrl: './adguard-status-widget.component.html',
  styleUrl: './adguard-status-widget.component.scss',
})
export class AdguardStatusWidgetComponent extends AdguardStatusWidgetBase {
}
