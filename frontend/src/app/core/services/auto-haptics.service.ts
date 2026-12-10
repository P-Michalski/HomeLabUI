import {DOCUMENT, DestroyRef, inject, Injectable, NgZone} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {MessageService, ToastMessageOptions} from 'primeng/api';
import {HapticsService} from './haptics.service';

/** The few patterns used for automatic feedback, all subtle, as on the login page. */
export type AutoHapticPattern = 'selection' | 'soft' | 'light';

/** What can be clicked or tapped: buttons, links, form fields and PrimeNG's choice controls. */
const INTERACTIVE = [
  'button', 'a[href]', 'summary', 'label[for]',
  'input:not([type="hidden"])', 'textarea',
  '[role="button"]', '[role="link"]', '[role="menuitem"]', '[role="menuitemradio"]', '[role="menuitemcheckbox"]',
  '[role="option"]', '[role="tab"]', '[role="switch"]', '[role="checkbox"]', '[role="radio"]', '[role="combobox"]',
  '.p-toggleswitch', '.p-checkbox', '.p-radiobutton', '.p-togglebutton', '.p-select', '.p-multiselect'
].join(',');

/** Picking a value: as the login page's fields and the language picker's options. */
const CHOICE = [
  'input:not([type="button"]):not([type="submit"]):not([type="reset"])', 'textarea',
  '[role="option"]', '[role="tab"]', '[role="switch"]', '[role="checkbox"]', '[role="radio"]',
  '[role="menuitemradio"]', '[role="menuitemcheckbox"]',
  '.p-toggleswitch', '.p-checkbox', '.p-radiobutton', '.p-togglebutton'
].join(',');

/** A list of commands that pops up: its entries are light, as in the account menu. */
const MENU = '.p-popover, .p-menu, .p-tieredmenu, .p-contextmenu, .p-menubar, [role="menu"]';

/** Opening or closing something, or going back: soft, as the account and language triggers and "Back" on login. */
const OPEN_OR_DISMISS = [
  '[aria-haspopup]:not([aria-haspopup="false"])', '[aria-expanded]', '[role="combobox"]',
  '.p-select', '.p-multiselect', '.p-dialog-close-button', '.p-drawer-close-button',
  '.p-button-text.p-button-secondary'
].join(',');

/** Clicks closer together than this are one tap, such as a label and the checkbox it clicks. */
const SAME_TAP_MS = 80;

/**
 * Gives every button and control of the app the same subtle feedback as the login page, without a [haptic] on each.
 *
 * An element with [haptic], or inside one, keeps the pattern chosen there. data-haptic="off" on an element turns the
 * automatic feedback off inside it, for controls whose code already triggers its own. Toasts add the outcome:
 * success and error, as signing in does.
 */
@Injectable({providedIn: 'root'})
export class AutoHapticsService {
  private haptics = inject(HapticsService);
  private messages = inject(MessageService);
  private document = inject(DOCUMENT);
  private zone = inject(NgZone);
  private destroyRef = inject(DestroyRef);

  private started = false;
  private lastTap = 0;

  start() {
    if (this.started) return;
    this.started = true;

    const listener = (event: Event) => this.onClick(event);
    // Capture: a control that stops the click from bubbling still gets its feedback.
    this.zone.runOutsideAngular(() => this.document.addEventListener('click', listener, {capture: true}));
    this.destroyRef.onDestroy(() => this.document.removeEventListener('click', listener, {capture: true}));

    this.messages.messageObserver.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(message => this.onToast(Array.isArray(message) ? message[0] : message));
  }

  /** The pattern a click on target gets, or null for none. */
  patternFor(target: EventTarget | null): AutoHapticPattern | null {
    if (!(target instanceof Element)) return null;
    // web-haptics clicks a hidden switch of its own to vibrate on iOS.
    if (target.closest('[id^="web-haptics-"], [for^="web-haptics-"]')) return null;
    // Chosen by hand with [haptic], or turned off.
    if (target.closest('[haptic], [data-haptic]')) return null;

    const control = target.closest(INTERACTIVE);
    if (!control || this.isDisabled(control)) return null;

    if (control.matches(CHOICE)) return 'selection';
    if (control.matches('[role="menuitem"]') || control.closest(MENU)) return 'light';
    if (control.matches(OPEN_OR_DISMISS)) return 'soft';
    if (control.matches('a[href], [role="link"]')) return 'light';
    return 'selection';
  }

  private onClick(event: Event) {
    if (!event.isTrusted) return;
    const pattern = this.patternFor(event.target);
    if (!pattern) return;

    const now = Date.now();
    if (now - this.lastTap < SAME_TAP_MS) return;
    this.lastTap = now;

    switch (pattern) {
      case 'selection':
        this.haptics.selection();
        break;
      case 'soft':
        this.haptics.soft();
        break;
      case 'light':
        this.haptics.lightImpact();
        break;
    }
  }

  private onToast(message: ToastMessageOptions | undefined) {
    switch (message?.severity) {
      case 'success':
        this.haptics.success();
        break;
      case 'error':
        this.haptics.error();
        break;
      case 'warn':
        this.haptics.warning();
        break;
      case 'info':
        this.haptics.soft();
        break;
    }
  }

  private isDisabled(control: Element): boolean {
    return control.matches(':disabled, [aria-disabled="true"]') || !!control.closest('.p-disabled');
  }
}
