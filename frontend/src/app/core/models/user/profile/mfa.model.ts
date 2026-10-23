export interface MfaSetupResponse {
  qrCodeUri: string;
}

export interface MfaEnableRequest {
  code: string;
}
