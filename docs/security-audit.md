# Security review (November 2026)

A review of HomeLabUI against the OWASP Top 10 (2021). It covers the backend (Spring Boot), the frontend (Angular) and the way the app is meant to be deployed. Each finding has a severity, what was found, and what was done about it.

Severity: **High** means it allows taking over an account or reading secrets; **Medium** weakens a protection that matters in practice; **Low** is hardening.

> **Later change:** sign-in with GitHub and Google was removed from the app altogether, so findings 1 and 3 (and the OAuth parts of 5, 6 and 8) no longer apply. The first administrator now starts with fixed, documented credentials that must be replaced at the first sign-in, and the mail server is set in the app instead of `MAIL_*` variables. See `installation.md`.
>
> **Host agents** were added after this review. Their protections (one-time install codes, hashed tokens, checksums, permissions set on the host) are described in [Host agents](agents.md#security).

## Findings and fixes

| # | OWASP | Severity | Finding | Status |
|---|---|---|---|---|
| 1 | A07 Identification and authentication failures | **High** | A GitHub or Google sign-in was linked to any existing account with the same e-mail address. GitHub does not promise that the e-mail on a profile is verified, so someone could put another user's address on their GitHub profile and sign in to that user's account, including an administrator's. | Fixed: an account is only signed in to through the provider it was created with. A mismatch is refused, logged as a failed sign-in, and the login page explains it. |
| 2 | A02 Cryptographic failures | **Medium** | Secrets in the database (integration logins, notification tokens, the TOTP secret) were encrypted with `Cipher.getInstance("AES")`, which is AES in ECB mode: no IV, so equal secrets gave equal ciphertexts, and no integrity check. | Fixed: AES-GCM with a random 12-byte IV and a 128-bit tag, stored as `v2:…`. Old values are still read and are re-encrypted on the next save. The key length is checked at startup. |
| 3 | A07 / A04 Insecure design | **Medium** | After a GitHub or Google sign-in, the access token was put in the address (`/oauth2-redirect?token=…`), where it stays in browser history and proxy logs. The provider sign-in also skipped two-step login. | Fixed: the address carries a one-time code (60 s, single use, 5 tries for the two-step code), which the app exchanges with a POST that also asks for the two-step code. The page removes the code from the address bar. |
| 4 | A06 Vulnerable and outdated components | **Medium** | `npm audit` reported 6 high-severity advisories in Angular 21.1 (XSS in i18n attribute bindings, a sanitization bypass in two-way bindings, a DoS in `formatDate`). | Fixed: Angular updated to 21.2.26; `npm audit --omit=dev` reports 0 vulnerabilities. |
| 5 | A07 | **Medium** | Only `/api/auth/login` was rate limited. Registration, password-reset requests (which send e-mail) and password resets were not. | Fixed: the same per-address limit (5 per minute) now covers register, forgot-password, reset-password and the OAuth code exchange. |
| 6 | A01 Broken access control | **Low** | Anyone who could reach the app could create an account, by the form or by a first GitHub/Google sign-in. New accounts see nothing by default, but in a homelab the owner usually wants to close sign-ups. | Fixed: accounts are made only by an administrator or from a one-time invitation link (also for a first GitHub/Google sign-in); open sign-up is gone. |
| 7 | A05 Security misconfiguration | **Low** | API answers had only Spring Security's default headers. | Added: `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`, `Referrer-Policy: no-referrer`, a `Permissions-Policy`, and HSTS on HTTPS. |
| 8 | A07 | Low | The OAuth sign-in redirect turned a 401 into a token refresh in the frontend, which would have signed the user out on a wrong two-step code. | Fixed: 401 answers from `/api/auth/*` are never treated as an expired session. |

## Already in place (checked, no change needed)

- **Passwords** are hashed with BCrypt; the policy asks for 8+ characters with upper and lower case, a digit and a symbol. Login errors do not tell whether an account exists, and password-reset requests always answer the same.
- **Sessions** (since #76): refresh tokens are random, rotated on every use, stored only as SHA-256 hashes, sent in an `HttpOnly`, `SameSite=Strict` cookie limited to `/api/auth`, and never returned in a response body. Access tokens live 15 minutes and stop working as soon as their session is ended.
- **Two-step login** (since #76): TOTP codes are accepted once; backup codes are single use and stored as BCrypt hashes.
- **Secrets and key rotation**: integration secrets carry their age, a known or reported expiry and an optional rotation policy; expired, expiring and overdue secrets reach the problem log. A rotation is tested against the service before it is saved. Stored values name their encryption key (`v3:<key id>:`, the ID being the first 4 bytes of the key's SHA-256), so the key can be replaced without downtime: previous keys are only read, and re-encrypting rewrites every value with the current key, each only if it did not change meanwhile.
- **Passkeys**: WebAuthn sign-ins are checked with webauthn4j against a random one-time challenge (five minutes, kept in memory), the configured origins and relying-party ID, with user verification required. A signature counter that does not go up is refused and recorded as a possibly cloned key. Only public keys are stored. The passkey endpoints share the sign-in rate limit. Administrators can require two-step login; the JWT filter then allows only the account's own security settings until it is set up.
- **Access control**: every widget, integration and dashboard request checks the owner and the integration permission on the server; widget actions also need the execute permission. Administrator endpoints use `@PreAuthorize("hasRole('ADMIN')")`.
- **Injection**: database access goes through JPA with parameters; the audit log search escapes `%` and `_`. Values that end up in service URLs (container, device, datastore, disk IDs, automation entity IDs) are checked against strict patterns first.
- **SSRF**: custom widgets may only call relative paths on their integration's own address; non-administrators can only add notification channels for well-known public services (#72).
- **Secrets in the browser**: integration details never return passwords, keys or tokens (only whether one is set); this was checked for every new integration.
- **Logging and monitoring** (since #76): sign-ins (also failed ones), account and administration changes, integration changes, widget actions and automations are in the audit log with address and browser.
- **CORS** allows only the configured origins; behind the recommended reverse proxy, app and API share one origin.

## Not changed, and why

- **CSRF protection is off.** The API authenticates with a bearer token in a header, which a cross-site request cannot add. The refresh cookie is `SameSite=Strict` and only sent to `/api/auth`.
- **The access token is kept in `localStorage`.** That exposes it to XSS, but it lives 15 minutes and is bound to a session that can be ended. Angular escapes all bound values, and the CSP of the app (set by the reverse proxy, see `deployment.md`) is the main defence.
- **Integration TLS checks can be turned off per integration** ("ignore TLS errors"). Homelab services mostly use self-signed certificates; it is off by default except for Proxmox, TrueNAS and PBS, which ship with self-signed certificates.

## Recommended deployment settings

- Serve the app over HTTPS and set `COOKIE_SECURE=true`.
- Set `TRUSTED_PROXIES` to the reverse proxy's address, so the login limit and the audit log see the real client address.
- Use a random `JWT_SECRET` of at least 32 characters and an `ENCRYPTION_KEY` of exactly 32 characters (AES-256). Keep both out of the repository.
- Make accounts from **Users** (administrators only): by hand, or with a one-time invitation link. Give ordinary users access only to the integrations they need.
- Add a Content-Security-Policy for the frontend in the reverse proxy, for example `default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'`.
