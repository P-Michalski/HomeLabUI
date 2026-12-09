import {ComponentFixture, TestBed} from '@angular/core/testing';
import {of} from 'rxjs';

import {UserProfileComponent} from './user-profile.component';
import {AuthService} from '../../../core/services/auth/auth.service';
import {UserService} from '../../../core/services/user/user.service';
import {UserResponse} from '../../../core/models/user/user.model';

describe('UserProfileComponent', () => {
  let component: UserProfileComponent;
  let fixture: ComponentFixture<UserProfileComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UserProfileComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(UserProfileComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('saves the picked picture with the profile, and an empty address for the initials', async () => {
    const auth = TestBed.inject(AuthService);
    const users = TestBed.inject(UserService);
    const user = {username: 'ada', email: 'ada@example.com', firstName: 'Ada', lastName: 'Nowak', role: 'USER', provider: 'LOCAL',
      mfaEnabled: false, enabled: true, locked: false} as UserResponse;
    auth.currentUser.set(user);
    await fixture.whenStable();
    const update = vi.spyOn(users, 'updateProfile').mockImplementation(request => of({...user, avatarUrl: request.avatarUrl}));

    const husky = fixture.nativeElement.querySelector('button[aria-label="Siberian Husky"]') as HTMLButtonElement;
    expect(husky).toBeTruthy();
    husky.click();
    expect(component.avatarChanged()).toBe(true);
    component.saveProfile();
    expect(update.mock.calls[0][0].avatarUrl).toBe('preset:dog-husky');

    component.pickAvatar(null);
    component.saveProfile();
    expect(update.mock.calls[1][0].avatarUrl).toBe('');
  });

  it('uploads a cropped picture first and saves the profile with its address', async () => {
    const auth = TestBed.inject(AuthService);
    const users = TestBed.inject(UserService);
    const user = {username: 'ada', email: 'ada@example.com', firstName: 'Ada', lastName: 'Nowak', role: 'USER', provider: 'LOCAL',
      mfaEnabled: false, enabled: true, locked: false} as UserResponse;
    auth.currentUser.set(user);
    await fixture.whenStable();
    const upload = vi.spyOn(users, 'uploadAvatar').mockReturnValue(of({...user, avatarUrl: 'upload:123'}));
    const update = vi.spyOn(users, 'updateProfile').mockImplementation(request => of({...user, avatarUrl: request.avatarUrl}));

    const blob = new Blob(['x'], {type: 'image/webp'});
    component.onCropped(blob);
    expect(component.avatarUrl()).toBe('upload:pending');
    expect(component.ownPicture()).toBe('upload:pending');
    component.saveProfile();

    expect(upload).toHaveBeenCalledWith(blob);
    expect(update.mock.calls[0][0].avatarUrl).toBe('upload:123');
    expect(component.croppedPicture()).toBeNull();
  });
});
