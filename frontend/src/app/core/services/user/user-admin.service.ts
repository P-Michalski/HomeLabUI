import {inject, Injectable} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Observable} from 'rxjs';
import {environment} from '../../../../environments/environment';
import {UserRole} from '../../models/user/user.model';

/** An account as the administrator's list shows it. */
export interface ManagedUser {
  id: string;
  username: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  role: UserRole;
  provider: 'LOCAL' | 'GOOGLE' | 'GITHUB';
  enabled: boolean;
  locked: boolean;
  lastLogin: string | null;
  createdAt: string | null;
  mfaEnabled?: boolean;
  passkeys?: number;
  /** The administrator requires two-step login of the account. */
  twoStepRequired?: boolean;
  twoStepSetupRequired?: boolean;
}

export interface CreateUserRequest {
  email: string;
  username: string;
  role: UserRole;
  firstName?: string;
  lastName?: string;
}

export interface CreatedUser {
  user: ManagedUser;
  setupLink: string;
  setupLinkExpiresAt: string;
}

export type InvitationStatus = 'PENDING' | 'USED' | 'EXPIRED' | 'REVOKED';

export interface Invitation {
  id: string;
  email: string | null;
  role: UserRole;
  status: InvitationStatus;
  createdBy: string | null;
  createdAt: string;
  expiresAt: string;
  usedAt: string | null;
  usedBy: string | null;
}

export interface CreatedInvitation {
  invitation: Invitation;
  link: string;
}

export interface InvitationInfo {
  email: string | null;
  role: UserRole;
  expiresAt: string;
}

export interface IntegrationAccess {
  integrationId: string;
  name: string;
  type: string;
  canRead: boolean;
  canExecute: boolean;
}

/** The administrator's user management: accounts, invitations and who may use which integration. */
@Injectable({providedIn: 'root'})
export class UserAdminService {
  private http = inject(HttpClient);
  private users = `${environment.apiUrl}/users`;
  private invitations = `${environment.apiUrl}/invitations`;

  list(): Observable<ManagedUser[]> {
    return this.http.get<ManagedUser[]>(this.users);
  }

  create(request: CreateUserRequest): Observable<CreatedUser> {
    return this.http.post<CreatedUser>(this.users, request);
  }

  update(id: string, change: Partial<Pick<ManagedUser, 'role' | 'enabled' | 'locked' | 'twoStepRequired'>>): Observable<ManagedUser> {
    return this.http.put<ManagedUser>(`${this.users}/${id}`, change);
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.users}/${id}`);
  }

  /** Turns off the user's two-step login and removes their passkeys, for a lost phone or key. */
  resetTwoStep(id: string): Observable<ManagedUser> {
    return this.http.post<ManagedUser>(`${this.users}/${id}/two-step/reset`, {});
  }

  passwordResetLink(id: string): Observable<{resetLink: string}> {
    return this.http.post<{resetLink: string}>(`${this.users}/${id}/password-reset-request`, {});
  }

  access(id: string): Observable<IntegrationAccess[]> {
    return this.http.get<IntegrationAccess[]>(`${this.users}/${id}/access`);
  }

  updateAccess(id: string, access: IntegrationAccess[]): Observable<IntegrationAccess[]> {
    return this.http.put<IntegrationAccess[]>(`${this.users}/${id}/access`, {
      access: access.map(({integrationId, canRead, canExecute}) => ({integrationId, canRead, canExecute})),
    });
  }

  listInvitations(): Observable<Invitation[]> {
    return this.http.get<Invitation[]>(this.invitations);
  }

  invite(email: string | null, role: UserRole, validDays: number): Observable<CreatedInvitation> {
    return this.http.post<CreatedInvitation>(this.invitations, {email: email || null, role, validDays});
  }

  revoke(id: string): Observable<void> {
    return this.http.delete<void>(`${this.invitations}/${id}`);
  }

  /** Public: what an invitation link is for, before signing up with it. */
  describeInvitation(token: string): Observable<InvitationInfo> {
    return this.http.get<InvitationInfo>(`${environment.apiUrl}/auth/invitations/${encodeURIComponent(token)}`);
  }

  /** Public: puts the invitation in a short cookie before the browser goes to GitHub or Google. */
  startProviderSignUp(token: string): Observable<void> {
    return this.http.post<void>(`${environment.apiUrl}/auth/invitations/${encodeURIComponent(token)}/oauth`, {}, {withCredentials: true});
  }
}
