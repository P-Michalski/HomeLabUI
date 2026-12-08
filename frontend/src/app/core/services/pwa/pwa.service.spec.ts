import {TestBed} from '@angular/core/testing';
import {BeforeInstallPromptEvent, detectMobile, detectPlatform, PWA_INSTALLED_KEY, PwaService} from './pwa.service';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const IPAD_AS_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/** A stand-in for Chromium's install prompt, answered with the given choice. */
function installPrompt(outcome: 'accepted' | 'dismissed'): BeforeInstallPromptEvent {
  const event = new Event('beforeinstallprompt', {cancelable: true}) as BeforeInstallPromptEvent;
  Object.assign(event, {
    prompt: vi.fn().mockResolvedValue(undefined),
    userChoice: Promise.resolve({outcome, platform: 'web'}),
  });
  return event;
}

describe('PWA device detection', () => {
  it('tells iPhones, iPads, Android devices and computers apart', () => {
    expect(detectPlatform({userAgent: IPHONE})).toBe('ios');
    expect(detectPlatform({userAgent: IPAD_AS_MAC, platform: 'MacIntel', maxTouchPoints: 5})).toBe('ios');
    expect(detectPlatform({userAgent: IPAD_AS_MAC, platform: 'MacIntel', maxTouchPoints: 0})).toBe('desktop');
    expect(detectPlatform({userAgent: ANDROID})).toBe('android');
    expect(detectPlatform({userAgent: WINDOWS})).toBe('desktop');
  });

  it('counts phones and tablets as mobile', () => {
    expect(detectMobile({userAgent: IPHONE})).toBe(true);
    expect(detectMobile({userAgent: ANDROID})).toBe(true);
    expect(detectMobile({userAgent: WINDOWS, userAgentData: {mobile: true}})).toBe(true);
    expect(detectMobile({userAgent: WINDOWS})).toBe(false);
  });
});

describe('PwaService', () => {
  let service: PwaService;

  beforeEach(() => {
    localStorage.removeItem(PWA_INSTALLED_KEY);
    TestBed.configureTestingModule({});
    service = TestBed.inject(PwaService);
  });

  afterEach(() => localStorage.removeItem(PWA_INSTALLED_KEY));

  it('starts in the browser, not installed, without a prompt and without a service worker', () => {
    expect(service.displayMode()).toBe('browser');
    expect(service.installed()).toBe(false);
    expect(service.canPrompt()).toBe(false);
    expect(service.canInstall()).toBe(true);
    expect(service.serviceWorkerEnabled).toBe(false);
  });

  it('opens the instructions when the browser offers no install prompt', async () => {
    expect(await service.install()).toBe('instructions');
    expect(service.instructionsVisible()).toBe(true);
  });

  it("keeps the browser's install prompt and shows it on install()", async () => {
    const prompt = installPrompt('accepted');
    window.dispatchEvent(prompt);

    expect(prompt.defaultPrevented).toBe(true);
    expect(service.canPrompt()).toBe(true);

    expect(await service.install()).toBe('accepted');
    expect(prompt.prompt).toHaveBeenCalledOnce();
    expect(service.installed()).toBe(true);
    expect(service.canPrompt()).toBe(false);
    expect(localStorage.getItem(PWA_INSTALLED_KEY)).toBe('1');
  });

  it('stays not installed when the prompt is dismissed', async () => {
    window.dispatchEvent(installPrompt('dismissed'));
    expect(await service.install()).toBe('dismissed');
    expect(service.installed()).toBe(false);
  });

  it('notices an install made from the browser menu', () => {
    service.instructionsVisible.set(true);
    window.dispatchEvent(new Event('appinstalled'));
    expect(service.installed()).toBe(true);
    expect(service.instructionsVisible()).toBe(false);
  });

  it('forgets an install the browser no longer knows about', () => {
    window.dispatchEvent(new Event('appinstalled'));
    window.dispatchEvent(installPrompt('dismissed'));
    expect(service.installed()).toBe(false);
    expect(localStorage.getItem(PWA_INSTALLED_KEY)).toBeNull();
  });
});

describe('PwaService on an installed device', () => {
  afterEach(() => localStorage.removeItem(PWA_INSTALLED_KEY));

  it('remembers an earlier install and offers no button', () => {
    localStorage.setItem(PWA_INSTALLED_KEY, '1');
    TestBed.configureTestingModule({});
    const service = TestBed.inject(PwaService);
    expect(service.installed()).toBe(true);
    expect(service.canInstall()).toBe(false);
    expect(service.showInstall()).toBe(false);
  });
});
