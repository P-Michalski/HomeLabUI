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
    // The built-in administrator replaces the first-start login, e-mail and password here before anything else.
    path: 'setup-account',
    loadComponent: () => import('./features/auth/setup-account/setup-account.component')
      .then(m => m.SetupAccountComponent),
    canActivate: [authGuard],
  },
  // Signed-in pages share the app shell: the side navigation and the content area.
  {
    path: '',
    loadComponent: () => import('./shared/layout/app-shell/app-shell.component').then(m => m.AppShellComponent),
    canActivate: [authGuard],
    children: [
      {
        path: 'options',
        loadComponent: () => import('./features/options/options.component').then(m => m.OptionsComponent)
      },
      {
        path: 'problems',
        loadComponent: () => import('./features/problems/problem-log.component').then(m => m.ProblemLogComponent)
      },
      {
        path: 'notifications',
        loadComponent: () => import('./features/notifications/notifications-page.component').then(m => m.NotificationsPageComponent)
      },
      {
        path: 'automations',
        loadComponent: () => import('./features/automations/automations-page.component').then(m => m.AutomationsPageComponent)
      },
      {
        path: 'security',
        loadComponent: () => import('./features/security/security-page.component').then(m => m.SecurityPageComponent)
      },
      {
        // The server lets only administrators read the log; the menu shows the link only to them.
        path: 'audit',
        loadComponent: () => import('./features/audit/audit-page.component').then(m => m.AuditPageComponent)
      },
      {
        // Only administrators get answers from the server; the menu shows the link only to them.
        path: 'users',
        loadComponent: () => import('./features/users/users-page.component').then(m => m.UsersPageComponent)
      },
      {
        // Only administrators get answers from the server; the menu shows the link only to them.
        path: 'backup',
        loadComponent: () => import('./features/backup/backup-page.component').then(m => m.BackupPageComponent)
      },
      {
        // Only administrators get answers from the server; the menu shows the link only to them.
        path: 'agents',
        loadComponent: () => import('./features/agents/agents-page.component').then(m => m.AgentsPageComponent)
      },
      {
        path: 'plugins',
        loadComponent: () => import('./features/plugins/plugins-page.component').then(m => m.PluginsPageComponent)
      },
      {
        // Only administrators get answers from the server; the menu shows the link only to them.
        path: 'secrets',
        loadComponent: () => import('./features/secrets/secrets-page.component').then(m => m.SecretsPageComponent)
      },
      {
        path: 'capacity',
        loadComponent: () => import('./features/capacity/capacity-page.component').then(m => m.CapacityPageComponent)
      },
      {
        path: 'timeline',
        loadComponent: () => import('./features/timeline/timeline-page.component').then(m => m.TimelinePageComponent)
      },
      {
        path: 'updates',
        loadComponent: () => import('./features/updates/update-center-page.component').then(m => m.UpdateCenterPageComponent)
      },
      {
        path: 'map',
        loadComponent: () => import('./features/map/homelab-map-page.component').then(m => m.HomelabMapPageComponent)
      },
      {
        path: 'uptime',
        loadComponent: () => import('./features/uptime/uptime-page.component').then(m => m.UptimePageComponent)
      },
      {
        path: 'dashboard',
        loadComponent: () => import('./features/integrations/dashboard/dashboard.component').then(m => m.DashboardComponent)
      },
      {
        // Widget Studio: an editor with its own toolbar and panels, inside the shell like every other page.
        path: 'widget-builder',
        loadComponent: () => import('./features/integrations/custom/widget-builder/widget-builder.component')
          .then(m => m.WidgetBuilderComponent)
      },
    ],
  },
  // Fallback route for unmatched paths
  {path: '', redirectTo: 'login', pathMatch: 'full'},
  {path: '**', redirectTo: 'login'}
];
