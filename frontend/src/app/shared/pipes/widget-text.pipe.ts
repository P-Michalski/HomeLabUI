import {Pipe, PipeTransform} from '@angular/core';
import {translateWidgetText} from '../../core/i18n/widget-text';

/**
 * Shows a widget text in the app's language (see widget-text.ts). Not pure, because the same English
 * input must change when the language does; the lookup is a single map read.
 */
@Pipe({name: 'wt', standalone: true, pure: false})
export class WidgetTextPipe implements PipeTransform {
  transform<T>(text: T): T {
    return translateWidgetText(text);
  }
}
