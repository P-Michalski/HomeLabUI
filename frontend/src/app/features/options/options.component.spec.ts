import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { providePrimeNG } from 'primeng/config';
import { getInitialThemePreset } from '../../core/services/theme.service';

import { OptionsComponent } from './options.component';

describe('OptionsComponent', () => {
  let component: OptionsComponent;
  let fixture: ComponentFixture<OptionsComponent>;

  beforeEach(async () => {
    localStorage.removeItem('app-theme-config');
    await TestBed.configureTestingModule({
      imports: [OptionsComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), providePrimeNG({theme: {preset: getInitialThemePreset()}})]
    })
    .compileComponents();

    fixture = TestBed.createComponent(OptionsComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  afterEach(() => localStorage.removeItem('app-theme-config'));

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows every theme and switches to the one clicked', () => {
    fixture.detectChanges();
    const cards: HTMLButtonElement[] = Array.from(fixture.nativeElement.querySelectorAll('.theme-card__select'));
    expect(cards.length).toBe(57);
    expect(cards.filter(card => card.getAttribute('aria-pressed') === 'true').map(card => card.textContent)).toEqual([
      expect.stringContaining('Default')
    ]);

    cards.find(card => card.textContent?.includes('Neon 84'))!.click();
    fixture.detectChanges();
    expect(component.themeService.config().theme).toBe('neon');
    expect(document.documentElement.dataset['theme']).toBe('neon');
  });

  it('folds categories and counts their themes', () => {
    localStorage.removeItem('appearance-open-categories');
    fixture.detectChanges();
    const headers: HTMLButtonElement[] = Array.from(fixture.nativeElement.querySelectorAll('.category__header'));
    expect(headers.length).toBe(6);
    // The category of the active theme starts open.
    expect(headers.map(h => h.getAttribute('aria-expanded'))).toEqual(['true', 'false', 'false', 'false', 'false', 'false']);
    const dogs = headers[5];
    expect(dogs.querySelector('.category__count')!.textContent!.trim()).toBe('17');

    dogs.click();
    fixture.detectChanges();
    expect(dogs.getAttribute('aria-expanded')).toBe('true');
    expect(JSON.parse(localStorage.getItem('appearance-open-categories')!)).toContain('dogs');
    localStorage.removeItem('appearance-open-categories');
  });

  it('switches to the custom theme when a colour is picked', () => {
    fixture.detectChanges();
    component.setColor('accent', '#123456');
    expect(component.themeService.config().theme).toBe('custom');
    expect(component.themeService.config().custom.accent).toBe('#123456');
  });
});
