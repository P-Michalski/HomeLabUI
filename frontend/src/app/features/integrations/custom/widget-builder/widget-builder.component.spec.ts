import { ComponentFixture, TestBed } from '@angular/core/testing';

import { WidgetBuilderComponent } from './widget-builder.component';

describe('WidgetBuilderComponent', () => {
  let component: WidgetBuilderComponent;
  let fixture: ComponentFixture<WidgetBuilderComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [WidgetBuilderComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(WidgetBuilderComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('opens one sheet at a time from the phone navigation and closes it on a second tap', () => {
    component.openPhoneSheet('data');
    expect(component.phoneSheet()).toBe('data');
    expect(component.leftTab()).toBe('data');
    expect(component.rightOpen()).toBe(false);

    component.openPhoneSheet('inspector');
    expect(component.phoneSheet()).toBe('inspector');
    expect(component.leftOpen()).toBe(false);

    component.openPhoneSheet('inspector');
    expect(component.phoneSheet()).toBeNull();

    component.leftTab.set('library');
    component.openPhoneSheet('layers');
    expect(component.leftTab()).toBe('library');
    expect(component.phoneSheet()).toBe('layers');
  });
});
