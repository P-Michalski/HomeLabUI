import {ChangeDetectionStrategy, Component, computed, inject, input} from '@angular/core';
import {DomSanitizer} from '@angular/platform-browser';
import {LabBadge, labArt, LabPose} from './lab-art';

/** Lui the Labrador as a small badge (see lab-art.ts), for the tour and the dog's help. */
@Component({
  selector: 'app-lab-icon',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg viewBox="-10 -30 120 130" aria-hidden="true" class="block h-full w-full overflow-visible" [innerHTML]="art()"></svg>`,
  styles: `:host { display: inline-block; }`,
})
export class LabIconComponent {
  pose = input<LabPose>('happy');
  shape = input<LabBadge>('circle');
  mirror = input(false);

  private sanitizer = inject(DomSanitizer);
  // The drawing is a constant of the app, so it may go into the <svg> as it is.
  readonly art = computed(() => this.sanitizer.bypassSecurityTrustHtml(labArt(this.pose(), this.shape(), this.mirror())));
}
