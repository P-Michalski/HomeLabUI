export type CustomElementType =
  | 'TEXT'
  | 'METRIC'
  | 'STATUS_DOT'
  | 'BUTTON'
  | 'TOGGLE'
  | 'PROGRESS'
  | 'GAUGE'
  | 'ICON'
  | 'BADGE'
  | 'KEY_VALUE'
  | 'DIVIDER'
  | 'SPARKBAR'
  | 'TERMINAL';

export type ElementAnimationType = 'none' | 'pulse' | 'bounce' | 'spin' | 'float' | 'glow';

export type PresetCategory = 'Buttons' | 'Metrics' | 'Status & Badges' | 'Decor & Text';

export interface CustomElementStyle {
  textColor?: string;
  backgroundColor?: string;
  accentColor?: string;
  borderColor?: string;
  borderWidth?: string;
  borderStyle?: 'solid' | 'dashed' | 'none';
  borderRadius?: string;
  fontSize?: string;
  iconSize?: string;
  fontWeight?: string;
  textAlign?: 'left' | 'center' | 'right';
  opacity?: number;
  animation?: ElementAnimationType;
  iconAnimation?: ElementAnimationType;
}

export interface CustomElementConfig {
  id: string;
  type: CustomElementType;
  position: { x: number; y: number; w: number; h: number };
  props: {
    text?: string;
    label?: string;
    icon?: string;
    bindPath?: string;
    unit?: string;
    actionEndpoint?: string;
    actionMethod?: 'POST' | 'PUT' | 'DELETE';
    payload?: Record<string, any>;
  };
  style: CustomElementStyle;
}

export interface WidgetContainerStyle {
  backgroundColor: string;
  backgroundGradient?: string;
  borderColor: string;
  borderRadius: string;
  borderWidth: string;
  gridGap: number;
  padding: number;
}

export interface CustomWidgetSettings {
  name?: string;
  dataSource?: {
    endpoint: string;
    refreshIntervalSec?: number;
  };
  microGrid: { columns: number; rows: number };
  containerStyle?: WidgetContainerStyle;
  /** Swap the design's neutral colours for the app theme's; see custom-widget-theme.ts. Missing means true. */
  followAppTheme?: boolean;
  elements: CustomElementConfig[];
}

export interface WidgetPreset {
  id: string;
  category: PresetCategory;
  name: string;
  type: CustomElementType;
  defaultW: number;
  defaultH: number;
  defaultProps: CustomElementConfig['props'];
  defaultStyle: CustomElementStyle;
}

/**
 * Definicja "Wielopaku" (zestawu wielu zgrupowanych elementów upuszczanych naraz)
 */
export interface WidgetBundleItem {
  type: CustomElementType;
  relX: number;
  relY: number;
  w: number;
  h: number;
  props: CustomElementConfig['props'];
  style: CustomElementStyle;
}

export interface WidgetBundlePreset {
  id: string;
  name: string;
  description: string;
  badge: string;
  footprint: { w: number; h: number };
  recommendedContainerStyle?: Partial<WidgetContainerStyle>;
  items: WidgetBundleItem[];
}

export const DEFAULT_CONTAINER_STYLE: WidgetContainerStyle = {
  backgroundColor: '#ffffff',
  backgroundGradient: '',
  borderColor: '#e2e8f0',
  borderRadius: '16px',
  borderWidth: '1px',
  gridGap: 6,
  padding: 8
};

export const ANIMATION_OPTIONS: { label: string; value: ElementAnimationType }[] = [
  {label: 'None', value: 'none'},
  {label: 'Soft Pulse', value: 'pulse'},
  {label: 'Levitate / Float', value: 'float'},
  {label: 'Bounce', value: 'bounce'},
  {label: 'Continuous Spin (360°)', value: 'spin'},
  {label: 'Neon Glow', value: 'glow'}
];

export const ICON_CATALOG: { label: string; value: string }[] = [
  {label: 'None', value: ''},
  {label: 'Server', value: 'pi pi-server'},
  {label: 'Shield', value: 'pi pi-shield'},
  {label: 'Power Off', value: 'pi pi-power-off'},
  {label: 'Bolt / Action', value: 'pi pi-bolt'},
  {label: 'Refresh / Sync', value: 'pi pi-refresh'},
  {label: 'Play / Start', value: 'pi pi-play'},
  {label: 'Stop', value: 'pi pi-stop-circle'},
  {label: 'Trash / Purge', value: 'pi pi-trash'},
  {label: 'Cog / Config', value: 'pi pi-cog'},
  {label: 'Chart Line', value: 'pi pi-chart-line'},
  {label: 'Chart Bar', value: 'pi pi-chart-bar'},
  {label: 'Database', value: 'pi pi-database'},
  {label: 'Cloud', value: 'pi pi-cloud'},
  {label: 'Wi-Fi', value: 'pi pi-wifi'},
  {label: 'Globe / DNS', value: 'pi pi-globe'},
  {label: 'Lock', value: 'pi pi-lock'},
  {label: 'Check Circle', value: 'pi pi-check-circle'},
  {label: 'Warning', value: 'pi pi-exclamation-triangle'},
  {label: 'Terminal / Code', value: 'pi pi-code'},
  {label: 'Microchip', value: 'pi pi-microchip'},
  {label: 'Sparkles', value: 'pi pi-sparkles'}
];

