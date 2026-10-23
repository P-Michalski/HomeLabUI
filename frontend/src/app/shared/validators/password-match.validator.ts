import {AbstractControl, ValidationErrors, ValidatorFn} from '@angular/forms';

/**
 * Generic validator for matching two form controls
 * @param source - The name of the first form control
 * @param target - The name of the second form control
 */
export function passwordMatchValidator(source: string, target: string): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const sourceCtrl = control.get(source);
    const targetCtrl = control.get(target);

    if (sourceCtrl && targetCtrl && sourceCtrl.value !== targetCtrl.value) {
      return {passwordMismatch: true};
    }

    return null;
  };
}
