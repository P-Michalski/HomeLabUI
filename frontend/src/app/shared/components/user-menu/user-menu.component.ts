import {Component, computed, ElementRef, HostListener, inject, input, signal} from '@angular/core';
import {CommonModule} from '@angular/common';
import {Router} from '@angular/router';
import {DialogModule} from 'primeng/dialog';
import {ButtonModule} from 'primeng/button';
import {UserProfileComponent} from '../user-profile/user-profile.component';
import {AuthService} from '../../../core/services/auth/auth.service';
import {PopoverModule} from 'primeng/popover';
import {AvatarModule} from 'primeng/avatar';
import {DividerModule} from 'primeng/divider';
import {HapticsService} from '../../../core/services/haptics.service';
import {HapticDirective} from '../../directives/haptic.directive';
import {TranslatePipe} from '@ngx-translate/core';
import {TourService} from '../../../core/services/tour.service';
import {PwaService} from '../../../core/services/pwa/pwa.service';

@Component({
  selector: 'app-user-menu',
  standalone: true,
  imports: [TranslatePipe, 
    CommonModule,
    PopoverModule,
    DialogModule,
    ButtonModule,
    AvatarModule,
    DividerModule,
    UserProfileComponent,
    HapticDirective
  ],
  templateUrl: './user-menu.component.html',
  styleUrl: './user-menu.component.scss',
})
export class UserMenuComponent {
  private authService = inject(AuthService);
  private eRef = inject(ElementRef);
  private haptics = inject(HapticsService);
  private router = inject(Router);

  /** Only the avatar, for the folded side navigation. */
  compact = input(false);

  user = this.authService.currentUser;
  userInitials = computed(() => {
    const u = this.user();
    if (!u) return '?';
    if (u.firstName && u.lastName) {
      return `${u.firstName[0]}${u.lastName[0]}`;
    }
    return u.username.substring(0, 2).toUpperCase();
  });

  fullName = computed(() => {
    const u = this.user();
    if (!u) return '';
    return [u.firstName, u.lastName].filter(Boolean).join(' ') || u.username;
  });

  settingsVisible = signal(false);
  activeTab = signal<'PROFILE' | 'SECURITY'>('PROFILE');
  isMenuOpen = signal(false);

  toggleMenu(event: Event, popover: any) {
    this.isMenuOpen.set(!this.isMenuOpen());
    popover.toggle(event);
  }

  openSettings(popover: any) {
    this.isMenuOpen.set(false);
    this.settingsVisible.set(true);
    popover.hide();
  }

  openAppearance(popover: any) {
    this.isMenuOpen.set(false);
    popover.hide();
    this.router.navigate(['/options']);
  }

  openSecurityPage() {
    this.settingsVisible.set(false);
    this.router.navigate(['/security']);
  }

  private tour = inject(TourService);

  /** On a phone or tablet without the app, the menu offers to install it (PWA). */
  readonly pwa = inject(PwaService);

  installApp(popover: any) {
    this.isMenuOpen.set(false);
    popover.hide();
    void this.pwa.install();
  }

  /** Starts the tour again on the dashboard, where most of what it points at is. */
  openTour(popover: any) {
    this.isMenuOpen.set(false);
    popover.hide();
    this.router.navigate(['/dashboard']).then(() => setTimeout(() => this.tour.start(), 600));
  }

  openPage(popover: any, path: string) {
    this.isMenuOpen.set(false);
    popover.hide();
    this.router.navigate([path]);
  }

  logout(event: Event, popover: any) {
    event.preventDefault();
    event.stopPropagation();

    this.haptics.soft();
    this.isMenuOpen.set(false);
    popover.hide();
    this.authService.logout();
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event) {
    const target = event.target as HTMLElement;
    if (!this.eRef.nativeElement.contains(target) && !target.closest('.p-popover')) {
      this.isMenuOpen.set(false);
    }
  }
}
