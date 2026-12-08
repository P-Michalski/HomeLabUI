/** The side navigation's pages, also listed by the command palette. */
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
