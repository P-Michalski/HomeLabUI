import {Component, computed, DestroyRef, effect, ElementRef, HostListener, inject, signal, viewChild} from '@angular/core';
import {TranslatePipe} from '@ngx-translate/core';
import {ButtonModule} from 'primeng/button';
import {LabIconComponent} from '../lab-icon/lab-icon.component';
import {TourService} from '../../../core/services/tour.service';
import {LayoutService} from '../../../core/services/layout.service';

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

const PAD = 6;
const CARD_WIDTH = 340;
const GAP = 14;
/** Below this width the side navigation is a drawer. */
const DRAWER_BREAKPOINT = 1024;

/**
 * The tour's overlay: darkens the page except the part being explained, and shows a card next to it with back,
 * next and skip. Arrow keys move between steps, Escape skips. The page underneath cannot be clicked meanwhile.
 */
@Component({
  selector: 'app-tour',
  standalone: true,
  imports: [TranslatePipe, ButtonModule, LabIconComponent],
  templateUrl: './tour.component.html',
  styleUrl: './tour.component.scss',
})
export class TourComponent {
  readonly tour = inject(TourService);
  private layout = inject(LayoutService);
  private card = viewChild<ElementRef<HTMLElement>>('card');

  /** Where the highlighted element is, or null when the step is shown in the middle. */
  readonly spot = signal<Box | null>(null);
  readonly cardPosition = signal<{top: number; left: number} | null>(null);

  readonly position = computed(() => (this.tour.index() ?? 0) + 1);
  readonly textKey = computed(() => {
    const step = this.tour.step();
    if (!step) return '';
    return `${this.tour.prefix()}.${step.id}.${step.adminText && this.tour.isAdmin() ? 'TEXT_ADMIN' : 'TEXT'}`;
  });

  constructor() {
    effect(() => {
      const step = this.tour.step();
      if (!step) return;
      // On narrow screens the navigation is a drawer: open it for the steps that point into it.
      if (window.innerWidth < DRAWER_BREAKPOINT) this.layout.drawerOpen.set(!!step.inSidebar);
      // Wait for the drawer and the page to settle before measuring.
      setTimeout(() => this.place(), window.innerWidth < DRAWER_BREAKPOINT ? 260 : 30);
    });
    const onScroll = () => this.place();
    window.addEventListener('scroll', onScroll, true);
    inject(DestroyRef).onDestroy(() => window.removeEventListener('scroll', onScroll, true));
  }

  @HostListener('window:resize')
  place() {
    const step = this.tour.step();
    if (!step) return;
    const element = step.target ? this.visibleTarget(step.target) : null;
    if (!element) {
      this.spot.set(null);
      this.cardPosition.set(null);
      this.focusCard();
      return;
    }
    element.scrollIntoView({block: 'nearest', inline: 'nearest'});
    const rect = element.getBoundingClientRect();
    const box = {top: rect.top - PAD, left: rect.left - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2};
    this.spot.set(box);
    this.cardPosition.set(this.cardNextTo(box));
    this.focusCard();
  }

  /** The element to point at, if it is on the page and can be seen. */
  private visibleTarget(name: string): HTMLElement | null {
    const element = document.querySelector<HTMLElement>(`[data-tour="${name}"]`);
    if (!element) return null;
    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 ? element : null;
  }

  /** To the right of the element when there is room (the navigation), else below or above it, kept on screen. */
  private cardNextTo(box: Box): {top: number; left: number} {
    const width = Math.min(CARD_WIDTH, window.innerWidth - 32);
    const height = this.card()?.nativeElement.offsetHeight ?? 220;
    const clampTop = (top: number) => Math.max(16, Math.min(top, window.innerHeight - height - 16));
    const clampLeft = (left: number) => Math.max(16, Math.min(left, window.innerWidth - width - 16));
    if (box.left + box.width + GAP + width <= window.innerWidth - 16) {
      return {top: clampTop(box.top), left: box.left + box.width + GAP};
    }
    if (box.top + box.height + GAP + height <= window.innerHeight - 16) {
      return {top: box.top + box.height + GAP, left: clampLeft(box.left)};
    }
    return {top: clampTop(box.top - GAP - height), left: clampLeft(box.left)};
  }

  private focusCard() {
    setTimeout(() => this.card()?.nativeElement.querySelector<HTMLElement>('[data-tour-next] button')?.focus(), 0);
  }

  @HostListener('document:keydown', ['$event'])
  onKey(event: KeyboardEvent) {
    if (!this.tour.active()) return;
    if (event.key === 'Escape') this.skip();
    else if (event.key === 'ArrowRight') this.next();
    else if (event.key === 'ArrowLeft') this.tour.back();
    else return;
    event.preventDefault();
  }

  next() {
    this.tour.next();
    if (!this.tour.active()) this.closeDrawer();
  }

  skip() {
    this.tour.finish();
    this.closeDrawer();
  }

  private closeDrawer() {
    if (window.innerWidth < DRAWER_BREAKPOINT) this.layout.drawerOpen.set(false);
  }
}
