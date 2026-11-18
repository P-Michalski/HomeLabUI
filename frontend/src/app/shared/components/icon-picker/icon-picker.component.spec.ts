import {TestBed} from '@angular/core/testing';
import {TranslateModule} from '@ngx-translate/core';
import {IconPickerComponent, SUGGESTED_ICONS} from './icon-picker.component';
import {PRIME_ICONS} from './prime-icons';

describe('IconPickerComponent', () => {
  function create() {
    TestBed.configureTestingModule({imports: [IconPickerComponent, TranslateModule.forRoot()]});
    return TestBed.createComponent(IconPickerComponent).componentInstance;
  }

  it('offers the whole icon set and only real icons as suggestions', () => {
    expect(PRIME_ICONS.length).toBeGreaterThan(300);
    expect(SUGGESTED_ICONS.every(icon => PRIME_ICONS.includes(icon))).toBe(true);
  });

  it('finds icons by English name and by words in other languages', () => {
    const picker = create();
    expect(picker.results()).toBeNull();

    picker.query.set('chart bar');
    expect(picker.results()).toContain('chart-bar');

    picker.query.set('serwer');
    expect(picker.results()).toEqual(['server']);

    picker.query.set('prąd');
    expect(picker.results()).toContain('bolt');
  });

  it('emits the chosen icon, or null for the first letter, and closes', () => {
    const picker = create();
    const picked: (string | null)[] = [];
    picker.picked.subscribe(icon => picked.push(icon));
    picker.open();

    picker.choose('server');
    picker.choose(null);

    expect(picked).toEqual(['server', null]);
    expect(picker.visible()).toBe(false);
  });
});