export const ELEMENT_THEME_SWATCHES = [
  {
    name: 'App Theme', bg: 'var(--p-content-background)', text: 'var(--p-text-color)',
    accent: 'var(--p-primary-color)', border: 'var(--p-content-border-color)'
  },
  {name: 'Clean White', bg: '#ffffff', text: '#1e293b', accent: '#2563eb', border: '#e2e8f0'},
  {name: 'Ocean Blue', bg: '#eff6ff', text: '#1e3a8a', accent: '#2563eb', border: '#bfdbfe'},
  {name: 'Emerald Mint', bg: '#ecfdf5', text: '#065f46', accent: '#10b981', border: '#a7f3d0'},
  {name: 'Amber Gold', bg: '#fffbeb', text: '#92400e', accent: '#f59e0b', border: '#fde68a'},
  {name: 'Crimson Rose', bg: '#fff1f2', text: '#9f1239', accent: '#f43f5e', border: '#fecdd3'},
  {name: 'Violet Cyber', bg: '#f5f3ff', text: '#4c1d95', accent: '#8b5cf6', border: '#ddd6fe'},
  {name: 'Midnight Dark', bg: '#0f172a', text: '#f8fafc', accent: '#38bdf8', border: '#334155'},
  {name: 'Transparent', bg: 'transparent', text: '#334155', accent: '#3b82f6', border: 'transparent'}
];

// 'App Theme' uses the app's CSS variables, so the widget changes with the theme picked under Appearance.
// The others are fixed colours and look the same in every theme.
export const CONTAINER_THEMES: { name: string; style: Partial<WidgetContainerStyle> }[] = [
  {
    name: 'App Theme',
    style: {backgroundColor: 'var(--p-content-background)', backgroundGradient: '', borderColor: 'var(--p-content-border-color)'}
  },
  {name: 'Default Light', style: {backgroundColor: '#ffffff', backgroundGradient: '', borderColor: '#e2e8f0'}},
  {name: 'Soft Slate', style: {backgroundColor: '#f8fafc', backgroundGradient: '', borderColor: '#cbd5e1'}},
  {
    name: 'Cyber Dark',
    style: {
      backgroundColor: '#0f172a',
      backgroundGradient: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
      borderColor: '#334155'
    }
  },
  {
    name: 'Frost Blue',
    style: {
      backgroundColor: '#eff6ff',
      backgroundGradient: 'linear-gradient(135deg, #ffffff 0%, #dbeafe 100%)',
      borderColor: '#bfdbfe'
    }
  },
  {
    name: 'Sunset Glow',
    style: {
      backgroundColor: '#fff1f2',
      backgroundGradient: 'linear-gradient(135deg, #fff1f2 0%, #fef3c7 100%)',
      borderColor: '#fecdd3'
    }
  },
  {
    name: 'Terminal',
    style: {
      backgroundColor: '#030b05',
      backgroundGradient: 'repeating-linear-gradient(0deg, rgba(51, 255, 102, 0.05) 0px, rgba(51, 255, 102, 0.05) 1px, #030b05 1px, #030b05 3px)',
      borderColor: '#1fe052'
    }
  },
  {
    name: 'Neon 84',
    style: {
      backgroundColor: '#1c1233',
      backgroundGradient: 'linear-gradient(160deg, #1c1233 0%, #3a1050 70%, #4a044e 100%)',
      borderColor: '#e879f9'
    }
  },
  {
    name: 'Newsprint',
    style: {backgroundColor: '#fffdf7', backgroundGradient: '', borderColor: '#241f17'}
  }
];

