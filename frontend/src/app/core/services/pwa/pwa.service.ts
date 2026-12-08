import {computed, DestroyRef, inject, Injectable, signal} from '@angular/core';
import {DOCUMENT} from '@angular/common';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {SwUpdate, VersionReadyEvent} from '@angular/service-worker';
import {filter} from 'rxjs';

/** What the install instructions are written for. */
export type PwaPlatform = 'ios' | 'android' | 'desktop';

/** How the app is open right now: from the home screen (or as a desktop app), or in a browser tab. */
export type PwaDisplayMode = 'standalone' | 'browser';

/** What install() did: the browser's own prompt was accepted or dismissed, or the step-by-step instructions opened. */
export type PwaInstallResult = 'accepted' | 'dismissed' | 'instructions';

/** The install prompt of Chrome, Edge, Samsung Internet and other Chromium browsers. Not in the DOM typings. */
export interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

/** The parts of navigator the detection reads, so tests can pass any device. */
export interface DeviceInfo {
  userAgent: string;
  platform?: string;
  maxTouchPoints?: number;
  userAgentData?: { mobile?: boolean };
}

/** Remembered in this browser once the app was installed, so a browser tab knows it too and stops offering it. */
export const PWA_INSTALLED_KEY = 'pwa_installed';

/** Where Caddy serves the root certificate of its own certificate authority (see frontend/Caddyfile). */
export const ROOT_CERTIFICATE_URL = '/homelabui-ca.crt';

