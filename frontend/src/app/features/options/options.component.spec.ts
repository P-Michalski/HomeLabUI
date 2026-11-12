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
    const cards: HTMLButtonElement[] = Array.from(fixture.nativeElement.querySelectorAll('.theme-card'));
    expect(cards.length).toBe(15);
    expect(cards.filter(card => card.getAttribute('aria-pressed') === 'true').map(card => card.textContent)).toEqual([
      expect.stringContaining('Default')
    ]);

    cards.find(card => card.textContent?.includes('Neon 84'))!.click();
    fixture.detectChanges();
    expect(component.themeService.config().theme).toBe('neon');
    expect(document.documentElement.dataset['theme']).toBe('neon');
  });
});
