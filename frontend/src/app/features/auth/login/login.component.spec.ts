import { ComponentFixture, TestBed } from '@angular/core/testing';

import { LoginComponent } from './login.component';
import { PWA_INSTALLED_KEY } from '../../../core/services/pwa/pwa.service';

describe('LoginComponent', () => {
  let component: LoginComponent;
  let fixture: ComponentFixture<LoginComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LoginComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(LoginComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('offers no app install on a computer', () => {
    expect(fixture.nativeElement.querySelector('[data-testid="login-pwa-install"]')).toBeNull();
  });
});

describe('LoginComponent on a phone', () => {
  const userAgent = Object.getOwnPropertyDescriptor(window.navigator, 'userAgent');

  beforeEach(() => {
    localStorage.removeItem(PWA_INSTALLED_KEY);
    Object.defineProperty(window.navigator, 'userAgent', {
      configurable: true,
      get: () => 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
    });
  });

  afterEach(() => {
    if (userAgent) Object.defineProperty(window.navigator, 'userAgent', userAgent);
    else delete (window.navigator as unknown as Record<string, unknown>)['userAgent'];
  });

  it('offers to install the app and opens the instructions without a browser prompt', async () => {
    await TestBed.configureTestingModule({imports: [LoginComponent]}).compileComponents();
    const fixture = TestBed.createComponent(LoginComponent);
    await fixture.whenStable();

    const section = fixture.nativeElement.querySelector('[data-testid="login-pwa-install"]') as HTMLElement;
    expect(section).not.toBeNull();
    (section.querySelector('button') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(fixture.componentInstance.pwa.instructionsVisible()).toBe(true);
  });
});
