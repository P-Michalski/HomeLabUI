import {TestBed} from '@angular/core/testing';
import {CheckInStatus, CheckInStore} from './check-in.service';

describe('CheckInStore: where the dog is', () => {
  let store: CheckInStore;

  beforeEach(() => {
    store = TestBed.inject(CheckInStore);
    store.status.set({onDashboard: true} as CheckInStatus);
  });

  it('is on the bar in the bar mode, and in the mixed mode only while the widget cannot be seen', () => {
    store.companion.update(c => ({...c, mode: 'bar'}));
    store.widgetInView.set(true);
    expect(store.onBar()).toBe(true);

    store.companion.update(c => ({...c, mode: 'mixed'}));
    expect(store.onBar()).toBe(false);
    store.widgetInView.set(false);
    expect(store.onBar()).toBe(true);
  });

  it('stays where it is while pinned, whatever the scrolling or the mode says', () => {
    store.companion.update(c => ({...c, mode: 'mixed'}));
    store.widgetInView.set(true);
    store.pinned.set('widget');
    store.widgetInView.set(false);
    expect(store.onBar()).toBe(false);

    store.pinned.set('bar');
    store.widgetInView.set(true);
    expect(store.onBar()).toBe(true);

    store.pinned.set(null);
    expect(store.onBar()).toBe(false);
  });
});
