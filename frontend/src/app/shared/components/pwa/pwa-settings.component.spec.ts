import {TestBed} from '@angular/core/testing';
import {PwaSettingsComponent} from './pwa-settings.component';
import {PWA_INSTALLED_KEY} from '../../../core/services/pwa/pwa.service';

describe('PwaSettingsComponent', () => {
  afterEach(() => localStorage.removeItem(PWA_INSTALLED_KEY));

  it('shows the status of this device and, on a computer without the app, the install button', async () => {
    localStorage.removeItem(PWA_INSTALLED_KEY);
    await TestBed.configureTestingModule({imports: [PwaSettingsComponent]}).compileComponents();
    const fixture = TestBed.createComponent(PwaSettingsComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelectorAll('dt').length).toBe(5);
    expect(element.querySelector('[data-testid="pwa-install"]')).not.toBeNull();
  });

  it('hides the install button once the app is installed', async () => {
    localStorage.setItem(PWA_INSTALLED_KEY, '1');
    await TestBed.configureTestingModule({imports: [PwaSettingsComponent]}).compileComponents();
    const fixture = TestBed.createComponent(PwaSettingsComponent);
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('[data-testid="pwa-install"]')).toBeNull();
  });
});
