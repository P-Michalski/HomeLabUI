import {Component} from '@angular/core';
import {AdguardStatusWidgetBase} from '../adguard-status-widget.base';

@Component({
  selector: 'app-adguard-status-widget',
  standalone: true,
  templateUrl: './adguard-status-widget.component.html',
  styleUrl: './adguard-status-widget.component.scss',
})
export class AdguardStatusWidgetComponent extends AdguardStatusWidgetBase {
}
