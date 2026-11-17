import {Injectable, signal} from '@angular/core';

const COLLAPSED_KEY = 'sidebar_collapsed';

function storedCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

/** State of the app shell: the side navigation on wide screens, the drawer on narrow ones, and kiosk mode. */
@Injectable({providedIn: 'root'})
export class LayoutService {
  /** The side navigation shows icons only. Remembered in this browser. */
  readonly collapsed = signal(storedCollapsed());
  /** The navigation drawer is open on a narrow screen. */
  readonly drawerOpen = signal(false);
  /** Kiosk mode (and other full-screen views) hide the navigation altogether. */
  readonly chromeHidden = signal(false);

  toggleCollapsed() {
    this.collapsed.update(value => !value);
    try {
      localStorage.setItem(COLLAPSED_KEY, this.collapsed() ? '1' : '0');
    } catch {
      // Storage can be blocked; the choice still holds for this visit.
    }
  }
}