export function detectPlatform(device: DeviceInfo): PwaPlatform {
  const ua = device.userAgent ?? '';
  // iPadOS presents itself as a Mac; only its touch screen gives it away.
  if (/iPhone|iPad|iPod/i.test(ua) || (device.platform === 'MacIntel' && (device.maxTouchPoints ?? 0) > 1)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
}

/** Phones and tablets: the devices the install button is shown on by default. */
export function detectMobile(device: DeviceInfo): boolean {
  if (detectPlatform(device) !== 'desktop') return true;
  if (device.userAgentData?.mobile) return true;
  return /Mobi|Tablet|Silk|Kindle|Opera Mini|IEMobile|webOS|BlackBerry/i.test(device.userAgent ?? '');
}

/**
 * The installable app (PWA): which device this is, whether the app is installed on it or open as an installed app,
 * the browser's install prompt, and updates of the service worker.
 *
 * Installing needs a browser that supports it and an HTTPS address whose certificate the device trusts (a home
 * network's own certificate authority has to be added to the device first); docs/pwa.md has the details.
 */
@Injectable({providedIn: 'root'})
export class PwaService {
  private document = inject(DOCUMENT);
  private window = this.document.defaultView;
  private swUpdate = inject(SwUpdate, {optional: true});
  private destroyRef = inject(DestroyRef);

  private readonly navigator = (this.window?.navigator ?? {userAgent: ''}) as Navigator & DeviceInfo & {
    standalone?: boolean;
    getInstalledRelatedApps?: () => Promise<unknown[]>;
  };

  readonly platform: PwaPlatform = detectPlatform(this.navigator);
  readonly mobile: boolean = detectMobile(this.navigator);
  /** Service workers and installing work only on HTTPS addresses with a trusted certificate, or on localhost. */
  readonly secureContext: boolean = this.window?.isSecureContext ?? false;
  /** The service worker that starts the app offline and updates it; off in development and on insecure addresses. */
  readonly serviceWorkerEnabled: boolean = this.swUpdate?.isEnabled ?? false;
  readonly rootCertificateUrl = ROOT_CERTIFICATE_URL;

  private readonly installPrompt = signal<BeforeInstallPromptEvent | null>(null);
  private readonly installedHere = signal(this.readInstalledFlag());

  readonly displayMode = signal<PwaDisplayMode>(this.readDisplayMode());
  /** The browser offered its own install prompt; otherwise install() shows the steps to take by hand. */
  readonly canPrompt = computed(() => this.installPrompt() !== null);
  /** Open as an installed app now, or known to be installed on this device. */
  readonly installed = computed(() => this.displayMode() === 'standalone' || this.installedHere());
  /** For the login form and the account menu: phones and tablets that do not have the app yet. */
  readonly showInstall = computed(() => this.mobile && !this.installed());
  /** For the settings: any device that does not have the app yet. */
  readonly canInstall = computed(() => !this.installed());
  /** The dialog with the steps for browsers without an install prompt (Safari on iPhone and iPad, Firefox...). */
  readonly instructionsVisible = signal(false);
  /** A new version was downloaded by the service worker and starts with the next reload. */
  readonly updateReady = signal(false);

  constructor() {
    if (!this.window) return;
    const listen = (target: EventTarget, type: string, handler: (event: Event) => void) => {
      target.addEventListener(type, handler);
      this.destroyRef.onDestroy(() => target.removeEventListener(type, handler));
    };

    listen(this.window, 'beforeinstallprompt', event => {
      // Keep the prompt for the app's own button instead of the browser's banner.
      event.preventDefault();
      this.installPrompt.set(event as BeforeInstallPromptEvent);
      // Chromium offers the prompt only when the app is not installed, so an earlier install was removed.
      this.setInstalledFlag(false);
    });
    listen(this.window, 'appinstalled', () => {
      this.installPrompt.set(null);
      this.instructionsVisible.set(false);
      this.setInstalledFlag(true);
    });

    for (const query of ['(display-mode: standalone)', '(display-mode: fullscreen)', '(display-mode: minimal-ui)']) {
      const media = this.window.matchMedia?.(query);
      if (media) listen(media, 'change', () => this.refreshDisplayMode());
    }
    this.refreshDisplayMode();
    void this.checkRelatedApps();
    this.watchUpdates();
  }

  /**
   * Installs the app: with the browser's own prompt where there is one, otherwise by opening the instructions for
   * this device.
   */
  async install(): Promise<PwaInstallResult> {
    const prompt = this.installPrompt();
    if (!prompt) {
      this.instructionsVisible.set(true);
      return 'instructions';
    }
    // A prompt can be shown only once; the browser sends a new one if it is dismissed.
    this.installPrompt.set(null);
    await prompt.prompt();
    const {outcome} = await prompt.userChoice;
    if (outcome === 'accepted') this.setInstalledFlag(true);
    return outcome;
  }

  /** Starts the version the service worker downloaded. */
  async applyUpdate(): Promise<void> {
    try {
      await this.swUpdate?.activateUpdate();
    } finally {
      this.window?.location.reload();
    }
  }

  private refreshDisplayMode() {
    const mode = this.readDisplayMode();
    this.displayMode.set(mode);
    // Opened from the home screen: remember it, so the browser tab on the same device stops offering the install.
    if (mode === 'standalone') this.setInstalledFlag(true);
  }

  private readDisplayMode(): PwaDisplayMode {
    const media = (query: string) => this.window?.matchMedia?.(query)?.matches ?? false;
    const standalone = media('(display-mode: standalone)') || media('(display-mode: fullscreen)')
      || media('(display-mode: minimal-ui)')
      // Safari on iPhone and iPad has no display-mode media query in older versions.
      || this.navigator.standalone === true
      // A trusted web activity, the Play Store wrapper of a PWA.
      || (this.document.referrer ?? '').startsWith('android-app://');
    return standalone ? 'standalone' : 'browser';
  }

  /** Chrome on Android also tells a browser tab whether the app is installed (manifest: related_applications). */
  private async checkRelatedApps() {
    if (!this.navigator.getInstalledRelatedApps) return;
    try {
      const apps = await this.navigator.getInstalledRelatedApps();
      if (apps.length) this.setInstalledFlag(true);
    } catch {
      // Not allowed here (e.g. in a frame): the other signals still work.
    }
  }

  private watchUpdates() {
    if (!this.swUpdate?.isEnabled) return;
    this.swUpdate.versionUpdates
      .pipe(filter((event): event is VersionReadyEvent => event.type === 'VERSION_READY'), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.updateReady.set(true));
    // The cached files no longer match the server's and cannot be repaired: start again from the network.
    this.swUpdate.unrecoverable.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.window?.location.reload());
    // An installed app stays open for days in the background: look for a new version each time it comes back.
    const onVisible = () => {
      if (this.document.visibilityState === 'visible') this.swUpdate?.checkForUpdate().catch(() => undefined);
    };
    this.document.addEventListener('visibilitychange', onVisible);
    this.destroyRef.onDestroy(() => this.document.removeEventListener('visibilitychange', onVisible));
  }

  private readInstalledFlag(): boolean {
    try {
      return localStorage.getItem(PWA_INSTALLED_KEY) === '1';
    } catch {
      return false;
    }
  }

  private setInstalledFlag(installed: boolean) {
    this.installedHere.set(installed);
    try {
      if (installed) localStorage.setItem(PWA_INSTALLED_KEY, '1');
      else localStorage.removeItem(PWA_INSTALLED_KEY);
    } catch {
      // Storage blocked (private mode): the flag lasts until the page is closed.
    }
  }
}
