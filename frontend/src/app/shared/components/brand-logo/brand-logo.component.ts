import {ChangeDetectionStrategy, Component, input} from '@angular/core';

/** Which drawing of the HomeLabUI logo: the dog with the name beside it, the name under it, or the dog alone. */
export type BrandLogoVariant = 'horizontal' | 'stacked' | 'mark';

/**
 * The HomeLabUI logo, from the files in `public/brand/`. The lettering is black on light themes and light on dark ones,
 * so the two versions are both in the page and CSS shows the one that matches the `.dark` class on `<html>`.
 * The size comes from the host: give it a height (horizontal, mark) or a width (stacked).
 */
@Component({
  selector: 'app-brand-logo',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {'[class.brand--stacked]': "variant() === 'stacked'"},
  template: `
    @if (variant() === 'mark') {
      <img src="brand/logo-mark.png" [attr.alt]="alt()" class="brand-img" draggable="false">
    } @else {
      <img [src]="'brand/logo-' + variant() + '.png'" [attr.alt]="alt()" class="brand-img brand-img--light" draggable="false">
      <img [src]="'brand/logo-' + variant() + '-dark.png'" alt="" aria-hidden="true" class="brand-img brand-img--dark" draggable="false">
    }`,
  styles: `
    :host { display: inline-flex; align-items: center; justify-content: center; line-height: 0; }
    .brand-img { display: block; max-width: 100%; max-height: 100%; width: auto; height: 100%; object-fit: contain; user-select: none; }
    :host(.brand--stacked) .brand-img { width: 100%; height: auto; max-height: none; }
    .brand-img--dark { display: none; }
    :host-context(.dark) .brand-img--light { display: none; }
    :host-context(.dark) .brand-img--dark { display: block; }
  `,
})
export class BrandLogoComponent {
  variant = input<BrandLogoVariant>('horizontal');
  alt = input('HomeLabUI');
}
