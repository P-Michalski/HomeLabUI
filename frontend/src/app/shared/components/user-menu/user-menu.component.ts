import {Component, computed, ElementRef, HostListener, inject, signal} from '@angular/core';
import {CommonModule} from '@angular/common';
import {Router} from '@angular/router';
import {DialogModule} from 'primeng/dialog';
import {ButtonModule} from 'primeng/button';
import {UserProfileComponent} from '../user-profile/user-profile.component';
import {UserSecurityComponent} from '../user-security/user-security.component';
import {AuthService} from '../../../core/services/auth/auth.service';
import {PopoverModule} from 'primeng/popover';
import {AvatarModule} from 'primeng/avatar';
import {DividerModule} from 'primeng/divider';
import {HapticsService} from '../../../core/services/haptics.service';
import {HapticDirective} from '../../directives/haptic.directive';
import {TranslatePipe} from '@ngx-translate/core';
import {LanguageService} from '../../../core/services/language.service';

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
    UserSecurityComponent,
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
  languageService = inject(LanguageService);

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
