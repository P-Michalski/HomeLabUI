import {Component, computed, inject, OnInit, signal} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {HttpErrorResponse} from '@angular/common/http';
import {TranslatePipe, TranslateService} from '@ngx-translate/core';
import {ButtonModule} from 'primeng/button';
import {DialogModule} from 'primeng/dialog';
import {TooltipModule} from 'primeng/tooltip';
import {
  CreateUserRequest, IntegrationAccess, Invitation, ManagedUser, UserAdminService,
} from '../../core/services/user/user-admin.service';
import {AuthService} from '../../core/services/auth/auth.service';
import {UserRole} from '../../core/models/user/user.model';
import {widgetLocale} from '../../core/i18n/widget-text';

/** A link the administrator copies and hands over: shown once, after it is made. */
interface ShownLink {
  title: string;
  hint: string;
  link: string;
}

/**
 * User management for administrators: accounts (role, disabled, locked, access to integrations, deleting),
 * accounts made by hand with a link to set the password, and invitation links. Nobody can sign up without one.
 */
@Component({
  selector: 'app-users-page',
  standalone: true,
  imports: [FormsModule, TranslatePipe, ButtonModule, DialogModule, TooltipModule],
  templateUrl: './users-page.component.html',
})
export class UsersPageComponent implements OnInit {
  private api = inject(UserAdminService);
  private translate = inject(TranslateService);
  private auth = inject(AuthService);

  readonly roles: UserRole[] = ['USER', 'ADMIN'];
  readonly validities = [1, 3, 7, 14, 30];

  tab = signal<'users' | 'invitations'>('users');
  users = signal<ManagedUser[]>([]);
  invitations = signal<Invitation[]>([]);
  loading = signal(true);
  error = signal<string | null>(null);
  busy = signal<string | null>(null);
  query = signal('');

  readonly me = computed(() => this.auth.currentUser()?.username ?? null);
  readonly shownUsers = computed(() => {
    const words = this.query().toLowerCase().split(/\s+/).filter(Boolean);
    return this.users()
      .filter(user => words.every(word => [user.username, user.email, user.firstName ?? '', user.lastName ?? ''].join(' ').toLowerCase().includes(word)))
      .sort((a, b) => Number(b.role === 'ADMIN') - Number(a.role === 'ADMIN') || a.username.localeCompare(b.username));
  });
  readonly pendingInvitations = computed(() => this.invitations().filter(invitation => invitation.status === 'PENDING').length);

  // Dialogs
  createOpen = signal(false);
  newUser: CreateUserRequest = this.emptyUser();
  inviteOpen = signal(false);
  invite = {email: '', role: 'USER' as UserRole, validDays: 7};
  dialogError = signal<string | null>(null);
  shownLink = signal<ShownLink | null>(null);
  copied = signal(false);
  accessFor = signal<ManagedUser | null>(null);
  access = signal<IntegrationAccess[]>([]);
  deleting = signal<ManagedUser | null>(null);

  ngOnInit() {
    this.load();
  }

  load() {
    this.loading.set(true);
    this.api.list().subscribe({
      next: users => {
        this.users.set(users);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('APP.USERS.LOAD_FAILED');
        this.loading.set(false);
      },
    });
    this.api.listInvitations().subscribe({next: invitations => this.invitations.set(invitations), error: () => undefined});
  }

  isMe(user: ManagedUser): boolean {
    return user.username === this.me();
  }

