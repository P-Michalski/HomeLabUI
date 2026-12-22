import {Directive, HostListener, inject} from '@angular/core';
import {HapticsService} from "../../core/services/haptics.service";
import {Input} from "@angular/core";

export type HapticPattern =
  | 'light' | 'medium' | 'heavy' | 'success' | 'error'
  | 'warning' | 'soft' | 'rigid' | 'selection' | 'nudge' | 'buzz' | '';

@Directive({
  selector: '[haptic]',
  standalone: true,
  // Tells AutoHapticsService that the pattern here is chosen by hand, also when [haptic] is bound.
  host: {'data-haptic': 'manual'}
})
export class HapticDirective {
  private hapticsService = inject(HapticsService);

  @Input('haptic') hapticType: HapticPattern = '';

  @HostListener('click')
  onClick() {
    switch (this.hapticType) {
      case 'medium':
        this.hapticsService.mediumImpact();
        break;
      case 'heavy':
        this.hapticsService.heavyImpact();
        break;
      case 'success':
        this.hapticsService.success();
        break;
      case 'error':
        this.hapticsService.error();
        break;
      case 'warning':
        this.hapticsService.warning();
        break;
      case 'soft':
        this.hapticsService.soft();
        break;
      case 'rigid':
        this.hapticsService.rigid();
        break;
      case 'selection':
        this.hapticsService.selection();
        break;
      case 'nudge':
        this.hapticsService.nudge();
        break;
      case 'buzz':
        this.hapticsService.buzz();
        break;

      case 'light':
      case '':
      default:
        this.hapticsService.lightImpact();
        break;
    }
  }
}
