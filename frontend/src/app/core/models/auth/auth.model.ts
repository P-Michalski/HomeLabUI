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

/** What the sign-in page may offer before anyone signs in. */
export interface AuthFeatures {
  /** The server can send password-reset links by e-mail (an administrator set up the mail server). */
  passwordResetByEmail: boolean;
}

/** The login, e-mail and password that replace the built-in administrator's first-start credentials. */
export interface InitialCredentialsRequest {
  username: string;
  email: string;
  password: string;
}
