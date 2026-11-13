import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AdguardStatsWidgetComponent } from './adguard-stats-widget.component';

describe('AdguardStatsWidgetComponent', () => {
  let component: AdguardStatsWidgetComponent;
  let fixture: ComponentFixture<AdguardStatsWidgetComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdguardStatsWidgetComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(AdguardStatsWidgetComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('widgetId', 'widget-1');
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
