import {TestBed} from '@angular/core/testing';
import {AVATAR_PRESETS, avatarPreset, presetAvatarUrl} from './avatar-presets';
import {UserAvatarComponent} from './user-avatar.component';
import {BREEDS} from '../../../features/check-in/dog/breeds';

describe('avatar presets', () => {
  it('has a dog for every breed of the check-in widget, and other icons', () => {
    const dogs = AVATAR_PRESETS.filter(preset => preset.group === 'dogs').map(preset => preset.id);
    expect(dogs).toEqual(BREEDS.map(breed => `dog-${breed.id}`));
    expect(AVATAR_PRESETS.some(preset => preset.group === 'animals')).toBe(true);
    expect(AVATAR_PRESETS.some(preset => preset.group === 'other')).toBe(true);
    expect(new Set(AVATAR_PRESETS.map(preset => preset.id)).size).toBe(AVATAR_PRESETS.length);
  });

  it('reads only its own presets from an avatar address', () => {
    expect(avatarPreset(presetAvatarUrl('dog-husky'))?.name).toBe('Siberian Husky');
    expect(avatarPreset('preset:nope')).toBeNull();
    expect(avatarPreset('https://example.com/a.png')).toBeNull();
    expect(avatarPreset(null)).toBeNull();
  });

  it('draws the preset, or the initials when there is none', async () => {
    const fixture = TestBed.createComponent(UserAvatarComponent);
    fixture.componentRef.setInput('initials', 'AN');
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent.trim()).toBe('AN');

    fixture.componentRef.setInput('avatarUrl', presetAvatarUrl('cat'));
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('svg circle')).toBeTruthy();
    expect(fixture.nativeElement.textContent.trim()).toBe('');
  });
});
