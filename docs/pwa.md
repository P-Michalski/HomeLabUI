# Installable app (PWA)

HomeLabUI can be installed on a phone, tablet or computer as a Progressive Web App: it opens from the home screen in its
own window, without the browser's address bar, and starts from the files it keeps even when the network is slow.

## What is in the app

| Part | Where |
| --- | --- |
| Manifest (name, colours, icons, shortcuts) | `frontend/public/manifest.webmanifest`, linked from `frontend/src/index.html` |
| Icons, made from the logo's mark (without the name) | `frontend/public/icons/` (`icon-*` for any shape, `maskable-*` for Android's masks, `apple-touch-icon.png` for iPhone and iPad), `frontend/public/favicon.ico` and `favicon.png` |
| Logos shown in the app | `frontend/public/brand/`: `logo-horizontal(-dark).png` (name on the right) in the side and top bars, `logo-stacked(-dark).png` (name below) on the sign-in pages, `logo-mark.png` (the mark alone); the `-dark` files are used with the dark theme |
| Service worker | `frontend/public/sw.js`, a wrapper around Angular's `ngsw-worker.js`, configured by `frontend/ngsw-config.json`; registered by `provideServiceWorker` in `app.config.ts`, only in production builds |
| `PwaService` | `frontend/src/app/core/services/pwa/pwa.service.ts`: device and install detection, the browser's install prompt, updates |
| Install button | `app-pwa-install-button`: on the login form, in the account menu and on the Appearance page |
| Instructions and the "new version" notice | `app-pwa`, loaded in the app's root the first time it is needed |
| Settings card | `app-pwa-settings` on the Appearance page (`/options`): device, how the app is open, whether it is installed, HTTPS and the service worker |

The service worker keeps only the app's own files. Requests to `/api/*` never go through it (see `sw.js`), so data, sign-in and the live stream behave exactly as without it.

## Detection

`PwaService` tells:

- **the device**: iPhone/iPad (including iPadOS, which presents itself as a Mac), Android or a computer, and whether it is
  a phone or tablet. The install button on the login form and in the account menu is shown on phones and tablets only;
  the Appearance page offers it on every device.
- **whether the app is open as an installed app**: the `display-mode` media query (`standalone`, `fullscreen`,
  `minimal-ui`), `navigator.standalone` on iOS, or an `android-app://` referrer (Play Store wrapper).
- **whether the app is installed on this device**: it is open as an app, the browser reported `appinstalled`, the
  install prompt was accepted, or Chrome's `navigator.getInstalledRelatedApps()` finds it. This is remembered in the
  browser (`localStorage`, key `pwa_installed`), so the browser tab on the same device stops offering the install too.
  When Chromium offers the install prompt again, the app was removed, and the flag is cleared.

On iPhone and iPad the installed app and Safari keep separate storage, and Safari has no install events, so Safari
cannot know about an earlier install: the button stays until the app is opened from the home screen.

## Installing

- **Android (Chrome, Edge, Samsung Internet) and computers (Chrome, Edge)**: the button opens the browser's own install
  prompt. If the browser has not offered one (yet), the button shows the steps through the browser menu.
- **iPhone and iPad (Safari)**: there is no install prompt; the button shows the steps: Share, then *Add to Home Screen*.
- **Firefox on Android** installs through its menu (*Install*); Firefox on computers does not install web apps.

## What the device needs

Browsers install apps and run service workers only on **HTTPS addresses whose certificate the device trusts** (or on
`localhost`). With the default `HOMELABUI_TLS=internal`, Caddy's own certificate authority signs the certificate, so
each phone first has to trust it:

1. Download the root certificate from `https://<address>/homelabui-ca.crt` (the install instructions link to it when
   the connection is not trusted).
2. Install it as a trusted certificate:
   - **Android**: Settings → Security → Encryption & credentials → Install a certificate → CA certificate.
   - **iPhone/iPad**: open the downloaded profile in Settings → *Profile Downloaded* → Install, then turn it on in
     Settings → General → About → Certificate Trust Settings.
3. Open HomeLabUI again over HTTPS, preferably by a name the local DNS resolves rather than an IP address, and install.

The phone also has to reach the HomeLabUI address: on the home network, or from outside through a VPN (WireGuard,
Tailscale...) or a public domain with a Let's Encrypt certificate (`HOMELABUI_TLS=<e-mail>`).

## Updates

After a new version is deployed, the service worker downloads it in the background (on start and each time the app
comes back to the foreground) and HomeLabUI shows *A new version is ready* with a **Reload** button. Caddy serves
`sw.js`, `ngsw-worker.js`, `ngsw.json` and `index.html` with `Cache-Control: no-cache`, so browsers always see a new
version.

## Changing the icons

The icons are generated from the logo's mark (`brand/logo-mark.png`): a transparent background for `icon-*`, the logo at 66 % on white for
`maskable-*` (Android crops these to a circle or a rounded square) and at 80 % on white for `apple-touch-icon.png`.
`favicon.png` (96 px) and `favicon.ico` (16–48 px) are the mark on a transparent background. Keep the file names, or update
`manifest.webmanifest`, `index.html` and `ngsw-config.json` to match.

## Testing locally

[docs/pwa-local-testing.md](pwa-local-testing.md) (Polish) walks through a production build served by
`npm run serve:pwa`, DevTools checks, installing on a computer, Android (`adb reverse`) and iPhone (mkcert), offline start,
updates and resetting.
