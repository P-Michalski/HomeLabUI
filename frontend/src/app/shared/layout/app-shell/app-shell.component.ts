import {CheckInAssistantComponent} from '../../../features/check-in/assistant/check-in-assistant.component';
import {Component, computed, DestroyRef, effect, inject, OnInit} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {NavigationEnd, Router, RouterLink, RouterOutlet} from '@angular/router';
import {filter} from 'rxjs';
import {TranslatePipe} from '@ngx-translate/core';
import {TooltipModule} from 'primeng/tooltip';
import {PopoverModule} from 'primeng/popover';
import {LayoutService} from '../../../core/services/layout.service';
import {DashboardService} from '../../../core/services/integrations/dashboard.service';
import {ProblemsBarComponent} from '../../components/problems-bar/problems-bar.component';
import {ProblemsService} from '../../../core/services/problems/problems.service';
import {AuthService} from '../../../core/services/auth/auth.service';
import {LanguageService} from '../../../core/services/language.service';
import {UserMenuComponent} from '../../components/user-menu/user-menu.component';
import {TourComponent} from '../../components/tour/tour.component';
import {TourService} from '../../../core/services/tour.service';
import {NAV_SECTIONS, NavItem} from './nav-sections';
import {CommandPaletteComponent} from '../../components/command-palette/command-palette.component';
import {CommandPaletteTriggerComponent} from '../../components/command-palette/command-palette-trigger.component';
import {VersionService} from '../../../core/services/version.service';
import {BrandLogoComponent} from '../../components/brand-logo/brand-logo.component';

/**
 * The frame around every signed-in page: a side navigation with the dashboards and the other pages, which folds to
 * icons on wide screens and becomes a drawer on narrow ones, and is hidden in kiosk mode.
 */
@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, TranslatePipe, TooltipModule, PopoverModule, UserMenuComponent, TourComponent, CommandPaletteComponent,
    CommandPaletteTriggerComponent, CheckInAssistantComponent, BrandLogoComponent, ProblemsBarComponent],
  templateUrl: './app-shell.component.html',
  styleUrl: './app-shell.component.scss',
})
export class AppShellComponent implements OnInit {
  readonly layout = inject(LayoutService);
  private dashboards = inject(DashboardService);
  readonly problems = inject(ProblemsService);
  private auth = inject(AuthService);
  readonly languages = inject(LanguageService);
  readonly version = inject(VersionService);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);
  private tour = inject(TourService);

  constructor() {
    this.version.load();
    // The tour opens once, after the first sign-in, on the dashboard (where most of what it shows is) and never in
    // kiosk mode. A short wait lets the board and the navigation render first.
    effect(() => {
      const user = this.auth.currentUser();
      if (!user || user.onboardingCompleted !== false || this.layout.chromeHidden()) return;
      setTimeout(() => {
        if (this.onDashboard()) this.tour.startIfNew();
      }, 1200);
    });
  }

  readonly boards = this.dashboards.boards;
  readonly activeBoardId = this.dashboards.activeDashboardId;
  private readonly isAdmin = computed(() => this.auth.currentUser()?.role === 'ADMIN');
  readonly isAdminUser = this.isAdmin;
  readonly sections = computed(() => NAV_SECTIONS.map(section => ({
    ...section,
    items: section.items.filter(item => !item.adminOnly || this.isAdmin()),
  })));
  readonly currentLanguage = computed(() =>
    this.languages.availableLanguages.find(language => language.code === this.languages.currentLanguage()) ?? this.languages.availableLanguages[0]);
  private url = '';

  ngOnInit() {
    if (!this.boards().length) this.dashboards.refreshBoards();
    this.url = this.router.url;
    this.router.events.pipe(filter(event => event instanceof NavigationEnd), takeUntilDestroyed(this.destroyRef)).subscribe(event => {
      this.url = (event as NavigationEnd).urlAfterRedirects;
      this.layout.drawerOpen.set(false);
    });
  }

  onDashboard(): boolean {
    return this.url.startsWith('/dashboard') && !this.url.includes('integrations=1');
  }

  openBoard(id: string) {
    this.dashboards.selectDashboard(id);
    if (!this.onDashboard()) void this.router.navigate(['/dashboard']);
    this.layout.drawerOpen.set(false);
  }

  newBoard() {
    if (!this.url.startsWith('/dashboard')) void this.router.navigate(['/dashboard']);
    this.dashboards.newBoardRequests.update(count => count + 1);
    this.layout.drawerOpen.set(false);
  }

  /** The integrations link is active only while its dialog is asked for; plain links follow the router. */
  isActive(item: NavItem): boolean {
    if (item.query) return false;
    return this.url === item.path || this.url.startsWith(item.path + '?') || this.url.startsWith(item.path + '/');
  }

  initial(name: string): string {
    return (name.trim()[0] ?? '?').toUpperCase();
  }
}
