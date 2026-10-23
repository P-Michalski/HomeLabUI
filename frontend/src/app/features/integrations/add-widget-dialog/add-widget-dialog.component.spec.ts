import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AddWidgetDialogComponent } from './add-widget-dialog.component';

describe('AddWidgetDialogComponent', () => {
  let component: AddWidgetDialogComponent;
  let fixture: ComponentFixture<AddWidgetDialogComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AddWidgetDialogComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(AddWidgetDialogComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
