import {computed, DestroyRef, inject, Injectable, signal} from '@angular/core';
import {DOCUMENT} from '@angular/common';

const ROTATE_KEY = 'kiosk_rotate_seconds';
const IDLE_MS = 3000;

export const KIOSK_INTERVALS: {label: string; value: number}[] = [
  {label: 'Off', value: 0},
  {label: '15 s', value: 15},
  {label: '30 s', value: 30},
  {label: '1 min', value: 60},
  {label: '2 min', value: 120},
  {label: '5 min', value: 300},
];

/**
 * Kiosk mode for a wall screen: no toolbar, optional fullscreen, the screen kept awake, the cursor and
 * controls hidden while nobody touches anything, and the boards shown in turn.
 *
 * Provided by the dashboard component; it calls `next` through the `rotate` callback it registers.
 */
@Injectable()
export class KioskMode {
  private document = inject(DOCUMENT);

  readonly active = signal(false);
  readonly paused = signal(false);
  readonly intervalSeconds = signal(readInterval());
  /** Controls and cursor show after the pointer moves and hide again after a few idle seconds. */
  readonly controlsVisible = signal(true);
  readonly fullscreen = signal(false);
  /** Changes on every board switch, so the progress bar animation restarts. */
  readonly cycle = signal(0);
  readonly rotating = computed(() => this.active() && !this.paused() && this.intervalSeconds() > 0);

  private rotate: (step: number) => void = () => {};
  private timer?: ReturnType<typeof setInterval>;
  private idleTimer?: ReturnType<typeof setTimeout>;
  private wakeLock: {release(): Promise<void>} | null = null;

  private onActivity = () => this.showControls();
  private onFullscreenChange = () => this.fullscreen.set(!!this.document.fullscreenElement);
  private onVisibility = () => {
    if (this.active() && this.document.visibilityState === 'visible') void this.keepAwake();
  };

  constructor() {
    inject(DestroyRef).onDestroy(() => this.exit());
  }

  /** The dashboard tells the kiosk how to move between boards: +1 for the next one, -1 for the previous. */
  onRotate(rotate: (step: number) => void) {
    this.rotate = rotate;
  }

  enter() {
    if (this.active()) return;
    this.active.set(true);
    this.paused.set(false);
    for (const event of ['pointermove', 'pointerdown', 'keydown']) this.document.addEventListener(event, this.onActivity);
    this.document.addEventListener('fullscreenchange', this.onFullscreenChange);
    this.document.addEventListener('visibilitychange', this.onVisibility);
    this.showControls();
    this.restartTimer();
    void this.keepAwake();
  }

  exit() {
    if (!this.active()) return;
    this.active.set(false);
    clearInterval(this.timer);
    clearTimeout(this.idleTimer);
    for (const event of ['pointermove', 'pointerdown', 'keydown']) this.document.removeEventListener(event, this.onActivity);
    this.document.removeEventListener('fullscreenchange', this.onFullscreenChange);
    this.document.removeEventListener('visibilitychange', this.onVisibility);
    if (this.document.fullscreenElement) void this.document.exitFullscreen().catch(() => {});
    void this.wakeLock?.release().catch(() => {});
    this.wakeLock = null;
  }

  step(direction: number) {
    this.rotate(direction);
    this.cycle.update(n => n + 1);
    this.restartTimer();
  }

  togglePause() {
    this.paused.update(p => !p);
    this.cycle.update(n => n + 1);
    this.restartTimer();
  }

  setInterval(seconds: number) {
    this.intervalSeconds.set(seconds);
    try {
      localStorage.setItem(ROTATE_KEY, String(seconds));
    } catch {
      // A private window may refuse storage; the interval still applies to this visit.
    }
    this.cycle.update(n => n + 1);
    this.restartTimer();
  }

  toggleFullscreen() {
    if (this.document.fullscreenElement) void this.document.exitFullscreen().catch(() => {});
    else void this.document.documentElement.requestFullscreen?.().catch(() => {});
  }

  /** Keyboard shortcuts while the kiosk is on. Returns true when the key was used. */
  handleKey(key: string): boolean {
    if (!this.active()) return false;
    switch (key) {
      case 'Escape':
        // In fullscreen the browser uses Escape to leave fullscreen; the kiosk only ends on a second press.
        if (!this.document.fullscreenElement) this.exit();
        return true;
      case 'ArrowRight':
        this.step(1);
        return true;
      case 'ArrowLeft':
        this.step(-1);
        return true;
      case ' ':
        this.togglePause();
        return true;
      default:
        return false;
    }
  }

  private restartTimer() {
    clearInterval(this.timer);
    if (!this.rotating()) return;
    this.timer = setInterval(() => {
      this.rotate(1);
      this.cycle.update(n => n + 1);
    }, this.intervalSeconds() * 1000);
  }

  private showControls() {
    this.controlsVisible.set(true);
    clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => this.controlsVisible.set(false), IDLE_MS);
  }

  /** Stops a wall tablet from dimming. Browsers drop the lock when the tab is hidden, so it is renewed. */
  private async keepAwake() {
    const wakeLock = (navigator as unknown as {wakeLock?: {request(type: 'screen'): Promise<{release(): Promise<void>}>}}).wakeLock;
    if (!wakeLock) return;
    try {
      this.wakeLock = await wakeLock.request('screen');
    } catch {
      // Not allowed (for example without HTTPS); the kiosk works without it.
    }
  }
}

function readInterval(): number {
  try {
    const saved = Number(localStorage.getItem(ROTATE_KEY));
    return KIOSK_INTERVALS.some(option => option.value === saved) && localStorage.getItem(ROTATE_KEY) !== null ? saved : 30;
  } catch {
    return 30;
  }
}
