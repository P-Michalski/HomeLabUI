import {TestBed} from '@angular/core/testing';
import {MessageService} from 'primeng/api';
import {AutoHapticsService} from './auto-haptics.service';
import {HapticsService} from './haptics.service';

describe('AutoHapticsService', () => {
  let service: AutoHapticsService;
  let haptics: HapticsService;
  let root: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(AutoHapticsService);
    haptics = TestBed.inject(HapticsService);
    root = document.createElement('div');
    document.body.appendChild(root);
  });

  afterEach(() => root.remove());

  function first(html: string, selector: string): Element {
    root.innerHTML = html;
    return root.querySelector(selector)!;
  }

  it('gives a plain button light, one step firmer than fields', () => {
    expect(service.patternFor(first('<button><span class="x">Save</span></button>', '.x'))).toBe('light');
    expect(service.patternFor(first('<button type="submit">Save</button>', 'button'))).toBe('light');
  });

  it('gives fields and choice controls the subtlest pattern, selection, as the login fields', () => {
    expect(service.patternFor(first('<textarea></textarea>', 'textarea'))).toBe('selection');
    expect(service.patternFor(first('<select><option>A</option></select>', 'select'))).toBe('selection');
    expect(service.patternFor(first('<div class="p-select"><span role="combobox" aria-haspopup="listbox">A</span></div>',
      'span'))).toBe('selection');
    expect(service.patternFor(first('<div class="p-slider"><span role="slider"></span></div>', 'span'))).toBe('selection');
    expect(service.patternFor(first('<div class="p-colorpicker"><div class="c"></div></div>', '.c'))).toBe('selection');
    expect(service.patternFor(first('<input type="text">', 'input'))).toBe('selection');
    expect(service.patternFor(first('<input type="checkbox">', 'input'))).toBe('selection');
    expect(service.patternFor(first('<div class="p-toggleswitch"><span class="s"></span></div>', '.s'))).toBe('selection');
    expect(service.patternFor(first('<ul><li role="option">A</li></ul>', 'li'))).toBe('selection');
  });

  it('gives secondary text buttons and openers soft, as "Back" and the menu triggers', () => {
    expect(service.patternFor(first('<button class="p-button p-button-text p-button-secondary">Back</button>', 'button')))
      .toBe('soft');
    expect(service.patternFor(first('<button aria-haspopup="menu">Open</button>', 'button'))).toBe('soft');
    expect(service.patternFor(first('<button class="p-dialog-close-button">x</button>', 'button'))).toBe('soft');
  });

  it('gives menu entries and links light, as the account menu', () => {
    expect(service.patternFor(first('<div class="p-popover"><button class="p-button-text p-button-secondary">A</button></div>',
      'button'))).toBe('light');
    expect(service.patternFor(first('<a href="/x">X</a>', 'a'))).toBe('light');
  });

  it('leaves alone what chose its pattern by hand, is turned off, disabled or not interactive', () => {
    expect(service.patternFor(first('<p-button haptic="soft"><button>A</button></p-button>', 'button'))).toBeNull();
    expect(service.patternFor(first('<div data-haptic="off"><button>A</button></div>', 'button'))).toBeNull();
    expect(service.patternFor(first('<button disabled>A</button>', 'button'))).toBeNull();
    expect(service.patternFor(first('<div class="p-disabled"><button>A</button></div>', 'button'))).toBeNull();
    expect(service.patternFor(first('<p>Text</p>', 'p'))).toBeNull();
  });

  it('ignores the hidden switch web-haptics clicks itself', () => {
    expect(service.patternFor(first('<label for="web-haptics-1">Haptic feedback</label>', 'label'))).toBeNull();
    expect(service.patternFor(first('<input type="checkbox" id="web-haptics-1">', 'input'))).toBeNull();
  });

  it('takes role="alert" and error messages as form errors, but not toasts or messages marked off', () => {
    expect(service.isErrorMessage(first('<div><small role="alert">Wrong</small></div>', 'div'))).toBe(true);
    expect(service.isErrorMessage(first('<div class="p-message p-message-error">Wrong</div>', 'div'))).toBe(true);
    expect(service.isErrorMessage(first('<div class="p-message p-message-info">Note</div>', 'div'))).toBe(false);
    expect(service.isErrorMessage(first('<div class="p-toast"><div role="alert">Saved</div></div>', '[role="alert"]')))
      .toBe(false);
    expect(service.isErrorMessage(first('<div role="alert" data-haptic-error="off">Widget failed</div>', 'div')))
      .toBe(false);
  });

  it('ignores clicks a script makes, which are no tap', () => {
    const light = vi.spyOn(haptics, 'lightImpact').mockImplementation(() => undefined);
    service.start();
    first('<button>A</button>', 'button').dispatchEvent(new MouseEvent('click', {bubbles: true}));
    expect(light).not.toHaveBeenCalled();
  });

  it('gives warning for a form sent while invalid, and error for a message that appears in answer', async () => {
    const warning = vi.spyOn(haptics, 'warning').mockImplementation(() => undefined);
    const error = vi.spyOn(haptics, 'error').mockImplementation(() => undefined);
    service.start();
    // jsdom cannot make a trusted event, so the handler gets one that looks like it.
    const form = first('<form class="ng-invalid"></form>', 'form');
    (service as unknown as {onSubmit(event: unknown): void}).onSubmit({isTrusted: true, target: form});
    expect(warning).toHaveBeenCalledTimes(1);

    await new Promise(resolve => setTimeout(resolve, 450));
    const message = document.createElement('small');
    message.setAttribute('role', 'alert');
    root.appendChild(message);
    await new Promise(resolve => setTimeout(resolve));
    expect(error).toHaveBeenCalledTimes(1);
  });

  it('follows the outcome of toasts with success and error, as signing in does', () => {
    const success = vi.spyOn(haptics, 'success').mockImplementation(() => undefined);
    const error = vi.spyOn(haptics, 'error').mockImplementation(() => undefined);
    service.start();
    const messages = TestBed.inject(MessageService);
    messages.add({severity: 'success', summary: 'Saved'});
    messages.add({severity: 'error', summary: 'Failed'});
    expect(success).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledTimes(1);
  });
});