// ============================================================================
// POJEDYNCZE GOTOWE ELEMENTY (SKATEGORYZOWANE)
// ============================================================================
export const WIDGET_PRESETS: WidgetPreset[] = [
  // --- 1. BUTTONS (Przyciski i przełączniki akcji) ---
  {
    id: 'btn_primary_post',
    category: 'Buttons',
    name: 'Primary POST Button',
    type: 'BUTTON',
    defaultW: 6,
    defaultH: 3,
    defaultProps: {
      label: 'Enable Protection',
      icon: 'pi pi-shield',
      actionEndpoint: '/control/protection',
      actionMethod: 'POST',
      payload: {enabled: true}
    },
    defaultStyle: {
      backgroundColor: '#2563eb',
      accentColor: '#2563eb',
      textColor: '#ffffff',
      borderColor: '#1d4ed8',
      borderWidth: '1px',
      borderStyle: 'solid',
      fontSize: '13px',
      iconSize: '14px',
      fontWeight: '600',
      borderRadius: '10px',
      animation: 'none',
      iconAnimation: 'none'
    }
  },
  {
    id: 'btn_danger_reboot',
    category: 'Buttons',
    name: 'Danger / Reboot Btn',
    type: 'BUTTON',
    defaultW: 6,
    defaultH: 3,
    defaultProps: {
      label: 'Restart Service',
      icon: 'pi pi-power-off',
      actionEndpoint: '/control/restart',
      actionMethod: 'POST',
      payload: {}
    },
    defaultStyle: {
      backgroundColor: '#e11d48',
      accentColor: '#e11d48',
      textColor: '#ffffff',
      borderColor: '#be123c',
      borderWidth: '1px',
      borderStyle: 'solid',
      fontSize: '13px',
      iconSize: '14px',
      fontWeight: '600',
      borderRadius: '10px',
      animation: 'none',
      iconAnimation: 'pulse'
    }
  },
  {
    id: 'btn_emerald_sync',
    category: 'Buttons',
    name: 'Sync / Update Button',
    type: 'BUTTON',
    defaultW: 6,
    defaultH: 3,
    defaultProps: {
      label: 'Update Filters',
      icon: 'pi pi-refresh',
      actionEndpoint: '/control/filtering/refresh',
      actionMethod: 'POST',
      payload: {whitelist: false}
    },
    defaultStyle: {
      backgroundColor: '#059669',
      accentColor: '#059669',
      textColor: '#ffffff',
      borderColor: '#047857',
      borderWidth: '1px',
      borderStyle: 'solid',
      fontSize: '13px',
      iconSize: '14px',
      fontWeight: '600',
      borderRadius: '10px',
      animation: 'none',
      iconAnimation: 'spin'
    }
  },
  {
    id: 'btn_ghost_outline',
    category: 'Buttons',
    name: 'Soft Outline Button',
    type: 'BUTTON',
    defaultW: 6,
    defaultH: 3,
    defaultProps: {
      label: 'Clear Cache',
      icon: 'pi pi-trash',
      actionEndpoint: '/control/cache_clear',
      actionMethod: 'POST',
      payload: {}
    },
    defaultStyle: {
      backgroundColor: '#f8fafc',
      accentColor: '#f8fafc',
      textColor: '#334155',
      borderColor: '#cbd5e1',
      borderWidth: '1px',
      borderStyle: 'solid',
      fontSize: '12px',
      iconSize: '13px',
      fontWeight: '600',
      borderRadius: '10px',
      animation: 'none',
      iconAnimation: 'none'
    }
  },
  {
    id: 'btn_cyber_dark',
    category: 'Buttons',
    name: 'Cyber Neon Button',
    type: 'BUTTON',
    defaultW: 4,
    defaultH: 3,
    defaultProps: {
      label: 'Trigger Webhook',
      icon: 'pi pi-bolt',
      actionEndpoint: '/webhook/trigger',
      actionMethod: 'POST',
      payload: {}
    },
    defaultStyle: {
      backgroundColor: '#0f172a',
      accentColor: '#0f172a',
      textColor: '#38bdf8',
      borderColor: '#0284c7',
      borderWidth: '1px',
      borderStyle: 'solid',
      fontSize: '12px',
      iconSize: '14px',
      fontWeight: '700',
      borderRadius: '8px',
      animation: 'none',
      iconAnimation: 'bounce'
    }
  },
  {
    id: 'ctrl_toggle_switch',
    category: 'Buttons',
    name: 'Interactive Switch',
    type: 'TOGGLE',
    defaultW: 6,
    defaultH: 3,
    defaultProps: {
      label: 'DNS Filtering',
      bindPath: '$.protection_enabled',
      icon: 'pi pi-shield',
      actionEndpoint: '/control/protection',
      actionMethod: 'POST',
      payload: {enabled: false}
    },
    defaultStyle: {
      backgroundColor: '#ffffff',
      textColor: '#0f172a',
      accentColor: '#10b981',
      borderColor: '#e2e8f0',
      borderWidth: '1px',
      borderStyle: 'solid',
      fontSize: '13px',
      iconSize: '15px',
      fontWeight: '600',
      borderRadius: '10px',
      animation: 'none'
    }
  },

  // --- 2. METRICS (Karty KPI, paski, zegary) ---
  {
    id: 'metric_kpi_blue',
    category: 'Metrics',
    name: 'Blue KPI Card',
    type: 'METRIC',
    defaultW: 6,
    defaultH: 4,
    defaultProps: {label: 'DNS Queries', bindPath: '$.num_dns_queries', unit: '', icon: 'pi pi-chart-line'},
    defaultStyle: {
      backgroundColor: '#eff6ff',
      textColor: '#1e3a8a',
      accentColor: '#2563eb',
      borderColor: '#bfdbfe',
      borderWidth: '1px',
      borderStyle: 'solid',
      fontSize: '22px',
      iconSize: '13px',
      fontWeight: '700',
      borderRadius: '10px',
      textAlign: 'left',
      animation: 'none'
    }
  },
  {
    id: 'metric_kpi_rose',
    category: 'Metrics',
    name: 'Blocked / Alert KPI',
    type: 'METRIC',
    defaultW: 6,
    defaultH: 4,
    defaultProps: {label: 'Blocked Ads', bindPath: '$.num_blocked_filtering', unit: '', icon: 'pi pi-shield'},
    defaultStyle: {
      backgroundColor: '#fff1f2',
      textColor: '#9f1239',
      accentColor: '#e11d48',
      borderColor: '#fecdd3',
      borderWidth: '1px',
      borderStyle: 'solid',
      fontSize: '22px',
      iconSize: '13px',
      fontWeight: '700',
      borderRadius: '10px',
      textAlign: 'left',
      animation: 'none'
    }
  },
  {
    id: 'metric_kpi_dark',
    category: 'Metrics',
    name: 'Dark Telemetry KPI',
    type: 'METRIC',
    defaultW: 6,
    defaultH: 4,
    defaultProps: {label: 'Avg Latency', bindPath: '$.avg_processing_time', unit: 'ms', icon: 'pi pi-bolt'},
    defaultStyle: {
      backgroundColor: '#0f172a',
      textColor: '#f8fafc',
      accentColor: '#38bdf8',
      borderColor: '#334155',
      borderWidth: '1px',
      borderStyle: 'solid',
      fontSize: '22px',
      iconSize: '13px',
      fontWeight: '700',
      borderRadius: '10px',
      textAlign: 'left',
      animation: 'none'
    }
  },
  {
    id: 'metric_gauge_ring',
    category: 'Metrics',
    name: 'Circular Gauge Ring',
    type: 'GAUGE',
    defaultW: 4,
    defaultH: 5,
    defaultProps: {label: 'CPU Load', bindPath: '$.cpu_usage', unit: '%'},
    defaultStyle: {
      backgroundColor: '#ffffff',
      textColor: '#1e293b',
      accentColor: '#3b82f6',
      borderColor: '#e2e8f0',
      borderWidth: '1px',
      borderStyle: 'solid',
      fontSize: '14px',
      fontWeight: '700',
      borderRadius: '12px',
      animation: 'none'
    }
  },
  {
    id: 'metric_progress_bar',
    category: 'Metrics',
    name: 'Linear Progress Bar',
    type: 'PROGRESS',
    defaultW: 8,
    defaultH: 3,
    defaultProps: {label: 'Memory Usage', bindPath: '$.ram_usage', unit: '%', icon: 'pi pi-microchip'},
    defaultStyle: {
      backgroundColor: '#ffffff',
      textColor: '#334155',
      accentColor: '#10b981',
      borderColor: '#e2e8f0',
      borderWidth: '1px',
      borderStyle: 'solid',
      fontSize: '12px',
      fontWeight: '600',
      borderRadius: '10px',
      animation: 'none'
    }
  },
  {
    id: 'metric_sparkbar',
    category: 'Metrics',
    name: 'Sparkbar Mini Chart',
    type: 'SPARKBAR',
    defaultW: 6,
    defaultH: 4,
    defaultProps: {label: 'Network Traffic', bindPath: '$.num_dns_queries', unit: 'req'},
    defaultStyle: {
      backgroundColor: '#ffffff',
      textColor: '#1e293b',
      accentColor: '#6366f1',
      borderColor: '#e2e8f0',
      borderWidth: '1px',
      borderStyle: 'solid',
      fontSize: '15px',
      fontWeight: '700',
      borderRadius: '10px',
      animation: 'none'
    }
  },
  {
    id: 'metric_key_value',
    category: 'Metrics',
    name: 'Key-Value Info Row',
    type: 'KEY_VALUE',
    defaultW: 12,
    defaultH: 2,
    defaultProps: {label: 'Server Version', bindPath: '$.version', unit: '', icon: 'pi pi-server'},
    defaultStyle: {
      backgroundColor: '#f8fafc',
      textColor: '#334155',
      accentColor: '#3b82f6',
      borderColor: '#e2e8f0',
      borderWidth: '1px',
      borderStyle: 'solid',
      fontSize: '12px',
      fontWeight: '600',
      borderRadius: '8px',
      animation: 'none'
    }
  },

  // --- 3. STATUS & BADGES (Kropki statusu, plakietki, logi) ---
  {
    id: 'status_live_pill',
    category: 'Status & Badges',
    name: 'Live Online Pill',
    type: 'STATUS_DOT',
    defaultW: 6,
    defaultH: 2,
    defaultProps: {label: 'Service Active', bindPath: '$.running'},
    defaultStyle: {
      backgroundColor: '#ecfdf5',
      textColor: '#065f46',
      accentColor: '#10b981',
      borderColor: '#a7f3d0',
      borderWidth: '1px',
      borderStyle: 'solid',
      fontSize: '12px',
      fontWeight: '700',
      borderRadius: '999px',
      textAlign: 'center',
      animation: 'none'
    }
  },
  {
    id: 'status_badge_prod',
    category: 'Status & Badges',
    name: 'Production Badge',
    type: 'BADGE',
    defaultW: 4,
    defaultH: 2,
    defaultProps: {text: 'PRODUCTION', icon: 'pi pi-sparkles'},
    defaultStyle: {
      backgroundColor: '#f5f3ff',
      textColor: '#5b21b6',
      accentColor: '#8b5cf6',
      borderColor: '#ddd6fe',
      borderWidth: '1px',
      borderStyle: 'solid',
      fontSize: '10px',
      iconSize: '11px',
      fontWeight: '700',
      borderRadius: '999px',
      textAlign: 'center',
      animation: 'none',
      iconAnimation: 'pulse'
    }
  },
  {
    id: 'status_badge_warn',
    category: 'Status & Badges',
    name: 'Warning Tag',
    type: 'BADGE',
    defaultW: 4,
    defaultH: 2,
    defaultProps: {text: 'HIGH LOAD', icon: 'pi pi-exclamation-triangle'},
    defaultStyle: {
      backgroundColor: '#fffbeb',
      textColor: '#92400e',
      accentColor: '#f59e0b',
      borderColor: '#fde68a',
      borderWidth: '1px',
      borderStyle: 'solid',
      fontSize: '10px',
      iconSize: '11px',
      fontWeight: '700',
      borderRadius: '8px',
      textAlign: 'center',
      animation: 'pulse',
      iconAnimation: 'none'
    }
  },
  {
    id: 'status_terminal_box',
    category: 'Status & Badges',
    name: 'Terminal Output Box',
    type: 'TERMINAL',
    defaultW: 12,
    defaultH: 3,
    defaultProps: {label: 'root@homelab:~#', bindPath: '$.dns_addresses', text: '192.168.1.100:53 [OK]'},
    defaultStyle: {
      backgroundColor: '#090d16',
      textColor: '#34d399',
      accentColor: '#60a5fa',
      borderColor: '#1e293b',
      borderWidth: '1px',
      borderStyle: 'solid',
      fontSize: '11px',
      fontWeight: '600',
      borderRadius: '8px',
      animation: 'none'
    }
  },

  // --- 4. DECOR & TEXT (Nagłówki, ikony dekoracyjne, separatory) ---
  {
    id: 'decor_header_title',
    category: 'Decor & Text',
    name: 'Widget Title Header',
    type: 'TEXT',
    defaultW: 8,
    defaultH: 2,
    defaultProps: {text: 'AdGuard DNS Node', icon: 'pi pi-globe'},
    defaultStyle: {
      backgroundColor: 'transparent',
      textColor: '#0f172a',
      accentColor: '#2563eb',
      borderColor: 'transparent',
      borderWidth: '0px',
      borderStyle: 'none',
      fontSize: '15px',
      iconSize: '16px',
      fontWeight: '700',
      borderRadius: '6px',
      textAlign: 'left',
      animation: 'none'
    }
  },
  {
    id: 'decor_icon_shield',
    category: 'Decor & Text',
    name: 'Floating Shield Icon',
    type: 'ICON',
    defaultW: 3,
    defaultH: 3,
    defaultProps: {icon: 'pi pi-shield', text: 'SAFE'},
    defaultStyle: {
      backgroundColor: '#eff6ff',
      accentColor: '#2563eb',
      textColor: '#1e3a8a',
      borderColor: '#bfdbfe',
      borderWidth: '1px',
      borderStyle: 'solid',
      iconSize: '24px',
      borderRadius: '12px',
      animation: 'none',
      iconAnimation: 'float'
    }
  },
  {
    id: 'decor_icon_spin_cog',
    category: 'Decor & Text',
    name: 'Spinning Engine Icon',
    type: 'ICON',
    defaultW: 3,
    defaultH: 3,
    defaultProps: {icon: 'pi pi-cog', text: 'WORKER'},
    defaultStyle: {
      backgroundColor: '#f8fafc',
      accentColor: '#475569',
      textColor: '#334155',
      borderColor: '#e2e8f0',
      borderWidth: '1px',
      borderStyle: 'solid',
      iconSize: '24px',
      borderRadius: '12px',
      animation: 'none',
      iconAnimation: 'spin'
    }
  },
  {
    id: 'decor_divider_line',
    category: 'Decor & Text',
    name: 'Section Divider',
    type: 'DIVIDER',
    defaultW: 12,
    defaultH: 1,
    defaultProps: {text: 'TELEMETRY'},
    defaultStyle: {
      backgroundColor: 'transparent',
      textColor: '#94a3b8',
      accentColor: '#cbd5e1',
      borderStyle: 'none',
      fontSize: '9px',
      fontWeight: '700',
      borderRadius: '0px',
      animation: 'none'
    }
  }
];

