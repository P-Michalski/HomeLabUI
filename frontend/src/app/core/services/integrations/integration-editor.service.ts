import {Injectable} from '@angular/core';
import {Subject} from 'rxjs';

/**
 * Lets a widget ask the dashboard to open the settings of the integration it uses, for example when its
 * error says the key was rejected. The dashboard knows which integration belongs to which widget.
 */
@Injectable({providedIn: 'root'})
export class IntegrationEditorService {
  readonly editForWidget$ = new Subject<string>();

  editForWidget(widgetId: string) {
    this.editForWidget$.next(widgetId);
  }
}
