import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AdguardUpdaterWidgetComponent } from './adguard-updater-widget.component';

describe('AdguardUpdaterWidgetComponent', () => {
  let component: AdguardUpdaterWidgetComponent;
  let fixture: ComponentFixture<AdguardUpdaterWidgetComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdguardUpdaterWidgetComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(AdguardUpdaterWidgetComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('widgetId', 'widget-1');
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
