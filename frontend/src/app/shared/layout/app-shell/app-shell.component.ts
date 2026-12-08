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
import {ProblemsService} from '../../../core/services/problems/problems.service';
import {AuthService} from '../../../core/services/auth/auth.service';
import {LanguageService} from '../../../core/services/language.service';
import {UserMenuComponent} from '../../components/user-menu/user-menu.component';
import {TourComponent} from '../../components/tour/tour.component';
import {TourService} from '../../../core/services/tour.service';
import {VersionService} from '../../../core/services/version.service';

export interface NavItem {
  path: string;
  icon: string;
  label: string;
  /** Extra query parameters, for links that open a dialog on the dashboard. */
  query?: Record<string, string>;
  adminOnly?: boolean;
  /** Name the first-login tour points at. */
  tour?: string;
}

export interface NavSection {
  label: string;
  items: NavItem[];
  tour?: string;
}

/** The pages, grouped the way people look for them. Dashboards are listed separately, from the server. */
export const NAV_SECTIONS: NavSection[] = [
  {
    label: 'APP.NAV.MONITORING',
    tour: 'monitoring',
    items: [
      {path: '/problems', icon: 'pi pi-bell', label: 'APP.MENU.PROBLEM_LOG'},
      {path: '/uptime', icon: 'pi pi-chart-bar', label: 'APP.MENU.UPTIME'},
      {path: '/timeline', icon: 'pi pi-history', label: 'APP.MENU.TIMELINE'},
      {path: '/map', icon: 'pi pi-share-alt', label: 'APP.MENU.MAP'},
      {path: '/capacity', icon: 'pi pi-database', label: 'APP.MENU.CAPACITY'},
      {path: '/updates', icon: 'pi pi-download', label: 'APP.MENU.UPDATES'},
    ],
  },
  {
    label: 'APP.NAV.AUTOMATION',
    tour: 'automation',
    items: [
      {path: '/automations', icon: 'pi pi-bolt', label: 'APP.MENU.AUTOMATIONS'},
      {path: '/notifications', icon: 'pi pi-send', label: 'APP.MENU.NOTIFICATIONS'},
    ],
  },
  {
    label: 'APP.NAV.SYSTEM',
    tour: 'system',
    items: [
      {path: '/dashboard', icon: 'pi pi-server', label: 'APP.DASHBOARD.INTEGRATIONS', query: {integrations: '1'}, tour: 'integrations'},
      {path: '/widget-builder', icon: 'pi pi-palette', label: 'APP.NAV.WIDGET_STUDIO'},
      {path: '/options', icon: 'pi pi-sliders-h', label: 'APP.MENU.APPEARANCE'},
      {path: '/security', icon: 'pi pi-shield', label: 'APP.MENU.SECURITY_PAGE'},
      {path: '/users', icon: 'pi pi-users', label: 'APP.MENU.USERS', adminOnly: true, tour: 'users'},
      {path: '/agents', icon: 'pi pi-desktop', label: 'APP.MENU.AGENTS', adminOnly: true},
      {path: '/plugins', icon: 'pi pi-th-large', label: 'APP.MENU.PLUGINS', adminOnly: true},
      {path: '/secrets', icon: 'pi pi-key', label: 'APP.MENU.SECRETS', adminOnly: true},
      {path: '/backup', icon: 'pi pi-database', label: 'APP.MENU.BACKUP', adminOnly: true},
      {path: '/audit', icon: 'pi pi-list', label: 'APP.MENU.AUDIT', adminOnly: true},
    ],
  },
];

/**
 * The frame around every signed-in page: a side navigation with the dashboards and the other pages, which folds to
 * icons on wide screens and becomes a drawer on narrow ones, and is hidden in kiosk mode.
 */
@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, TranslatePipe, TooltipModule, PopoverModule, UserMenuComponent, TourComponent, CheckInAssistantComponent],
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