  displayName(user: ManagedUser): string {
    const full = [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
    return full || user.username;
  }

  initials(user: ManagedUser): string {
    return this.displayName(user).split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase();
  }

  date(value: string | null): string {
    return value ? new Date(value).toLocaleString(widgetLocale(), {dateStyle: 'medium', timeStyle: 'short'}) : '—';
  }

  // Account changes

  setRole(user: ManagedUser, role: UserRole) {
    if (role === user.role) return;
    this.change(user, {role});
  }

  toggleEnabled(user: ManagedUser) {
    this.change(user, {enabled: !user.enabled});
  }

  toggleLocked(user: ManagedUser) {
    this.change(user, {locked: !user.locked});
  }

  toggleTwoStepRequired(user: ManagedUser) {
    this.change(user, {twoStepRequired: !user.twoStepRequired});
  }

  hasTwoStep(user: ManagedUser): boolean {
    return !!user.mfaEnabled || (user.passkeys ?? 0) > 0;
  }

  resetTwoStep(user: ManagedUser) {
    if (!confirm(this.translate.instant('APP.USERS.TWO_STEP_RESET_CONFIRM', {name: user.username}))) return;
    this.busy.set(user.id);
    this.api.resetTwoStep(user.id).subscribe({
      next: saved => {
        this.users.update(list => list.map(item => item.id === saved.id ? saved : item));
        this.busy.set(null);
      },
      error: error => {
        this.busy.set(null);
        this.error.set(this.messageOf(error));
      },
    });
  }

  private change(user: ManagedUser, change: Partial<ManagedUser>) {
    this.busy.set(user.id);
    this.api.update(user.id, change).subscribe({
      next: saved => {
        this.users.update(list => list.map(item => item.id === saved.id ? saved : item));
        this.busy.set(null);
      },
      error: error => {
        this.busy.set(null);
        this.error.set(this.messageOf(error));
        this.load();
      },
    });
  }

  resetLink(user: ManagedUser) {
    this.busy.set(user.id);
    this.api.passwordResetLink(user.id).subscribe({
      next: response => {
        this.busy.set(null);
        this.show({title: 'APP.USERS.RESET_TITLE', hint: 'APP.USERS.RESET_HINT', link: response.resetLink});
      },
      error: error => {
        this.busy.set(null);
        this.error.set(this.messageOf(error));
      },
    });
  }

  confirmDelete() {
    const user = this.deleting();
    if (!user) return;
    this.busy.set(user.id);
    this.api.delete(user.id).subscribe({
      next: () => {
        this.users.update(list => list.filter(item => item.id !== user.id));
        this.deleting.set(null);
        this.busy.set(null);
      },
      error: error => {
        this.busy.set(null);
        this.deleting.set(null);
        this.error.set(this.messageOf(error));
      },
    });
  }

  // Creating accounts and invitations

  openCreate() {
    this.newUser = this.emptyUser();
    this.dialogError.set(null);
    this.createOpen.set(true);
  }

  create() {
    this.dialogError.set(null);
    this.api.create(this.newUser).subscribe({
      next: created => {
        this.users.update(list => [...list, created.user]);
        this.createOpen.set(false);
        this.show({title: 'APP.USERS.CREATED_TITLE', hint: 'APP.USERS.CREATED_HINT', link: created.setupLink});
      },
      error: error => this.dialogError.set(this.messageOf(error)),
    });
  }

  openInvite() {
    this.invite = {email: '', role: 'USER', validDays: 7};
    this.dialogError.set(null);
    this.inviteOpen.set(true);
  }

  sendInvite() {
    this.dialogError.set(null);
    this.api.invite(this.invite.email.trim() || null, this.invite.role, this.invite.validDays).subscribe({
      next: created => {
        this.invitations.update(list => [created.invitation, ...list]);
        this.inviteOpen.set(false);
        this.show({
          title: 'APP.USERS.INVITE_TITLE',
          hint: created.invitation.email ? 'APP.USERS.INVITE_HINT_EMAIL' : 'APP.USERS.INVITE_HINT_LINK',
          link: created.link,
        });
      },
      error: error => this.dialogError.set(this.messageOf(error)),
    });
  }

  revoke(invitation: Invitation) {
    this.api.revoke(invitation.id).subscribe({
      next: () => this.invitations.update(list => list.map(item => item.id === invitation.id ? {...item, status: 'REVOKED'} : item)),
      error: error => this.error.set(this.messageOf(error)),
    });
  }

  private show(link: ShownLink) {
    this.copied.set(false);
    this.shownLink.set(link);
  }

  copyLink() {
    const link = this.shownLink()?.link;
    if (!link) return;
    navigator.clipboard?.writeText(link).then(() => this.copied.set(true), () => undefined);
  }

  // Access to integrations

  openAccess(user: ManagedUser) {
    this.access.set([]);
    this.dialogError.set(null);
    this.accessFor.set(user);
    this.api.access(user.id).subscribe({
      next: access => this.access.set(access),
      error: error => this.dialogError.set(this.messageOf(error)),
    });
  }

  setAccess(item: IntegrationAccess, field: 'canRead' | 'canExecute', value: boolean) {
    this.access.update(list => list.map(entry => {
      if (entry.integrationId !== item.integrationId) return entry;
      const next = {...entry, [field]: value};
      // Using an integration needs seeing it; not seeing it means not using it either.
      if (field === 'canExecute' && value) next.canRead = true;
      if (field === 'canRead' && !value) next.canExecute = false;
      return next;
    }));
  }

  setAllAccess(read: boolean, execute: boolean) {
    this.access.update(list => list.map(entry => ({...entry, canRead: read || execute, canExecute: execute})));
  }

  saveAccess() {
    const user = this.accessFor();
    if (!user) return;
    this.api.updateAccess(user.id, this.access()).subscribe({
      next: () => this.accessFor.set(null),
      error: error => this.dialogError.set(this.messageOf(error)),
    });
  }

  private emptyUser(): CreateUserRequest {
    return {email: '', username: '', role: 'USER', firstName: '', lastName: ''};
  }

  /** The server's message when it explains what went wrong (taken name, own account...), else a general one. */
  private messageOf(error: unknown): string {
    if (error instanceof HttpErrorResponse && error.status === 400) {
      const body = error.error as {message?: string; errors?: Record<string, string>} | null;
      const known: Record<string, string> = {
        'Email is already in use': 'APP.USERS.ERR_EMAIL_TAKEN',
        'An account with this e-mail already exists.': 'APP.USERS.ERR_EMAIL_TAKEN',
        'Username is already in use': 'APP.USERS.ERR_USERNAME_TAKEN',
      };
      if (body?.message && known[body.message]) return known[body.message];
      if (body?.errors) return 'APP.USERS.ERR_FORM';
      return body?.message || 'COMMON.ERRORS.GENERIC_ERROR';
    }
    return 'COMMON.ERRORS.GENERIC_ERROR';
  }
}
