import {inject, Injectable} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {from, map, Observable, switchMap} from 'rxjs';
import {environment} from '../../../../environments/environment';
import {AuthResponse} from '../../models/auth/auth.model';
import {AuthService} from './auth.service';

export interface PasskeyInfo {
  id: string;
  name: string;
  createdAt: string;
  lastUsedAt: string | null;
  /** Backed up, for example in a password manager or a cloud keychain. */
  synced: boolean | null;
  transports: string[];
  /** On a hardware security key, such as a YubiKey. */
  securityKey?: boolean;
}

/** The server's options: WebAuthn JSON with binary values as Base64URL. */
interface CreationOptionsJson {
  challenge: string;
  rp: {id: string; name: string};
  user: {id: string; name: string; displayName: string};
  pubKeyCredParams: {type: 'public-key'; alg: number}[];
  timeout: number;
  attestation: AttestationConveyancePreference;
  authenticatorSelection: AuthenticatorSelectionCriteria & {authenticatorAttachment?: AuthenticatorAttachment | null};
  excludeCredentials: {type: 'public-key'; id: string; transports: string[]}[];
  /** "security-key" asks the browser to go straight to a USB or NFC key. */
  hints?: string[];
}

interface LoginOptionsJson {
  challengeId: string;
  publicKey: {challenge: string; rpId: string; timeout: number; userVerification: UserVerificationRequirement};
}

export function toBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64Url(text: string): ArrayBuffer {
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(text.length / 4) * 4, '=');
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

/** A PublicKeyCredential the way PublicKeyCredential.toJSON() writes it, which is what the server reads. */
export function credentialToJson(credential: PublicKeyCredential): Record<string, unknown> {
  const response = credential.response as AuthenticatorAttestationResponse & AuthenticatorAssertionResponse;
  const json: Record<string, unknown> = {clientDataJSON: toBase64Url(response.clientDataJSON)};
  if ('attestationObject' in response && response.attestationObject) {
    json['attestationObject'] = toBase64Url(response.attestationObject);
    json['transports'] = typeof response.getTransports === 'function' ? response.getTransports() : [];
  } else {
    json['authenticatorData'] = toBase64Url(response.authenticatorData);
    json['signature'] = toBase64Url(response.signature);
    if (response.userHandle) json['userHandle'] = toBase64Url(response.userHandle);
  }
  return {
    id: credential.id,
    rawId: toBase64Url(credential.rawId),
    type: credential.type,
    response: json,
    clientExtensionResults: credential.getClientExtensionResults?.() ?? {},
  };
}

/**
 * Passkeys: signing in without a password, and the passkeys of the signed-in account. The browser and the
 * device (or password manager) do the cryptography; this only turns the server's options into the shapes the
 * WebAuthn API takes and back.
 */
@Injectable({providedIn: 'root'})
export class PasskeyService {
  private http = inject(HttpClient);
  private auth = inject(AuthService);
  private authUrl = `${environment.apiUrl}/auth/passkey`;
  private mineUrl = `${environment.apiUrl}/users/me/passkeys`;

  /** Whether this browser can use passkeys at all (it needs a secure origin: HTTPS or localhost). */
  supported(): boolean {
    return typeof window !== 'undefined' && !!window.PublicKeyCredential && !!navigator.credentials && window.isSecureContext;
  }

  /**
   * Signs in with any passkey the browser offers. With securityKey the browser goes straight to asking for a
   * hardware key (a YubiKey on USB or NFC) instead of showing the device's own passkeys first; browsers that do
   * not know the hint show their usual prompt, which also offers a security key.
   */
  signIn(securityKey = false): Observable<AuthResponse> {
    return this.http.post<LoginOptionsJson>(`${this.authUrl}/options`, {}).pipe(
      switchMap(options => from(navigator.credentials.get({
        publicKey: {
          challenge: fromBase64Url(options.publicKey.challenge),
          rpId: options.publicKey.rpId,
          timeout: options.publicKey.timeout,
          userVerification: options.publicKey.userVerification,
          ...(securityKey ? {hints: ['security-key']} : {}),
        } as PublicKeyCredentialRequestOptions,
      }) as Promise<PublicKeyCredential>).pipe(map(credential => ({options, credential})))),
      switchMap(({options, credential}) => this.http.post<AuthResponse>(`${this.authUrl}/login`,
        {challengeId: options.challengeId, credential: credentialToJson(credential)}, {withCredentials: true})),
      switchMap(response => {
        this.auth.setSession(response.token!);
        return this.auth.fetchCurrentUser().pipe(map(() => response));
      }),
    );
  }

  list(): Observable<PasskeyInfo[]> {
    return this.http.get<PasskeyInfo[]>(this.mineUrl);
  }

  /** Adds a passkey, or with securityKey one on a hardware security key such as a YubiKey. */
  add(name: string, securityKey = false): Observable<PasskeyInfo> {
    return this.http.post<CreationOptionsJson>(`${this.mineUrl}/options`, {securityKey}).pipe(
      switchMap(options => from(navigator.credentials.create({
        publicKey: {
          challenge: fromBase64Url(options.challenge),
          rp: options.rp,
          user: {id: fromBase64Url(options.user.id), name: options.user.name, displayName: options.user.displayName},
          pubKeyCredParams: options.pubKeyCredParams,
          timeout: options.timeout,
          attestation: options.attestation,
          authenticatorSelection: selection(options.authenticatorSelection),
          excludeCredentials: options.excludeCredentials.map(existing => ({
            type: existing.type, id: fromBase64Url(existing.id), transports: existing.transports as AuthenticatorTransport[],
          })),
          ...(options.hints?.length ? {hints: options.hints} : {}),
        } as PublicKeyCredentialCreationOptions,
      }) as Promise<PublicKeyCredential>)),
      switchMap(credential => this.http.post<PasskeyInfo>(this.mineUrl, {name, credential: credentialToJson(credential)})),
    );
  }

  rename(id: string, name: string): Observable<PasskeyInfo> {
    return this.http.put<PasskeyInfo>(`${this.mineUrl}/${id}`, {name});
  }

  remove(id: string): Observable<void> {
    return this.http.delete<void>(`${this.mineUrl}/${id}`);
  }
}

/** The authenticator selection without an empty attachment, which the browser would reject as an unknown value. */
function selection(criteria: CreationOptionsJson['authenticatorSelection']): AuthenticatorSelectionCriteria {
  const {authenticatorAttachment, ...rest} = criteria;
  return authenticatorAttachment ? {...rest, authenticatorAttachment} : rest;
}

/** True when the person closed the browser's passkey prompt or it timed out: nothing to report as an error. */
export function passkeyCancelled(error: unknown): boolean {
  return error instanceof DOMException && (error.name === 'NotAllowedError' || error.name === 'AbortError');
}
