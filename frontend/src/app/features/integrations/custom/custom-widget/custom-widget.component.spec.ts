import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CustomWidgetComponent } from './custom-widget.component';

describe('CustomWidgetComponent', () => {
  let component: CustomWidgetComponent;
  let fixture: ComponentFixture<CustomWidgetComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CustomWidgetComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(CustomWidgetComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('widgetId', 'widget-1');
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
