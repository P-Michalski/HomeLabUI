import {Routes} from '@angular/router';
import {authGuard} from './core/guards/auth.guard';
import {guestGuard} from './core/guards/guest.guard';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./features/auth/login/login.component')
      .then(m => m.LoginComponent),
    canActivate: [guestGuard],
  },
  {
    path: 'register',
    loadComponent: () => import('./features/auth/register/register.component')
      .then(m => m.RegisterComponent),
    canActivate: [guestGuard],
  },
  {
    path: 'reset-password',
    loadComponent: () => import('./features/auth/reset-password/reset-password.component')
      .then(m => m.ResetPasswordComponent),
    canActivate: [guestGuard],
  },
  {
    path: 'oauth2-redirect',
    loadComponent: () => import('./features/auth/oauth2-redirect/oauth2-redirect.component')
      .then(m => m.Oauth2RedirectComponent),
  },
  // Paths that require authentication
  {
    path: 'options',
    loadComponent: () => import('./features/options/options.component').then(m => m.OptionsComponent),
    canActivate: [authGuard],
  },
  {
    path: 'problems',
    loadComponent: () => import('./features/problems/problem-log.component').then(m => m.ProblemLogComponent),
    canActivate: [authGuard],
  },
  {
    path: 'notifications',
    loadComponent: () => import('./features/notifications/notifications-page.component').then(m => m.NotificationsPageComponent),
    canActivate: [authGuard],
  },
  {
    path: 'automations',
    loadComponent: () => import('./features/automations/automations-page.component').then(m => m.AutomationsPageComponent),
    canActivate: [authGuard],
  },
  {
    path: 'security',
    loadComponent: () => import('./features/security/security-page.component').then(m => m.SecurityPageComponent),
    canActivate: [authGuard],
  },
  {
    // The server lets only administrators read the log; the menu shows the link only to them.
    path: 'audit',
    loadComponent: () => import('./features/audit/audit-page.component').then(m => m.AuditPageComponent),
    canActivate: [authGuard],
  },
  {
    path: 'capacity',
    loadComponent: () => import('./features/capacity/capacity-page.component').then(m => m.CapacityPageComponent),
    canActivate: [authGuard],
  },
  {
    path: 'timeline',
    loadComponent: () => import('./features/timeline/timeline-page.component').then(m => m.TimelinePageComponent),
    canActivate: [authGuard],
  },
  {
    path: 'updates',
    loadComponent: () => import('./features/updates/update-center-page.component').then(m => m.UpdateCenterPageComponent),
    canActivate: [authGuard],
  },
  {
    path: 'map',
    loadComponent: () => import('./features/map/homelab-map-page.component').then(m => m.HomelabMapPageComponent),
    canActivate: [authGuard],
  },
  {
    path: 'uptime',
    loadComponent: () => import('./features/uptime/uptime-page.component').then(m => m.UptimePageComponent),
    canActivate: [authGuard],
  },
  {
    path: 'dashboard',
    loadComponent: () => import('./features/integrations/dashboard/dashboard.component').then(m => m.DashboardComponent),
    canActivate: [authGuard],
  },
  {
    path: 'widget-builder',
    loadComponent: () => import('./features/integrations/custom/widget-builder/widget-builder.component')
      .then(m => m.WidgetBuilderComponent),
    canActivate: [authGuard]
  },
  // Fallback route for unmatched paths
  {path: '', redirectTo: 'login', pathMatch: 'full'},
  {path: '**', redirectTo: 'login'}
];
