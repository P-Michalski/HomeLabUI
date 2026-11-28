export type UserRole = 'USER' | 'ADMIN';

export type AuthProvider = 'LOCAL';

export interface UserResponse {
  id?: string;
  email: string;
  username: string;
  firstName: string;
  lastName: string;
  avatarUrl?: string;
  description?: string;
  locale?: string;
  /** The appearance saved on the account, as JSON; see ThemeService. */
  themeConfig?: string | null;
  role: UserRole;
  provider: AuthProvider;
  mfaEnabled: boolean;
  enabled: boolean;
  locked: boolean;
  /** Whether the first-login tour was finished or skipped. */
  onboardingCompleted?: boolean;
  passkeys?: number;
  /** An administrator requires two-step login of the account. */
  twoStepRequired?: boolean;
  /** Required but not set up yet: until it is, only the security settings work. */
  twoStepSetupRequired?: boolean;
  /** The built-in administrator still has the first-start credentials and must replace them first. */
  credentialsChangeRequired?: boolean;
}


