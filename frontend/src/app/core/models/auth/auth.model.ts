export interface AuthResponse {
  token?: string;
  refreshToken?: string;
  mfaRequired: boolean;
}

export interface LoginRequest {
  login: string;
  password: string;
  mfaCode?: string;
}

export interface RegisterRequest {
  email: string;
  username: string;
  password: string;
  /** The token from the invitation link. */
  invitationToken: string;
}

export interface ForgotPasswordRequest {
  email: string;
}

export interface ResetPasswordRequest {
  token: string;
  newPassword: string;
}
