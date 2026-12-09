import {computed, inject, Injectable, signal} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {environment} from '../../../environments/environment';
import {AuthService} from './auth/auth.service';
import {UserResponse} from '../models/user/user.model';
import {LabBadge, LabPose} from '../../shared/components/lab-icon/lab-art';

/** One stop of the tour: what to point at (a `data-tour` name) and what to say. Without a target it is centred. */
export interface TourStep {
  id: string;
  target?: string;
  /** The target is in the side navigation, which is a drawer on narrow screens and has to be opened. */
  inSidebar?: boolean;
  adminOnly?: boolean;
  /** Another text for administrators, for steps where they can do more. */
  adminText?: boolean;
  /** How Lui the Labrador looks on this step's card. */
  lab: {pose: LabPose; shape: LabBadge; mirror?: boolean};
}

export type TourKind = 'app' | 'studio';

/** Where each tour's texts are: `<prefix>.<step id>.TITLE` and `.TEXT`. */
export const TOUR_PREFIX: Record<TourKind, string> = {app: 'APP.TOUR', studio: 'APP.STUDIO.TOUR'};

/** Remembers on this device that the Widget Studio tour was seen, so it opens by itself only once. */
const STUDIO_SEEN_KEY = 'hl.tour.studio.seen';

/**
 * The first-login tour. The steps point at parts of the app shell and the dashboard; a step whose element is not
 * on the page (another page, a hidden button) is shown in the middle instead of being skipped, so the story stays
 * whole. Finishing or skipping is saved on the account, so the tour opens once, on any device.
 */
export const TOUR_STEPS: TourStep[] = [
  {id: 'WELCOME', lab: {pose: 'happy', shape: 'circle'}},
  {id: 'BOARDS', target: 'boards', inSidebar: true, lab: {pose: 'curious', shape: 'house'}},
  {id: 'ADD_WIDGET', target: 'add-widget', lab: {pose: 'wink', shape: 'circle', mirror: true}},
  {id: 'INTEGRATIONS', target: 'integrations', inSidebar: true, adminText: true, lab: {pose: 'proud', shape: 'flask'}},
  {id: 'MONITORING', target: 'monitoring', inSidebar: true, lab: {pose: 'alert', shape: 'shield'}},
  {id: 'AUTOMATION', target: 'automation', inSidebar: true, lab: {pose: 'thinking', shape: 'flask-tilt'}},
  {id: 'USERS', target: 'users', inSidebar: true, adminOnly: true, lab: {pose: 'smile', shape: 'house'}},
  {id: 'SETTINGS', target: 'system', inSidebar: true, lab: {pose: 'listening', shape: 'circle', mirror: true}},
  {id: 'ACCOUNT', target: 'account', inSidebar: true, lab: {pose: 'tag', shape: 'shield'}},
  {id: 'DONE', lab: {pose: 'party', shape: 'house'}},
];

/** The Widget Studio tour: data sources, blocks, the canvas, the inspector, actions, states, testing, the library and saving. */
export const STUDIO_TOUR_STEPS: TourStep[] = [
  {id: 'WELCOME', lab: {pose: 'happy', shape: 'flask'}},
  {id: 'INTEGRATION', target: 'studio-integration', lab: {pose: 'curious', shape: 'circle'}},
  {id: 'DATA', target: 'studio-data-tab', lab: {pose: 'thinking', shape: 'flask-tilt'}},
  {id: 'PALETTE', target: 'studio-palette', lab: {pose: 'tongue', shape: 'house'}},
  {id: 'CANVAS', target: 'studio-canvas', lab: {pose: 'wink', shape: 'circle', mirror: true}},
  {id: 'INSPECTOR', target: 'studio-inspector', lab: {pose: 'listening', shape: 'flask'}},
  {id: 'ACTIONS', target: 'studio-inspector', lab: {pose: 'wink', shape: 'shield', mirror: true}},
  {id: 'STATES', target: 'studio-inspector', lab: {pose: 'alert', shape: 'shield'}},
  {id: 'PREVIEW', target: 'studio-preview', lab: {pose: 'proud', shape: 'circle'}},
  {id: 'TEST', target: 'studio-test', lab: {pose: 'curious', shape: 'flask-tilt'}},
  {id: 'LIBRARY', target: 'studio-library-tab', lab: {pose: 'tongue', shape: 'flask'}},
  {id: 'SAVE', target: 'studio-save', lab: {pose: 'smile', shape: 'house', mirror: true}},
  {id: 'DONE', lab: {pose: 'party', shape: 'flask-tilt'}},
];

/** The Widget Studio steps the dog answers questions about while the studio is open (`APP.STUDIO.HELP.Q.<id>`). */
export const STUDIO_HELP_STEPS = ['INTEGRATION', 'DATA', 'PALETTE', 'CANVAS', 'INSPECTOR', 'ACTIONS', 'STATES', 'PREVIEW', 'TEST', 'LIBRARY', 'SAVE'];

@Injectable({providedIn: 'root'})
export class TourService {
  private http = inject(HttpClient);
  private auth = inject(AuthService);

  /** The index of the shown step, or null when the tour is closed. */
  readonly index = signal<number | null>(null);
  /** One step shown on its own, to answer a question (the dog's help), rather than the whole tour. */
  readonly single = signal(false);
  /** Which tour is shown: the app's first-login tour or the Widget Studio's. */
  readonly kind = signal<TourKind>('app');
  readonly prefix = computed(() => TOUR_PREFIX[this.kind()]);
  readonly steps = computed(() => {
    if (this.kind() === 'studio') return STUDIO_TOUR_STEPS;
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
    this.kind.set('app');
    this.single.set(false);
    this.index.set(0);
  }

  /** Opens the Widget Studio tour. */
  startStudio() {
    this.kind.set('studio');
    this.single.set(false);
    this.index.set(0);
  }

  /** Opens the Widget Studio tour the first time the studio is opened on this device. */
  startStudioIfNew() {
    if (this.active()) return;
    try {
      if (localStorage.getItem(STUDIO_SEEN_KEY)) return;
    } catch {
      return;
    }
    this.startStudio();
  }

  /** Shows one step of a tour on its own; it closes with "Got it" and does not count as finishing the tour. */
  explain(id: string, kind: TourKind = 'app') {
    this.kind.set(kind);
    const index = this.steps().findIndex(step => step.id === id);
    if (index < 0) return;
    this.single.set(true);
    this.index.set(index);
  }

  next() {
    const index = this.index();
    if (index === null) return;
    if (this.single()) {
      this.close();
      return;
    }
    if (index >= this.steps().length - 1) this.finish();
    else this.index.set(index + 1);
  }

  back() {
    if (this.single()) return;
    const index = this.index();
    if (index !== null && index > 0) this.index.set(index - 1);
  }

  /** Closes the tour, finished or skipped, and remembers it on the account. */
  finish() {
    if (this.single()) {
      this.close();
      return;
    }
    this.index.set(null);
    if (this.kind() === 'studio') {
      try {
        localStorage.setItem(STUDIO_SEEN_KEY, '1');
      } catch {
        // Private mode: the tour simply opens again next time.
      }
      this.kind.set('app');
      return;
    }
    const user = this.auth.currentUser();
    if (!user || user.onboardingCompleted) return;
    this.auth.currentUser.set({...user, onboardingCompleted: true});
    this.http.post<UserResponse>(`${environment.apiUrl}/users/me/onboarding`, {}).subscribe({error: () => undefined});
  }

  /** Closes a single explained step. */
  private close() {
    this.index.set(null);
    this.single.set(false);
    this.kind.set('app');
  }
}
