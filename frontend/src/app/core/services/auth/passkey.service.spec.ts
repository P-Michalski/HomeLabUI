import {credentialToJson, fromBase64Url, passkeyCancelled, toBase64Url} from './passkey.service';

const bytes = (...values: number[]) => new Uint8Array(values).buffer;

describe('passkey helpers', () => {
  it('writes and reads Base64URL without padding', () => {
    const data = bytes(0xfb, 0xff, 0xbf, 0x00, 0x10);

    expect(toBase64Url(data)).toBe('-_-_ABA');
    expect(new Uint8Array(fromBase64Url('-_-_ABA'))).toEqual(new Uint8Array(data));
    expect(toBase64Url(fromBase64Url('AQID'))).toBe('AQID');
  });

  it('turns a new passkey into the JSON the server reads', () => {
    const credential = {
      id: 'AQI', rawId: bytes(1, 2), type: 'public-key',
      response: {clientDataJSON: bytes(3), attestationObject: bytes(4), getTransports: () => ['internal', 'hybrid']},
      getClientExtensionResults: () => ({}),
    } as unknown as PublicKeyCredential;

    expect(credentialToJson(credential)).toEqual({
      id: 'AQI', rawId: 'AQI', type: 'public-key',
      response: {clientDataJSON: 'Aw', attestationObject: 'BA', transports: ['internal', 'hybrid']},
      clientExtensionResults: {},
    });
  });

  it('turns a sign-in into the JSON the server reads', () => {
    const credential = {
      id: 'AQI', rawId: bytes(1, 2), type: 'public-key',
      response: {clientDataJSON: bytes(3), authenticatorData: bytes(5), signature: bytes(6), userHandle: bytes(7)},
      getClientExtensionResults: () => ({}),
    } as unknown as PublicKeyCredential;

    expect(credentialToJson(credential)['response']).toEqual({clientDataJSON: 'Aw', authenticatorData: 'BQ', signature: 'Bg', userHandle: 'Bw'});
  });

  it('treats a closed prompt as no error', () => {
    expect(passkeyCancelled(new DOMException('closed', 'NotAllowedError'))).toBe(true);
    expect(passkeyCancelled(new DOMException('exists', 'InvalidStateError'))).toBe(false);
    expect(passkeyCancelled({status: 401})).toBe(false);
  });
});
