import {computed, inject, Injectable, signal} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {environment} from '../../../environments/environment';
import {AuthService} from './auth/auth.service';
import {UserResponse} from '../models/user/user.model';

/** One stop of the tour: what to point at (a `data-tour` name) and what to say. Without a target it is centred. */
export interface TourStep {
  id: string;
  target?: string;
  /** The target is in the side navigation, which is a drawer on narrow screens and has to be opened. */
  inSidebar?: boolean;
  adminOnly?: boolean;
  /** Another text for administrators, for steps where they can do more. */
  adminText?: boolean;
}

/**
 * The first-login tour. The steps point at parts of the app shell and the dashboard; a step whose element is not
 * on the page (another page, a hidden button) is shown in the middle instead of being skipped, so the story stays
 * whole. Finishing or skipping is saved on the account, so the tour opens once, on any device.
 */
export const TOUR_STEPS: TourStep[] = [
  {id: 'WELCOME'},
  {id: 'BOARDS', target: 'boards', inSidebar: true},
  {id: 'ADD_WIDGET', target: 'add-widget'},
  {id: 'INTEGRATIONS', target: 'integrations', inSidebar: true, adminText: true},
  {id: 'MONITORING', target: 'monitoring', inSidebar: true},
  {id: 'AUTOMATION', target: 'automation', inSidebar: true},
  {id: 'USERS', target: 'users', inSidebar: true, adminOnly: true},
  {id: 'SETTINGS', target: 'system', inSidebar: true},
  {id: 'ACCOUNT', target: 'account', inSidebar: true},
  {id: 'DONE'},
];

@Injectable({providedIn: 'root'})
export class TourService {
  private http = inject(HttpClient);
  private auth = inject(AuthService);

  /** The index of the shown step, or null when the tour is closed. */
  readonly index = signal<number | null>(null);
  readonly steps = computed(() => {
    const admin = this.auth.currentUser()?.role === 'ADMIN';
    return TOUR_STEPS.filter(step => !step.adminOnly || admin);
  });
  readonly step = computed(() => {
    const index = this.index();
    return index === null ? null : this.steps()[index] ?? null;
  });
  readonly active = computed(() => this.step() !== null);
  readonly isAdmin = computed(() => this.auth.currentUser()?.role === 'ADMIN');

  /** Opens the tour once for an account that has not finished it. */
  startIfNew() {
    const user = this.auth.currentUser();
    if (user && user.onboardingCompleted === false && !this.active()) this.start();
  }

  start() {
    this.index.set(0);
  }

  next() {
    const index = this.index();
    if (index === null) return;
    if (index >= this.steps().length - 1) this.finish();
    else this.index.set(index + 1);
  }

  back() {
    const index = this.index();
    if (index !== null && index > 0) this.index.set(index - 1);
  }

  /** Closes the tour, finished or skipped, and remembers it on the account. */
  finish() {
    this.index.set(null);
    const user = this.auth.currentUser();
    if (!user || user.onboardingCompleted) return;
    this.auth.currentUser.set({...user, onboardingCompleted: true});
    this.http.post<UserResponse>(`${environment.apiUrl}/users/me/onboarding`, {}).subscribe({error: () => undefined});
  }
}
