import {Component} from '@angular/core';
import {AdguardStatusWidgetBase} from '../adguard-status-widget.base';

import {WidgetErrorComponent} from '../../shared/widget-error/widget-error.component';

@Component({
  selector: 'app-adguard-status-widget',
  standalone: true,
  imports: [WidgetErrorComponent],
  templateUrl: './adguard-status-widget.component.html',
  styleUrl: './adguard-status-widget.component.scss',
})
export class AdguardStatusWidgetComponent extends AdguardStatusWidgetBase {
}
