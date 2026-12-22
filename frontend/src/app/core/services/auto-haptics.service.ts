import {DOCUMENT, DestroyRef, inject, Injectable, NgZone} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {MessageService, ToastMessageOptions} from 'primeng/api';
import {HapticsService} from './haptics.service';

/**
 * The few patterns used for automatic feedback, all subtle, as on the login page: fields get the subtlest one
 * (selection), buttons a slightly firmer one (light), and opening, closing or going back a soft one.
 */
export type AutoHapticPattern = 'selection' | 'soft' | 'light';

/** What can be clicked or tapped: buttons, links, form fields and PrimeNG's choice controls. */
const INTERACTIVE = [
  'button', 'a[href]', 'summary', 'label[for]',
  'input:not([type="hidden"])', 'textarea', 'select', '[contenteditable="true"]',
  '[role="button"]', '[role="link"]', '[role="menuitem"]', '[role="menuitemradio"]', '[role="menuitemcheckbox"]',
  '[role="option"]', '[role="tab"]', '[role="switch"]', '[role="checkbox"]', '[role="radio"]', '[role="combobox"]',
  '[role="slider"]', '[role="treeitem"]', '[role="spinbutton"]',
  '.p-toggleswitch', '.p-checkbox', '.p-radiobutton', '.p-togglebutton', '.p-select', '.p-multiselect',
  '.p-slider', '.p-colorpicker', '.p-datepicker', '.p-inputotp', '.p-rating', '.p-listbox', '.p-chips'
].join(',');

/** Fields and picking a value: the subtlest pattern, as the login page's fields and the language options. */
const FIELD = [
  'input:not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="image"])', 'textarea', 'select',
  '[contenteditable="true"]',
  '[role="option"]', '[role="tab"]', '[role="switch"]', '[role="checkbox"]', '[role="radio"]', '[role="combobox"]',
  '[role="menuitemradio"]', '[role="menuitemcheckbox"]', '[role="slider"]', '[role="treeitem"]', '[role="spinbutton"]',
  '.p-toggleswitch', '.p-checkbox', '.p-radiobutton', '.p-togglebutton', '.p-select', '.p-multiselect',
  '.p-slider', '.p-colorpicker', '.p-datepicker', '.p-inputotp', '.p-rating', '.p-listbox', '.p-chips'
].join(',');

/** A list of commands that pops up: its entries are light, as in the account menu. */
const MENU = '.p-popover, .p-menu, .p-tieredmenu, .p-contextmenu, .p-menubar, [role="menu"]';

/** Opening or closing something, or going back: soft, as the account and language triggers and "Back" on login. */
const OPEN_OR_DISMISS = [
  '[aria-haspopup]:not([aria-haspopup="false"])', '[aria-expanded]', '.p-dialog-close-button', '.p-drawer-close-button',
  '.p-button-text.p-button-secondary'
].join(',');

/** Clicks closer together than this are one tap, such as a label and the checkbox it clicks. */
const SAME_TAP_MS = 80;

/** An error message shown on the page: the app's forms mark theirs with role="alert". */
const ERROR_MESSAGE = '[role="alert"], .p-message-error';

/** An error message counts as the answer to a tap or a key only this soon after it; later ones are background. */
const ANSWER_WITHIN_MS = 15000;

/** One outcome (warning or error) per this long, so an invalid form that also shows a message buzzes once. */
const SAME_OUTCOME_MS = 400;

/**
 * Gives every button and control of the app the same subtle feedback as the login page, without a [haptic] on each.
 *
 * An element with [haptic], or inside one, keeps the pattern chosen there. data-haptic="off" on an element turns the
 * automatic feedback off inside it, for controls whose code already triggers its own.
 *
 * Errors get patterns of their own, as signing in does: a form sent while invalid, or a tap on its disabled submit
 * button, gives warning; an error message that appears in answer (role="alert") and error toasts give error. Success
 * toasts give success. data-haptic-error="off" marks a message that is no answer to a form, such as a widget that
 * failed to load.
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
  private lastInteraction = 0;
  private lastOutcome = 0;

  start() {
    if (this.started) return;
    this.started = true;

    // Capture: a control that stops the event from bubbling still gets its feedback.
    this.listen('click', event => this.onClick(event));
    this.listen('submit', event => this.onSubmit(event));
    this.listen('pointerup', event => this.onPointerUp(event));
    this.listen('keydown', event => {
      if (event.isTrusted) this.lastInteraction = Date.now();
    });
    this.watchErrorMessages();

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

    if (control.matches(FIELD)) return 'selection';
    if (control.matches('[role="menuitem"]') || control.closest(MENU)) return 'light';
    if (control.matches(OPEN_OR_DISMISS)) return 'soft';
    return 'light';
  }

  private listen(type: string, listener: (event: Event) => void) {
    this.zone.runOutsideAngular(() => this.document.addEventListener(type, listener, {capture: true}));
    this.destroyRef.onDestroy(() => this.document.removeEventListener(type, listener, {capture: true}));
  }

  private onClick(event: Event) {
    if (!event.isTrusted) return;
    this.lastInteraction = Date.now();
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

  /** A form sent while invalid: Angular's forms do not stop the browser, they mark the form ng-invalid. */
  private onSubmit(event: Event) {
    if (!event.isTrusted) return;
    this.lastInteraction = Date.now();
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || form.closest('[haptic], [data-haptic]')) return;
    if (form.classList.contains('ng-invalid')) this.outcome('warning');
  }

  /** A tap on a disabled submit button: the browser sends no click, but the pointer still lifts on it. */
  private onPointerUp(event: Event) {
    if (!event.isTrusted || !(event.target instanceof Element)) return;
    const button = event.target.closest('button');
    if (!button?.matches('[type="submit"]:disabled') || button.closest('[haptic], [data-haptic]')) return;
    this.lastInteraction = Date.now();
    this.outcome('warning');
  }

  /** Error messages that appear in a form, in answer to what the user just did. */
  private watchErrorMessages() {
    const body = this.document.body;
    if (!body || typeof MutationObserver === 'undefined') return;
    const observer = new MutationObserver(records => {
      if (Date.now() - this.lastInteraction > ANSWER_WITHIN_MS) return;
      for (const record of records) {
        for (const node of Array.from(record.addedNodes)) {
          if (node instanceof Element && this.isErrorMessage(node)) {
            this.outcome('error');
            return;
          }
        }
      }
    });
    this.zone.runOutsideAngular(() => observer.observe(body, {childList: true, subtree: true}));
    this.destroyRef.onDestroy(() => observer.disconnect());
  }

  /** Whether node is, or holds, an error message of a form (toasts have their own pattern). */
  isErrorMessage(node: Element): boolean {
    const message = node.matches(ERROR_MESSAGE) ? node : node.querySelector(ERROR_MESSAGE);
    return !!message && !message.closest('.p-toast, [haptic], [data-haptic], [data-haptic-error="off"]');
  }

  private outcome(pattern: 'warning' | 'error') {
    const now = Date.now();
    if (now - this.lastOutcome < SAME_OUTCOME_MS) return;
    this.lastOutcome = now;
    if (pattern === 'warning') this.haptics.warning();
    else this.haptics.error();
  }

  private onToast(message: ToastMessageOptions | undefined) {
    switch (message?.severity) {
      case 'success':
        this.haptics.success();
        break;
      case 'error':
        this.outcome('error');
        break;
      case 'warn':
        this.outcome('warning');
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
