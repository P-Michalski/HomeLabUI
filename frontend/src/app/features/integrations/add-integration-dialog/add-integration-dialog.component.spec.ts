import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AddIntegrationDialogComponent } from './add-integration-dialog.component';

describe('AddIntegrationDialogComponent', () => {
  let component: AddIntegrationDialogComponent;
  let fixture: ComponentFixture<AddIntegrationDialogComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AddIntegrationDialogComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(AddIntegrationDialogComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
