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
});
