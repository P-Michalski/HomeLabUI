import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AdguardStatusWidgetComponent } from './adguard-status-widget.component';

describe('AdguardStatusWidgetComponent', () => {
  let component: AdguardStatusWidgetComponent;
  let fixture: ComponentFixture<AdguardStatusWidgetComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdguardStatusWidgetComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(AdguardStatusWidgetComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('widgetId', 'widget-1');
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
