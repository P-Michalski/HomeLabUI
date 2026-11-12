import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AdguardTopClientsWidgetComponent } from './adguard-top-clients-widget.component';

describe('AdguardTopClientsWidgetComponent', () => {
  let component: AdguardTopClientsWidgetComponent;
  let fixture: ComponentFixture<AdguardTopClientsWidgetComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdguardTopClientsWidgetComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(AdguardTopClientsWidgetComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('widgetId', 'widget-1');
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
