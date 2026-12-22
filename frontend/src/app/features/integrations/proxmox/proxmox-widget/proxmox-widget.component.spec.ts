import {TestBed} from '@angular/core/testing';
import {TranslateModule} from '@ngx-translate/core';
import {EMPTY, of} from 'rxjs';
import {WidgetDataService} from '../../../../core/services/integrations/widget-data.service';
import {LiveService} from '../../../../core/services/live/live.service';
import {ProxmoxWidgetComponent} from './proxmox-widget.component';

describe('ProxmoxWidgetComponent', () => {
  function powerButtons(canExecute: boolean): string[] {
    const guest = {type: 'lxc', node: 'pve', cpuUsage: 0, memoryUsed: 0, memoryTotal: 0, uptimeSeconds: 0};
    TestBed.configureTestingModule({
      imports: [ProxmoxWidgetComponent, TranslateModule.forRoot()],
      providers: [
        {provide: WidgetDataService, useValue: {getWidgetData: () => of([
          {...guest, vmid: 100, name: 'media', status: 'running'},
          {...guest, vmid: 101, name: 'old', status: 'stopped'},
        ])}},
        {provide: LiveService, useValue: {connected: () => true, watch: () => EMPTY}},
      ],
    });
    const fixture = TestBed.createComponent(ProxmoxWidgetComponent);
    fixture.componentRef.setInput('widgetId', 'w1');
    fixture.componentRef.setInput('view', 'guests');
    fixture.componentRef.setInput('canExecute', canExecute);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('media');
    const buttons = Array.from(fixture.nativeElement.querySelectorAll('button[aria-label]')) as HTMLElement[];
    const labels = buttons.map(button => button.getAttribute('aria-label')!);
    fixture.destroy();
    return labels;
  }

  it('offers the power buttons to a user who may run actions', () => {
    expect(powerButtons(true).length).toBe(4);
  });

  it('shows the guests without buttons to a user who may only read', () => {
    expect(powerButtons(false)).toEqual([]);
  });
});