// ============================================================================
// WIELOPAKI (MULTI-PACKS) — ZESTAWY ELEMENTÓW GOTOWE DO UPUSZCZENIA NARAZ
// ============================================================================
export const WIDGET_BUNDLES: WidgetBundlePreset[] = [
  {
    id: 'bundle_header_bar',
    name: 'Header + Live Status Bar',
    description: 'Title header on the left with a live pulsing status pill on the right.',
    badge: 'PACK 12x2',
    footprint: {w: 12, h: 2},
    items: [
      {
        type: 'TEXT', relX: 0, relY: 0, w: 7, h: 2,
        props: {text: 'Service Node #1', icon: 'pi pi-server'},
        style: {
          backgroundColor: '#f8fafc',
          textColor: '#0f172a',
          accentColor: '#2563eb',
          borderColor: '#e2e8f0',
          borderWidth: '1px',
          borderStyle: 'solid',
          fontSize: '14px',
          iconSize: '15px',
          fontWeight: '700',
          borderRadius: '8px',
          textAlign: 'left'
        }
      },
      {
        type: 'STATUS_DOT', relX: 7, relY: 0, w: 5, h: 2,
        props: {label: 'Online', bindPath: '$.running'},
        style: {
          backgroundColor: '#ecfdf5',
          textColor: '#065f46',
          accentColor: '#10b981',
          borderColor: '#a7f3d0',
          borderWidth: '1px',
          borderStyle: 'solid',
          fontSize: '12px',
          fontWeight: '700',
          borderRadius: '999px',
          textAlign: 'center'
        }
      }
    ]
  },
  {
    id: 'bundle_dual_kpi',
    name: 'Dual KPI Comparison Row',
    description: 'Two side-by-side metric cards (Total Queries vs Blocked Filtering).',
    badge: 'PACK 12x4',
    footprint: {w: 12, h: 4},
    items: [
      {
        type: 'METRIC', relX: 0, relY: 0, w: 6, h: 4,
        props: {label: 'Total Queries', bindPath: '$.num_dns_queries', unit: '', icon: 'pi pi-globe'},
        style: {
          backgroundColor: '#eff6ff',
          textColor: '#1e3a8a',
          accentColor: '#2563eb',
          borderColor: '#bfdbfe',
          borderWidth: '1px',
          borderStyle: 'solid',
          fontSize: '20px',
          iconSize: '13px',
          fontWeight: '700',
          borderRadius: '10px',
          textAlign: 'left'
        }
      },
      {
        type: 'METRIC', relX: 6, relY: 0, w: 6, h: 4,
        props: {label: 'Blocked', bindPath: '$.num_blocked_filtering', unit: '', icon: 'pi pi-shield'},
        style: {
          backgroundColor: '#fff1f2',
          textColor: '#9f1239',
          accentColor: '#e11d48',
          borderColor: '#fecdd3',
          borderWidth: '1px',
          borderStyle: 'solid',
          fontSize: '20px',
          iconSize: '13px',
          fontWeight: '700',
          borderRadius: '10px',
          textAlign: 'left'
        }
      }
    ]
  },
  {
    id: 'bundle_action_deck',
    name: 'Control Action Deck',
    description: 'Protection toggle switch paired with Sync and Reboot action buttons.',
    badge: 'PACK 12x3',
    footprint: {w: 12, h: 3},
    items: [
      {
        type: 'TOGGLE', relX: 0, relY: 0, w: 5, h: 3,
        props: {
          label: 'Shield',
          bindPath: '$.protection_enabled',
          icon: 'pi pi-shield',
          actionEndpoint: '/control/protection',
          actionMethod: 'POST',
          payload: {enabled: true}
        },
        style: {
          backgroundColor: '#ffffff',
          textColor: '#0f172a',
          accentColor: '#10b981',
          borderColor: '#cbd5e1',
          borderWidth: '1px',
          borderStyle: 'solid',
          fontSize: '12px',
          fontWeight: '700',
          borderRadius: '10px'
        }
      },
      {
        type: 'BUTTON', relX: 5, relY: 0, w: 4, h: 3,
        props: {
          label: 'Sync',
          icon: 'pi pi-refresh',
          actionEndpoint: '/control/filtering/refresh',
          actionMethod: 'POST',
          payload: {}
        },
        style: {
          backgroundColor: '#2563eb',
          accentColor: '#2563eb',
          textColor: '#ffffff',
          borderColor: '#1d4ed8',
          borderWidth: '1px',
          borderStyle: 'solid',
          fontSize: '12px',
          iconSize: '13px',
          fontWeight: '600',
          borderRadius: '10px'
        }
      },
      {
        type: 'BUTTON', relX: 9, relY: 0, w: 3, h: 3,
        props: {
          label: 'Reboot',
          icon: 'pi pi-power-off',
          actionEndpoint: '/control/restart',
          actionMethod: 'POST',
          payload: {}
        },
        style: {
          backgroundColor: '#e11d48',
          accentColor: '#e11d48',
          textColor: '#ffffff',
          borderColor: '#be123c',
          borderWidth: '1px',
          borderStyle: 'solid',
          fontSize: '11px',
          iconSize: '12px',
          fontWeight: '600',
          borderRadius: '10px'
        }
      }
    ]
  },
  {
    id: 'bundle_vitals_cluster',
    name: 'Server Vitals Cluster',
    description: 'Circular CPU gauge alongside RAM and Disk linear progress bars.',
    badge: 'PACK 12x5',
    footprint: {w: 12, h: 5},
    items: [
      {
        type: 'GAUGE', relX: 0, relY: 0, w: 4, h: 5,
        props: {label: 'CPU', bindPath: '$.cpu_usage', unit: '%'},
        style: {
          backgroundColor: '#ffffff',
          textColor: '#1e293b',
          accentColor: '#3b82f6',
          borderColor: '#e2e8f0',
          borderWidth: '1px',
          borderStyle: 'solid',
          fontSize: '13px',
          fontWeight: '700',
          borderRadius: '12px'
        }
      },
      {
        type: 'PROGRESS', relX: 4, relY: 0, w: 8, h: 2,
        props: {label: 'Memory (RAM)', bindPath: '$.ram_usage', unit: '%', icon: 'pi pi-microchip'},
        style: {
          backgroundColor: '#ffffff',
          textColor: '#334155',
          accentColor: '#10b981',
          borderColor: '#e2e8f0',
          borderWidth: '1px',
          borderStyle: 'solid',
          fontSize: '11px',
          fontWeight: '600',
          borderRadius: '8px'
        }
      },
      {
        type: 'KEY_VALUE', relX: 4, relY: 2, w: 8, h: 3,
        props: {label: 'Version / Uptime', bindPath: '$.version', unit: '', icon: 'pi pi-check-circle'},
        style: {
          backgroundColor: '#f8fafc',
          textColor: '#1e293b',
          accentColor: '#6366f1',
          borderColor: '#e2e8f0',
          borderWidth: '1px',
          borderStyle: 'solid',
          fontSize: '12px',
          fontWeight: '600',
          borderRadius: '8px'
        }
      }
    ]
  },
  {
    id: 'bundle_full_adguard_pro',
    name: 'Full AdGuard Command Center',
    description: 'Complete 12x12 layout: Header, Status, Dual KPIs, Version row, and Control Deck.',
    badge: 'FULL 12x12',
    footprint: {w: 12, h: 12},
    recommendedContainerStyle: {
      backgroundColor: '#ffffff',
      backgroundGradient: 'linear-gradient(180deg, #ffffff 0%, #f8fafc 100%)',
      borderColor: '#cbd5e1'
    },
    items: [
      {
        type: 'TEXT', relX: 0, relY: 0, w: 7, h: 2,
        props: {text: 'AdGuard Home DNS', icon: 'pi pi-shield'},
        style: {
          backgroundColor: 'transparent',
          textColor: '#0f172a',
          accentColor: '#2563eb',
          borderStyle: 'none',
          fontSize: '15px',
          iconSize: '16px',
          fontWeight: '700',
          textAlign: 'left'
        }
      },
      {
        type: 'STATUS_DOT', relX: 7, relY: 0, w: 5, h: 2,
        props: {label: 'Running', bindPath: '$.running'},
        style: {
          backgroundColor: '#ecfdf5',
          textColor: '#065f46',
          accentColor: '#10b981',
          borderColor: '#a7f3d0',
          borderWidth: '1px',
          borderStyle: 'solid',
          fontSize: '12px',
          fontWeight: '700',
          borderRadius: '999px',
          textAlign: 'center'
        }
      },
      {
        type: 'METRIC', relX: 0, relY: 2, w: 6, h: 4,
        props: {label: 'DNS Queries', bindPath: '$.num_dns_queries', unit: '', icon: 'pi pi-chart-line'},
        style: {
          backgroundColor: '#eff6ff',
          textColor: '#1e3a8a',
          accentColor: '#2563eb',
          borderColor: '#bfdbfe',
          borderWidth: '1px',
          borderStyle: 'solid',
          fontSize: '20px',
          iconSize: '13px',
          fontWeight: '700',
          borderRadius: '10px',
          textAlign: 'left'
        }
      },
      {
        type: 'METRIC', relX: 6, relY: 2, w: 6, h: 4,
        props: {label: 'Blocked', bindPath: '$.num_blocked_filtering', unit: '', icon: 'pi pi-lock'},
        style: {
          backgroundColor: '#fff1f2',
          textColor: '#9f1239',
          accentColor: '#e11d48',
          borderColor: '#fecdd3',
          borderWidth: '1px',
          borderStyle: 'solid',
          fontSize: '20px',
          iconSize: '13px',
          fontWeight: '700',
          borderRadius: '10px',
          textAlign: 'left'
        }
      },
      {
        type: 'KEY_VALUE', relX: 0, relY: 6, w: 12, h: 2,
        props: {label: 'Engine Version', bindPath: '$.version', unit: '', icon: 'pi pi-server'},
        style: {
          backgroundColor: '#ffffff',
          textColor: '#334155',
          accentColor: '#3b82f6',
          borderColor: '#e2e8f0',
          borderWidth: '1px',
          borderStyle: 'solid',
          fontSize: '12px',
          fontWeight: '600',
          borderRadius: '8px'
        }
      },
      {
        type: 'DIVIDER', relX: 0, relY: 8, w: 12, h: 1,
        props: {text: 'QUICK CONTROLS'},
        style: {
          backgroundColor: 'transparent',
          textColor: '#94a3b8',
          accentColor: '#cbd5e1',
          borderStyle: 'none',
          fontSize: '9px',
          fontWeight: '700'
        }
      },
      {
        type: 'TOGGLE', relX: 0, relY: 9, w: 6, h: 3,
        props: {
          label: 'Protection',
          bindPath: '$.protection_enabled',
          icon: 'pi pi-shield',
          actionEndpoint: '/control/protection',
          actionMethod: 'POST',
          payload: {enabled: true}
        },
        style: {
          backgroundColor: '#ffffff',
          textColor: '#0f172a',
          accentColor: '#10b981',
          borderColor: '#cbd5e1',
          borderWidth: '1px',
          borderStyle: 'solid',
          fontSize: '12px',
          fontWeight: '700',
          borderRadius: '10px'
        }
      },
      {
        type: 'BUTTON', relX: 6, relY: 9, w: 6, h: 3,
        props: {
          label: 'Refresh Lists',
          icon: 'pi pi-refresh',
          actionEndpoint: '/control/filtering/refresh',
          actionMethod: 'POST',
          payload: {}
        },
        style: {
          backgroundColor: '#2563eb',
          accentColor: '#2563eb',
          textColor: '#ffffff',
          borderColor: '#1d4ed8',
          borderWidth: '1px',
          borderStyle: 'solid',
          fontSize: '12px',
          iconSize: '13px',
          fontWeight: '600',
          borderRadius: '10px'
        }
      }
    ]
  }
];

export function presetToPreviewElement(preset: WidgetPreset): CustomElementConfig {
  return {
    id: 'preview_' + preset.id,
    type: preset.type,
    position: {x: 0, y: 0, w: preset.defaultW, h: preset.defaultH},
    props: structuredClone(preset.defaultProps),
    style: structuredClone(preset.defaultStyle)
  };
}
