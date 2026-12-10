import {TestBed} from '@angular/core/testing';
import {signal} from '@angular/core';
import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {STUDIO_HELP_STEPS, STUDIO_TOUR_STEPS, TourService} from './tour.service';
import {AuthService} from './auth/auth.service';
import {UserResponse} from '../models/user/user.model';

describe('TourService', () => {
  const currentUser = signal<UserResponse | null>(null);
  let tour: TourService;
  let http: HttpTestingController;

  const user = (role: 'USER' | 'ADMIN', onboardingCompleted: boolean): UserResponse => ({
    email: 'a@example.com', username: 'a', firstName: '', lastName: '', role, provider: 'LOCAL',
    mfaEnabled: false, enabled: true, locked: false, onboardingCompleted,
  });

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), {provide: AuthService, useValue: {currentUser}}],
    });
    tour = TestBed.inject(TourService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('shows the user management step only to administrators', () => {
    currentUser.set(user('USER', false));
    expect(tour.steps().some(step => step.id === 'USERS')).toBe(false);
    currentUser.set(user('ADMIN', false));
    expect(tour.steps().some(step => step.id === 'USERS')).toBe(true);
  });

  it('opens by itself only for an account that has not finished it', () => {
    currentUser.set(user('USER', true));
    tour.startIfNew();
    expect(tour.active()).toBe(false);

    currentUser.set(user('USER', false));
    tour.startIfNew();
    expect(tour.step()?.id).toBe('WELCOME');
  });

  it('walks through the steps and saves the end once', () => {
    currentUser.set(user('USER', false));
    tour.start();
    tour.back();
    expect(tour.index()).toBe(0);
    for (let i = 0; i < tour.steps().length; i++) tour.next();

    expect(tour.active()).toBe(false);
    expect(currentUser()?.onboardingCompleted).toBe(true);
    http.expectOne(request => request.url.endsWith('/users/me/onboarding') && request.method === 'POST').flush({});

    // Watching it again from the menu does not save anything new.
    tour.start();
    tour.finish();
    http.expectNone(request => request.url.endsWith('/users/me/onboarding'));
  });

  it('runs the Widget Studio tour once per device without touching the account', () => {
    localStorage.removeItem('hl.tour.studio.seen');
    currentUser.set(user('USER', false));
    tour.startStudioIfNew();
    expect(tour.kind()).toBe('studio');
    expect(tour.prefix()).toBe('APP.STUDIO.TOUR');
    expect(tour.step()?.id).toBe('WELCOME');
    for (let i = 0; i < tour.steps().length; i++) tour.next();

    expect(tour.active()).toBe(false);
    expect(tour.kind()).toBe('app');
    expect(currentUser()?.onboardingCompleted).toBe(false);
    http.expectNone(request => request.url.endsWith('/users/me/onboarding'));

    tour.startStudioIfNew();
    expect(tour.active()).toBe(false);
    tour.startStudio();
    expect(tour.active()).toBe(true);
    tour.finish();
    localStorage.removeItem('hl.tour.studio.seen');
  });

  it('explains one Widget Studio step for the dog without marking the studio tour as seen', () => {
    localStorage.removeItem('hl.tour.studio.seen');
    const ids = STUDIO_TOUR_STEPS.map(step => step.id);
    expect(STUDIO_HELP_STEPS.filter(id => !ids.includes(id))).toEqual([]);

    tour.explain('LIBRARY', 'studio');
    expect(tour.kind()).toBe('studio');
    expect(tour.single()).toBe(true);
    expect(tour.step()?.target).toBe('studio-library-tab');
    tour.next();

    expect(tour.active()).toBe(false);
    expect(tour.kind()).toBe('app');
    expect(localStorage.getItem('hl.tour.studio.seen')).toBeNull();
  });
});
