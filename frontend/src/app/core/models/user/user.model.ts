export type UserRole = 'USER' | 'ADMIN';

export type AuthProvider = 'LOCAL' | 'GOOGLE' | 'GITHUB';

export interface UserResponse {
  id?: string;
  email: string;
  username: string;
  firstName: string;
  lastName: string;
  avatarUrl?: string;
  description?: string;
  locale?: string;
  role: UserRole;
  provider: AuthProvider;
  mfaEnabled: boolean;
  enabled: boolean;
  locked: boolean;
}


