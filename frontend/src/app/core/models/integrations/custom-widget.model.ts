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
  | 'TERMINAL'
  // Elements that show a list from the answer, or more than one value.
  | 'LIST'
  | 'TABLE'
  | 'CHART'
  | 'DONUT'
  | 'STATUS_GRID'
  | 'STAT_TREND'
  | 'IMAGE'
  | 'LINK'
  | 'ALERT'
  // Controls that send a value the user picks with their action.
  | 'INPUT'
  | 'SELECT'
  | 'SLIDER';

export type ElementAnimationType = 'none' | 'pulse' | 'bounce' | 'spin' | 'float' | 'glow' | 'shake' | 'blink';

export type PresetCategory = 'Buttons' | 'Controls' | 'Metrics' | 'Status & Badges' | 'Decor & Text' | 'Lists & Tables' | 'Charts';

/** Methods a data source may read with: GET, or POST for APIs that take the question in the body (search, GraphQL). */
export type DataMethod = 'GET' | 'POST';
/** Methods of actions (buttons, toggles, controls and list actions). */
export type ActionMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** What can be done to an answer before the elements read it; see applyDataSteps. */
export type DataStepKind = 'pick' | 'filter' | 'sort' | 'limit' | 'compute' | 'entries' | 'group' | 'flatten';

export interface DataStep {
  id: string;
  kind: DataStepKind;
  /** pick: the part of the answer to keep; sort and group: the field to sort or group by. */
  path?: string;
  /** filter: which elements of the list stay. */
  condition?: DataCondition;
  dir?: 'asc' | 'desc';
  /** limit: how many elements stay. */
  limit?: number;
  /** compute: the new field's name, and its expression (see custom-widget-expr.ts), such as `used / total * 100`. */
  target?: string;
  expression?: string;
  /** group: besides the count, the sum of this field per group. */
  sumPath?: string;
}

/**
 * One request a widget reads data from. A widget may have several; every element picks one (the first when it names
 * none). Paths stay on the integration's own server.
 */
export interface WidgetDataSource {
  id: string;
  name: string;
  endpoint: string;
  method?: DataMethod;
  /** The JSON body of a POST. */
  body?: unknown;
  /** Operations on the answer, in order, before the elements read it. */
  steps?: DataStep[];
}

/** A button on every row of a list or table: its address and body may name the row's fields, like `/vms/{{id}}/start`. */
export interface ItemAction {
  id: string;
  label: string;
  icon?: string;
  endpoint: string;
  method: ActionMethod;
  payload?: Record<string, any>;
  confirm?: boolean;
  tone?: StatusTone;
  /** Only rows for which this holds get the button (the path is inside the row). */
  when?: DataCondition;
}

/** How a value is written: as it comes, or as a number, percentage, size, speed, duration, date... */
export type ValueFormat =
  | 'auto' | 'text' | 'number' | 'percent' | 'bytes' | 'bitrate' | 'duration'
  | 'relative' | 'datetime' | 'date' | 'time' | 'boolean' | 'uppercase' | 'lowercase';

export interface ValueFormatting {
  format?: ValueFormat;
  /** Digits after the decimal point. */
  decimals?: number;
  /** Multiplies the number first, e.g. 100 for a 0..1 ratio shown in percent, 0.001 for ms to s. */
  scale?: number;
  /** Text before the value, such as "v" or "$". */
  prefix?: string;
  /** Shown when the value is missing. */
  fallback?: string;
}

export type ConditionOperator =
  | 'eq' | 'neq' | 'in' | 'gt' | 'gte' | 'lt' | 'lte' | 'between'
  | 'contains' | 'not_contains' | 'starts_with' | 'matches'
  | 'empty' | 'not_empty' | 'truthy' | 'falsy';

/** A test on the data: the value at `path` (the element's own binding when empty) compared with `value`. */
export interface DataCondition {
  path?: string;
  op: ConditionOperator;
  value?: string;
  /** The upper end for `between`. */
  value2?: string;
}

/** One state of an element: when its condition holds, these colours, texts or the icon replace the normal ones. */
export interface ElementStateRule {
  id: string;
  name?: string;
  when: DataCondition;
  style?: Partial<CustomElementStyle>;
  text?: string;
  label?: string;
  icon?: string;
  /** Hide the element while the condition holds. */
  hide?: boolean;
}

export type StatusTone = 'ok' | 'warn' | 'bad' | 'unknown' | 'info';

/** A state of the whole widget, such as "Down" or "Under load": another frame and a banner while it holds. */
export interface WidgetStateRule {
  id: string;
  name: string;
  /** The data source the condition reads; the first one when empty. */
  sourceId?: string;
  when: DataCondition;
  tone: StatusTone;
  /** Colours of the widget while in this state; empty keeps the normal ones. */
  backgroundColor?: string;
  borderColor?: string;
  /** A line across the top of the widget; may use {{path}} placeholders. */
  banner?: string;
  /** Pulse the frame to draw attention. */
  pulse?: boolean;
}

/** What to do with a list before showing it or turning it into one value. */
export type Aggregate = 'none' | 'count' | 'sum' | 'avg' | 'min' | 'max' | 'first' | 'last' | 'join';

export interface ArrayQuery {
  /** Keep only the elements that meet this; its path is inside one element. */
  filter?: DataCondition;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  limit?: number;
  aggregate?: Aggregate;
  /** The field of each element that is summed, averaged... */
  aggregatePath?: string;
}

export interface TableColumn {
  id: string;
  header: string;
  path: string;
  format?: ValueFormat;
  unit?: string;
  /** Show the value as a coloured status dot instead of text. */
  status?: boolean;
}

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
  /** A name for the layers list; the type is shown when empty. */
  name?: string;
  /** Locked elements cannot be moved or resized on the canvas. */
  locked?: boolean;
  props: {
    /** Text; may hold {{path}} placeholders filled from the data. */
    text?: string;
    label?: string;
    icon?: string;
    /** Where the value comes from: a path into the GET answer, such as `data.cpu` or `items[0].name`. */
    bindPath?: string;
    unit?: string;
    /** How the value is written. */
    format?: ValueFormatting;
    /** When the path holds a list: filter, sort, limit, or one value out of it (count, sum...). */
    query?: ArrayQuery;
    // Gauges and bars: the range of the value (0..100 by default); maxPath reads the maximum from the data.
    min?: number;
    max?: number;
    maxPath?: string;
    // Lists, tables, charts and status grids: fields inside one element of the list.
    itemLabelPath?: string;
    itemValuePath?: string;
    itemStatusPath?: string;
    itemIconPath?: string;
    itemFormat?: ValueFormatting;
    columns?: TableColumn[];
    // Status words: which values are good or a warning (comma-separated); otherwise common words decide.
    okValues?: string;
    warnValues?: string;
    // Charts.
    chartKind?: 'line' | 'area' | 'bar';
    /** A number, not a list: keep this many past values, one per refresh, and draw them. */
    historySize?: number;
    // Images and links: the address, may hold {{path}} placeholders.
    url?: string;
    openInNewTab?: boolean;
    imageFit?: 'contain' | 'cover';
    // Alerts.
    tone?: StatusTone;
    /** Which of the widget's data sources the element reads; the first one when empty or unknown. */
    sourceId?: string;
    // Actions. The address and the body may hold {{path}} placeholders; controls add {{value}}, lists the row's fields.
    actionEndpoint?: string;
    actionMethod?: ActionMethod;
    payload?: Record<string, any>;
    /** Ask before running the action. */
    confirm?: boolean;
    /** After the action: read the data again (default) or leave it. */
    refreshAfter?: boolean;
    /** Shown for a moment when the action worked; may hold placeholders. */
    successText?: string;
    /** Buttons on every row of a list or table. */
    itemActions?: ItemAction[];
    // Controls (INPUT, SELECT, SLIDER): the value the user picks is {{value}} in the action's address and body.
    inputType?: 'text' | 'number' | 'password';
    placeholder?: string;
    /** SELECT: fixed choices, comma-separated ("low, medium, high" or "Low=1, High=2"). */
    options?: string;
    /** SELECT: or the choices from a list in the data, with itemLabelPath / itemValuePath. */
    optionsPath?: string;
    step?: number;
  };
  style: CustomElementStyle;
  /** States: other colours, texts, icon or hidden, depending on the data. */
  rules?: ElementStateRule[];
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

/** Texts for the moments without data. */
export interface WidgetMessages {
  /** Shown while the first answer is awaited. */
  loading?: string;
  /** Shown when the request fails. */
  error?: string;
  /** Shown when the answer is empty. */
  empty?: string;
  /** On a failed refresh, keep showing the last answer (marked as stale) instead of the error. */
  keepLastOnError?: boolean;
}

export interface CustomWidgetSettings {
  name?: string;
  /** The refresh interval, and the first source's address for widgets made before there were several sources. */
  dataSource?: {
    endpoint: string;
    refreshIntervalSec?: number;
  };
  /** Every request the widget reads; the first is the main one. Missing: only dataSource.endpoint, with GET. */
  dataSources?: WidgetDataSource[];
  microGrid: { columns: number; rows: number };
  containerStyle?: WidgetContainerStyle;
  /** Swap the design's neutral colours for the app theme's; see custom-widget-theme.ts. Missing means true. */
  followAppTheme?: boolean;
  elements: CustomElementConfig[];
  /** States of the whole widget, checked in order; the first that holds is shown. */
  widgetStates?: WidgetStateRule[];
  messages?: WidgetMessages;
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
  defaultRules?: ElementStateRule[];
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
  rules?: ElementStateRule[];
}

export interface WidgetBundlePreset {
  id: string;
  name: string;
  description: string;
  badge: string;
  footprint: { w: number; h: number };
  recommendedContainerStyle?: Partial<WidgetContainerStyle>;
  /** States of the whole widget, applied with a full-size pack. */
  widgetStates?: WidgetStateRule[];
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

/** Animations an element or its icon can have; the labels are APP.STUDIO.ANIM.<value>. */
export const ANIMATION_OPTIONS: ElementAnimationType[] = ['none', 'pulse', 'float', 'bounce', 'spin', 'glow', 'shake', 'blink'];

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
      backgroundColor: 'var(--p-primary-color)',
      accentColor: 'var(--p-primary-color)',
      textColor: 'var(--p-primary-contrast-color)',
      borderColor: 'transparent',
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
      backgroundColor: '#fff1f2',
      accentColor: '#e11d48',
      textColor: '#e11d48',
      borderColor: '#fecdd3',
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
      backgroundColor: '#ecfdf5',
      accentColor: '#059669',
      textColor: '#047857',
      borderColor: '#a7f3d0',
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
      backgroundColor: '#ffffff',
      accentColor: '#64748b',
      textColor: '#334155',
      borderColor: '#e2e8f0',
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
    name: 'Violet Button',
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
      backgroundColor: '#f5f3ff',
      accentColor: '#8b5cf6',
      textColor: '#7c3aed',
      borderColor: '#ddd6fe',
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
    name: 'Sky KPI Card',
    type: 'METRIC',
    defaultW: 6,
    defaultH: 4,
    defaultProps: {label: 'Avg Latency', bindPath: '$.avg_processing_time', unit: 'ms', icon: 'pi pi-bolt'},
    defaultStyle: {
      backgroundColor: '#f0f9ff',
      textColor: '#0c4a6e',
      accentColor: '#0ea5e9',
      borderColor: '#bae6fd',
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
  },
  // --- 5. LISTS & TABLES (several values out of a list in the answer) ---
  {
    id: 'list_services',
    category: 'Lists & Tables',
    name: 'Service list with status',
    type: 'LIST',
    defaultW: 12,
    defaultH: 5,
    defaultProps: {
      label: 'Services', bindPath: 'services', itemLabelPath: 'name', itemValuePath: 'latency', itemStatusPath: 'status',
      itemFormat: {format: 'number', decimals: 0}, unit: 'ms', icon: 'pi pi-list'
    },
    defaultStyle: {
      backgroundColor: '#ffffff', textColor: '#1e293b', accentColor: '#2563eb', borderColor: '#e2e8f0',
      borderWidth: '1px', borderStyle: 'solid', fontSize: '12px', borderRadius: '10px'
    }
  },
  {
    id: 'list_containers',
    category: 'Lists & Tables',
    name: 'Top containers by CPU',
    type: 'LIST',
    defaultW: 12,
    defaultH: 5,
    defaultProps: {
      label: 'Busiest containers', bindPath: 'containers', itemLabelPath: 'name', itemValuePath: 'cpu', itemStatusPath: 'state',
      itemFormat: {format: 'percent', decimals: 1}, query: {sortBy: 'cpu', sortDir: 'desc', limit: 4}, icon: 'pi pi-box'
    },
    defaultStyle: {
      backgroundColor: '#f8fafc', textColor: '#1e293b', accentColor: '#6366f1', borderColor: '#e2e8f0',
      borderWidth: '1px', borderStyle: 'solid', fontSize: '12px', borderRadius: '10px'
    }
  },
  {
    id: 'table_disks',
    category: 'Lists & Tables',
    name: 'Disk table',
    type: 'TABLE',
    defaultW: 12,
    defaultH: 5,
    defaultProps: {
      label: 'Disks', bindPath: 'disks',
      columns: [
        {id: 'c1', header: 'Disk', path: 'name'},
        {id: 'c2', header: 'Used', path: 'used_percent', format: 'percent'},
        {id: 'c3', header: 'Temp', path: 'temp', unit: '°C', format: 'number'},
        {id: 'c4', header: 'Health', path: 'health', status: true}
      ]
    },
    defaultStyle: {
      backgroundColor: '#ffffff', textColor: '#1e293b', accentColor: '#0ea5e9', borderColor: '#e2e8f0',
      borderWidth: '1px', borderStyle: 'solid', fontSize: '12px', borderRadius: '10px'
    }
  },
  {
    id: 'table_top_clients',
    category: 'Lists & Tables',
    name: 'Top 5 table',
    type: 'TABLE',
    defaultW: 12,
    defaultH: 5,
    defaultProps: {
      label: 'Top clients', bindPath: 'top_clients', query: {sortBy: 'queries', sortDir: 'desc', limit: 5},
      columns: [
        {id: 'c1', header: 'Client', path: 'client'},
        {id: 'c2', header: 'Queries', path: 'queries', format: 'number'}
      ]
    },
    defaultStyle: {
      backgroundColor: '#ffffff', textColor: '#1e293b', accentColor: '#10b981', borderColor: '#e2e8f0',
      borderWidth: '1px', borderStyle: 'solid', fontSize: '12px', borderRadius: '10px'
    }
  },
  {
    id: 'grid_containers',
    category: 'Lists & Tables',
    name: 'Status grid',
    type: 'STATUS_GRID',
    defaultW: 12,
    defaultH: 3,
    defaultProps: {label: 'Containers', bindPath: 'containers', itemLabelPath: 'name', itemStatusPath: 'state'},
    defaultStyle: {
      backgroundColor: 'transparent', textColor: '#334155', accentColor: '#10b981', borderColor: 'transparent',
      borderStyle: 'none', fontSize: '11px', borderRadius: '8px'
    }
  },
  {
    id: 'metric_count_running',
    category: 'Lists & Tables',
    name: 'Count matching items',
    type: 'METRIC',
    defaultW: 6,
    defaultH: 3,
    defaultProps: {
      label: 'Running', bindPath: 'containers', icon: 'pi pi-play',
      query: {filter: {path: 'state', op: 'eq', value: 'running'}, aggregate: 'count'}
    },
    defaultStyle: {
      backgroundColor: '#ecfdf5', textColor: '#065f46', accentColor: '#10b981', borderColor: '#a7f3d0',
      borderWidth: '1px', borderStyle: 'solid', fontSize: '22px', fontWeight: '800', borderRadius: '10px', textAlign: 'left'
    }
  },

  // --- 6. CHARTS ---
  {
    id: 'chart_line',
    category: 'Charts',
    name: 'Line chart from a list',
    type: 'CHART',
    defaultW: 12,
    defaultH: 4,
    defaultProps: {label: 'Traffic', bindPath: 'traffic', chartKind: 'line', unit: 'Mb/s', format: {format: 'number', decimals: 1}},
    defaultStyle: {
      backgroundColor: '#ffffff', textColor: '#1e293b', accentColor: '#3b82f6', borderColor: '#e2e8f0',
      borderWidth: '1px', borderStyle: 'solid', fontSize: '12px', borderRadius: '10px'
    }
  },
  {
    id: 'chart_history',
    category: 'Charts',
    name: 'History of one value',
    type: 'CHART',
    defaultW: 12,
    defaultH: 4,
    defaultProps: {label: 'CPU over time', bindPath: 'cpu_usage', chartKind: 'area', historySize: 30, format: {format: 'percent'}},
    defaultStyle: {
      backgroundColor: '#f5f3ff', textColor: '#4c1d95', accentColor: '#8b5cf6', borderColor: '#ddd6fe',
      borderWidth: '1px', borderStyle: 'solid', fontSize: '12px', borderRadius: '10px'
    }
  },
  {
    id: 'chart_bars',
    category: 'Charts',
    name: 'Bar chart',
    type: 'CHART',
    defaultW: 12,
    defaultH: 4,
    defaultProps: {
      label: 'Queries per client', bindPath: 'top_clients', chartKind: 'bar', itemLabelPath: 'client', itemValuePath: 'queries',
      query: {sortBy: 'queries', sortDir: 'desc', limit: 6}
    },
    defaultStyle: {
      backgroundColor: '#ffffff', textColor: '#1e293b', accentColor: '#10b981', borderColor: '#e2e8f0',
      borderWidth: '1px', borderStyle: 'solid', fontSize: '12px', borderRadius: '10px'
    }
  },
  {
    id: 'donut_storage',
    category: 'Charts',
    name: 'Donut of shares',
    type: 'DONUT',
    defaultW: 8,
    defaultH: 5,
    defaultProps: {label: 'Storage', bindPath: 'storage', itemLabelPath: 'name', itemValuePath: 'bytes', itemFormat: {format: 'bytes'}},
    defaultStyle: {
      backgroundColor: '#ffffff', textColor: '#1e293b', accentColor: '#f59e0b', borderColor: '#e2e8f0',
      borderWidth: '1px', borderStyle: 'solid', fontSize: '11px', borderRadius: '10px'
    }
  },
  {
    id: 'stat_trend',
    category: 'Charts',
    name: 'Value with trend',
    type: 'STAT_TREND',
    defaultW: 6,
    defaultH: 4,
    defaultProps: {label: 'DNS queries', bindPath: 'num_dns_queries', historySize: 20, icon: 'pi pi-chart-line'},
    defaultStyle: {
      backgroundColor: '#eff6ff', textColor: '#1e3a8a', accentColor: '#2563eb', borderColor: '#bfdbfe',
      borderWidth: '1px', borderStyle: 'solid', fontSize: '22px', fontWeight: '800', borderRadius: '10px', textAlign: 'left'
    }
  },
  {
    id: 'gauge_memory',
    category: 'Charts',
    name: 'Gauge of used / total',
    type: 'GAUGE',
    defaultW: 4,
    defaultH: 5,
    defaultProps: {label: 'Memory', bindPath: 'memory.used', maxPath: 'memory.total'},
    defaultStyle: {
      backgroundColor: '#ffffff', textColor: '#1e293b', accentColor: '#f43f5e', borderColor: '#e2e8f0',
      borderWidth: '1px', borderStyle: 'solid', fontSize: '12px', borderRadius: '12px'
    },
    defaultRules: [
      {id: 'r_mem_ok', name: 'Under 70%', when: {path: 'memory.used', op: 'lt', value: '11000000000'}, style: {accentColor: '#10b981'}}
    ]
  },

  // --- 7. MORE STATUS, TEXT AND DECOR ---
  {
    id: 'alert_threshold',
    category: 'Status & Badges',
    name: 'Alert shown above a limit',
    type: 'ALERT',
    defaultW: 12,
    defaultH: 2,
    defaultProps: {text: 'High CPU: {{cpu_usage|percent}}', tone: 'warn', icon: 'pi pi-exclamation-triangle', bindPath: 'cpu_usage'},
    defaultStyle: {
      backgroundColor: '#fffbeb', textColor: '#92400e', accentColor: '#f59e0b', borderColor: '#fde68a',
      borderWidth: '1px', borderStyle: 'solid', fontSize: '12px', fontWeight: '700', borderRadius: '10px', animation: 'pulse'
    },
    defaultRules: [{id: 'r_alert_hide', name: 'Hidden below 80%', when: {op: 'lt', value: '80'}, hide: true}]
  },
  {
    id: 'badge_state',
    category: 'Status & Badges',
    name: 'Badge coloured by state',
    type: 'BADGE',
    defaultW: 4,
    defaultH: 2,
    defaultProps: {text: '{{status|uppercase}}', bindPath: 'status', icon: 'pi pi-circle-fill'},
    defaultStyle: {
      backgroundColor: '#fef2f2', textColor: '#991b1b', accentColor: '#ef4444', borderColor: '#fecaca',
      borderWidth: '1px', borderStyle: 'solid', fontSize: '11px', iconSize: '8px', fontWeight: '800', borderRadius: '999px'
    },
    defaultRules: [
      {
        id: 'r_badge_ok', name: 'Running', when: {op: 'in', value: 'running,online,ok'},
        style: {backgroundColor: '#ecfdf5', textColor: '#065f46', accentColor: '#10b981', borderColor: '#a7f3d0'}
      },
      {
        id: 'r_badge_warn', name: 'Degraded', when: {op: 'in', value: 'degraded,paused,starting'},
        style: {backgroundColor: '#fffbeb', textColor: '#92400e', accentColor: '#f59e0b', borderColor: '#fde68a'}
      }
    ]
  },
  {
    id: 'metric_uptime',
    category: 'Metrics',
    name: 'Uptime',
    type: 'METRIC',
    defaultW: 6,
    defaultH: 3,
    defaultProps: {label: 'Uptime', bindPath: 'uptime', format: {format: 'duration'}, icon: 'pi pi-clock'},
    defaultStyle: {
      backgroundColor: '#ffffff', textColor: '#1e293b', accentColor: '#0ea5e9', borderColor: '#e2e8f0',
      borderWidth: '1px', borderStyle: 'solid', fontSize: '20px', fontWeight: '700', borderRadius: '10px', textAlign: 'left'
    }
  },
  {
    id: 'metric_last_update',
    category: 'Metrics',
    name: 'Time since',
    type: 'KEY_VALUE',
    defaultW: 12,
    defaultH: 2,
    defaultProps: {label: 'Last backup', bindPath: 'last_backup', format: {format: 'relative'}, icon: 'pi pi-history'},
    defaultStyle: {
      backgroundColor: '#f8fafc', textColor: '#334155', accentColor: '#64748b', borderColor: '#e2e8f0',
      borderWidth: '1px', borderStyle: 'solid', fontSize: '12px', borderRadius: '8px'
    },
    defaultRules: [
      {id: 'r_backup_old', name: 'Older than a day', when: {path: 'backup_age_hours', op: 'gt', value: '24'},
        style: {backgroundColor: '#fef2f2', textColor: '#991b1b', accentColor: '#ef4444', borderColor: '#fecaca'}, icon: 'pi pi-exclamation-circle'}
    ]
  },
  {
    id: 'metric_bytes',
    category: 'Metrics',
    name: 'Size in bytes',
    type: 'METRIC',
    defaultW: 6,
    defaultH: 3,
    defaultProps: {label: 'Free space', bindPath: 'free_bytes', format: {format: 'bytes'}, icon: 'pi pi-database'},
    defaultStyle: {
      backgroundColor: '#ffffff', textColor: '#1e293b', accentColor: '#f59e0b', borderColor: '#e2e8f0',
      borderWidth: '1px', borderStyle: 'solid', fontSize: '20px', fontWeight: '700', borderRadius: '10px', textAlign: 'left'
    }
  },
  {
    id: 'text_template',
    category: 'Decor & Text',
    name: 'Text with values',
    type: 'TEXT',
    defaultW: 12,
    defaultH: 2,
    defaultProps: {text: '{{hostname}} · {{version}}', icon: 'pi pi-server'},
    defaultStyle: {
      backgroundColor: 'transparent', textColor: '#0f172a', accentColor: '#2563eb', borderColor: 'transparent',
      borderStyle: 'none', fontSize: '14px', fontWeight: '700', textAlign: 'left'
    }
  },
  {
    id: 'link_open',
    category: 'Buttons',
    name: 'Link to a page',
    type: 'LINK',
    defaultW: 6,
    defaultH: 2,
    defaultProps: {label: 'Open web UI', url: 'https://{{hostname}}', openInNewTab: true, icon: 'pi pi-external-link'},
    defaultStyle: {
      backgroundColor: '#f8fafc', textColor: '#2563eb', accentColor: '#2563eb', borderColor: '#cbd5e1',
      borderWidth: '1px', borderStyle: 'solid', fontSize: '12px', fontWeight: '600', borderRadius: '8px'
    }
  },
  {
    id: 'image',
    category: 'Decor & Text',
    name: 'Image',
    type: 'IMAGE',
    defaultW: 4,
    defaultH: 4,
    defaultProps: {url: 'brand/logo-mark.png', imageFit: 'contain'},
    defaultStyle: {backgroundColor: 'transparent', borderColor: 'transparent', borderStyle: 'none', borderRadius: '8px'}
  },
  // --- CONTROLS AND LISTS WITH ACTIONS ---
  {
    id: 'control_slider',
    category: 'Controls',
    name: 'Slider',
    type: 'SLIDER',
    defaultW: 12,
    defaultH: 3,
    defaultProps: {
      label: 'Fan speed', bindPath: 'fan_speed', min: 0, max: 100, step: 5, unit: '%',
      actionEndpoint: '/fan', actionMethod: 'PUT', payload: {speed: '{{value}}'}, successText: 'Fan set to {{value}}%'
    },
    defaultStyle: {backgroundColor: '#ffffff', textColor: '#1e293b', accentColor: '#2563eb', borderColor: '#e2e8f0', borderWidth: '1px', borderStyle: 'solid', fontSize: '12px', borderRadius: '10px', textAlign: 'left'}
  },
  {
    id: 'control_select',
    category: 'Controls',
    name: 'Choice',
    type: 'SELECT',
    defaultW: 12,
    defaultH: 3,
    defaultProps: {
      label: 'Power profile', bindPath: 'profile', options: 'Quiet=quiet, Balanced=balanced, Performance=performance',
      actionEndpoint: '/profile', actionMethod: 'POST', payload: {profile: '{{value}}'}
    },
    defaultStyle: {backgroundColor: '#ffffff', textColor: '#1e293b', accentColor: '#2563eb', borderColor: '#e2e8f0', borderWidth: '1px', borderStyle: 'solid', fontSize: '12px', borderRadius: '10px', textAlign: 'left'}
  },
  {
    id: 'control_select_data',
    category: 'Controls',
    name: 'Choice from the data',
    type: 'SELECT',
    defaultW: 12,
    defaultH: 3,
    defaultProps: {
      label: 'Restore backup', optionsPath: 'backups', itemLabelPath: 'name', itemValuePath: 'id', placeholder: 'Pick a backup',
      actionEndpoint: '/backups/{{value}}/restore', actionMethod: 'POST', confirm: true
    },
    defaultStyle: {backgroundColor: '#ffffff', textColor: '#1e293b', accentColor: '#2563eb', borderColor: '#e2e8f0', borderWidth: '1px', borderStyle: 'solid', fontSize: '12px', borderRadius: '10px', textAlign: 'left'}
  },
  {
    id: 'control_input',
    category: 'Controls',
    name: 'Text field',
    type: 'INPUT',
    defaultW: 12,
    defaultH: 3,
    defaultProps: {
      text: 'Send a message', placeholder: 'Type and press Enter', icon: 'pi pi-send', inputType: 'text',
      actionEndpoint: '/notify', actionMethod: 'POST', payload: {message: '{{value}}'}, successText: 'Sent'
    },
    defaultStyle: {backgroundColor: '#ffffff', textColor: '#1e293b', accentColor: '#2563eb', borderColor: '#e2e8f0', borderWidth: '1px', borderStyle: 'solid', fontSize: '12px', borderRadius: '10px', textAlign: 'left'}
  },
  {
    id: 'control_number',
    category: 'Controls',
    name: 'Number field',
    type: 'INPUT',
    defaultW: 12,
    defaultH: 3,
    defaultProps: {
      text: 'Target temperature', bindPath: 'target_temp', inputType: 'number', step: 0.5, label: 'Set', icon: 'pi pi-check',
      actionEndpoint: '/thermostat', actionMethod: 'PATCH', payload: {target: '{{value}}'}
    },
    defaultStyle: {backgroundColor: '#ffffff', textColor: '#1e293b', accentColor: '#2563eb', borderColor: '#e2e8f0', borderWidth: '1px', borderStyle: 'solid', fontSize: '12px', borderRadius: '10px', textAlign: 'left'}
  },
  {
    id: 'btn_get',
    category: 'Buttons',
    name: 'GET button',
    type: 'BUTTON',
    defaultW: 6,
    defaultH: 3,
    defaultProps: {label: 'Start scan', icon: 'pi pi-search', actionEndpoint: '/scan', actionMethod: 'GET', successText: 'Scan started'},
    defaultStyle: {
      backgroundColor: '#f0fdfa', accentColor: '#0d9488', textColor: '#0f766e', borderColor: '#99f6e4', borderWidth: '1px', borderStyle: 'solid',
      fontSize: '13px', iconSize: '14px', fontWeight: '600', borderRadius: '10px'
    }
  },
  {
    id: 'list_actions',
    category: 'Lists & Tables',
    name: 'List with actions',
    type: 'LIST',
    defaultW: 12,
    defaultH: 6,
    defaultProps: {
      label: 'Containers', bindPath: 'containers', itemLabelPath: 'name', itemStatusPath: 'state', icon: 'pi pi-box',
      query: {limit: 5},
      itemActions: [
        {id: 'a_start', label: 'Start {{name}}', icon: 'pi pi-play', endpoint: '/containers/{{name}}/start', method: 'POST', tone: 'ok',
          when: {path: 'state', op: 'neq', value: 'running'}},
        {id: 'a_restart', label: 'Restart {{name}}', icon: 'pi pi-refresh', endpoint: '/containers/{{name}}/restart', method: 'POST', tone: 'warn',
          confirm: true, when: {path: 'state', op: 'eq', value: 'running'}},
        {id: 'a_stop', label: 'Stop {{name}}', icon: 'pi pi-stop', endpoint: '/containers/{{name}}/stop', method: 'POST', tone: 'bad',
          confirm: true, when: {path: 'state', op: 'eq', value: 'running'}}
      ]
    },
    defaultStyle: {
      backgroundColor: '#f8fafc', textColor: '#1e293b', accentColor: '#6366f1', borderColor: '#e2e8f0',
      borderWidth: '1px', borderStyle: 'solid', fontSize: '12px', borderRadius: '10px'
    }
  },
  {
    id: 'table_actions',
    category: 'Lists & Tables',
    name: 'Table with actions',
    type: 'TABLE',
    defaultW: 12,
    defaultH: 6,
    defaultProps: {
      label: 'Disks', bindPath: 'disks',
      columns: [
        {id: 'c_name', header: 'Disk', path: 'name'},
        {id: 'c_used', header: 'Used', path: 'used_percent', format: 'percent'},
        {id: 'c_health', header: 'Health', path: 'health', status: true}
      ],
      itemActions: [
        {id: 'a_smart', label: 'SMART test on {{name}}', icon: 'pi pi-heart', endpoint: '/disks/{{name}}/smart', method: 'POST', tone: 'info'},
        {id: 'a_spin', label: 'Spin down {{name}}', icon: 'pi pi-moon', endpoint: '/disks/{{name}}/standby', method: 'PUT', tone: 'warn', confirm: true}
      ]
    },
    defaultStyle: {
      backgroundColor: '#ffffff', textColor: '#1e293b', accentColor: '#0ea5e9', borderColor: '#e2e8f0',
      borderWidth: '1px', borderStyle: 'solid', fontSize: '12px', borderRadius: '10px'
    }
  },
  // --- MORE BLOCKS IN THE SOFT STYLE OF THE APP ---
  {
    id: 'metric_temperature',
    category: 'Metrics',
    name: 'Temperature with states',
    type: 'METRIC',
    defaultW: 6,
    defaultH: 3,
    defaultProps: {label: 'Temperature', bindPath: 'temperature', unit: '°C', icon: 'pi pi-sun', format: {format: 'number', decimals: 0}},
    defaultStyle: {
      backgroundColor: '#ffffff', textColor: '#1e293b', accentColor: '#10b981', borderColor: '#e2e8f0', borderWidth: '1px', borderStyle: 'solid',
      fontSize: '22px', fontWeight: '800', borderRadius: '10px', textAlign: 'left'
    },
    defaultRules: [
      {id: 'r_temp_hot', name: 'Hot', when: {op: 'gte', value: '60'}, style: {backgroundColor: '#fff1f2', textColor: '#9f1239', accentColor: '#e11d48', borderColor: '#fecdd3'}},
      {id: 'r_temp_warm', name: 'Warm', when: {op: 'gte', value: '45'}, style: {backgroundColor: '#fffbeb', textColor: '#92400e', accentColor: '#f59e0b', borderColor: '#fde68a'}}
    ]
  },
  {
    id: 'progress_used_total',
    category: 'Metrics',
    name: 'Bar of used / total',
    type: 'PROGRESS',
    defaultW: 12,
    defaultH: 2,
    defaultProps: {label: 'Memory', bindPath: 'memory.used', maxPath: 'memory.total', icon: 'pi pi-microchip'},
    defaultStyle: {
      backgroundColor: '#ffffff', textColor: '#334155', accentColor: '#6366f1', borderColor: '#e2e8f0', borderWidth: '1px', borderStyle: 'solid',
      fontSize: '12px', fontWeight: '600', borderRadius: '10px'
    },
    defaultRules: [{id: 'r_used_high', name: 'Above 90%', when: {path: 'memory.used', op: 'gt', value: '14400000000'}, style: {accentColor: '#e11d48'}}]
  },
  {
    id: 'metric_problems',
    category: 'Lists & Tables',
    name: 'Count of problems',
    type: 'METRIC',
    defaultW: 6,
    defaultH: 3,
    defaultProps: {
      label: 'Need attention', bindPath: 'services', icon: 'pi pi-exclamation-circle',
      query: {filter: {path: 'status', op: 'neq', value: 'online'}, aggregate: 'count'}
    },
    defaultStyle: {
      backgroundColor: '#fff1f2', textColor: '#9f1239', accentColor: '#e11d48', borderColor: '#fecdd3', borderWidth: '1px', borderStyle: 'solid',
      fontSize: '22px', fontWeight: '800', borderRadius: '10px', textAlign: 'left'
    }
  },
  {
    id: 'grid_services',
    category: 'Status & Badges',
    name: 'Service status tiles',
    type: 'STATUS_GRID',
    defaultW: 12,
    defaultH: 3,
    defaultProps: {label: 'Services', bindPath: 'services', itemLabelPath: 'name', itemStatusPath: 'status'},
    defaultStyle: {
      backgroundColor: '#ffffff', textColor: '#334155', accentColor: '#10b981', borderColor: '#e2e8f0', borderWidth: '1px', borderStyle: 'solid',
      fontSize: '11px', borderRadius: '10px'
    }
  },
  {
    id: 'badge_version',
    category: 'Status & Badges',
    name: 'Version tag',
    type: 'BADGE',
    defaultW: 4,
    defaultH: 2,
    defaultProps: {text: '{{version}}', bindPath: 'version', icon: 'pi pi-tag'},
    defaultStyle: {
      backgroundColor: '#f1f5f9', textColor: '#334155', accentColor: '#64748b', borderColor: '#e2e8f0', borderWidth: '1px', borderStyle: 'solid',
      fontSize: '11px', iconSize: '10px', fontWeight: '700', borderRadius: '999px'
    }
  },
  {
    id: 'chart_bars_disks',
    category: 'Charts',
    name: 'Bars from a list of items',
    type: 'CHART',
    defaultW: 12,
    defaultH: 4,
    defaultProps: {
      label: 'Disk usage', bindPath: 'disks', chartKind: 'bar', itemLabelPath: 'name', itemValuePath: 'used_percent',
      format: {format: 'percent'}, query: {sortBy: 'used_percent', sortDir: 'desc'}
    },
    defaultStyle: {
      backgroundColor: '#ffffff', textColor: '#1e293b', accentColor: '#0ea5e9', borderColor: '#e2e8f0', borderWidth: '1px', borderStyle: 'solid',
      fontSize: '11px', borderRadius: '10px'
    }
  },
  {
    id: 'btn_delete_confirm',
    category: 'Buttons',
    name: 'Delete with a question',
    type: 'BUTTON',
    defaultW: 6,
    defaultH: 3,
    defaultProps: {
      label: 'Delete old logs', icon: 'pi pi-trash', actionEndpoint: '/logs?older_than=30d', actionMethod: 'DELETE', confirm: true,
      successText: 'Old logs deleted'
    },
    defaultStyle: {
      backgroundColor: '#ffffff', accentColor: '#e11d48', textColor: '#e11d48', borderColor: '#fecdd3', borderWidth: '1px', borderStyle: 'solid',
      fontSize: '13px', iconSize: '14px', fontWeight: '600', borderRadius: '10px'
    }
  },
  {
    id: 'section_label',
    category: 'Decor & Text',
    name: 'Section heading',
    type: 'TEXT',
    defaultW: 12,
    defaultH: 2,
    defaultProps: {text: 'STORAGE', icon: 'pi pi-database'},
    defaultStyle: {
      backgroundColor: 'transparent', textColor: '#64748b', accentColor: '#64748b', borderColor: 'transparent', borderStyle: 'none',
      fontSize: '11px', iconSize: '11px', fontWeight: '800', textAlign: 'left'
    }
  },
];

// ============================================================================
// WIELOPAKI (MULTI-PACKS) — ZESTAWY ELEMENTÓW GOTOWE DO UPUSZCZENIA NARAZ
// ============================================================================
export const WIDGET_BUNDLES: WidgetBundlePreset[] = [
  {
    id: 'bundle_containers',
    name: 'Container overview',
    description: 'A count of running containers, a status square for each and the busiest ones.',
    badge: '12x10',
    footprint: {w: 12, h: 10},
    items: [
      {
        type: 'TEXT', relX: 0, relY: 0, w: 8, h: 2,
        props: {text: 'Containers', icon: 'pi pi-box'},
        style: {backgroundColor: 'transparent', textColor: '#0f172a', accentColor: '#6366f1', borderStyle: 'none', fontSize: '15px', fontWeight: '800', textAlign: 'left'}
      },
      {
        type: 'BADGE', relX: 8, relY: 0, w: 4, h: 2,
        props: {text: '{{containers.length}} total', bindPath: 'containers'},
        style: {backgroundColor: '#eef2ff', textColor: '#3730a3', accentColor: '#6366f1', borderColor: '#c7d2fe', borderWidth: '1px', borderStyle: 'solid', fontSize: '10px', fontWeight: '800', borderRadius: '999px'}
      },
      {
        type: 'STATUS_GRID', relX: 0, relY: 2, w: 12, h: 3,
        props: {bindPath: 'containers', itemLabelPath: 'name', itemStatusPath: 'state'},
        style: {backgroundColor: 'transparent', textColor: '#334155', borderStyle: 'none', fontSize: '11px'}
      },
      {
        type: 'LIST', relX: 0, relY: 5, w: 12, h: 5,
        props: {
          label: 'Busiest', bindPath: 'containers', itemLabelPath: 'name', itemValuePath: 'cpu', itemStatusPath: 'state',
          itemFormat: {format: 'percent', decimals: 1}, query: {sortBy: 'cpu', sortDir: 'desc', limit: 4}
        },
        style: {backgroundColor: '#f8fafc', textColor: '#1e293b', accentColor: '#6366f1', borderColor: '#e2e8f0', borderWidth: '1px', borderStyle: 'solid', fontSize: '12px', borderRadius: '10px'}
      }
    ]
  },
  {
    id: 'bundle_server_health',
    name: 'Server health with states',
    description: 'Gauges, a CPU history and uptime; the whole widget turns red when the server is down.',
    badge: '12x12',
    footprint: {w: 12, h: 12},
    widgetStates: [
      {id: 's_down', name: 'Down', tone: 'bad', when: {path: 'status', op: 'neq', value: 'running'}, banner: 'Server {{hostname}} is {{status}}', borderColor: '#ef4444', pulse: true},
      {id: 's_hot', name: 'Under load', tone: 'warn', when: {path: 'cpu_usage', op: 'gt', value: '85'}, banner: 'CPU at {{cpu_usage|percent}}', borderColor: '#f59e0b'}
    ],
    items: [
      {
        type: 'TEXT', relX: 0, relY: 0, w: 8, h: 2,
        props: {text: '{{hostname}}', icon: 'pi pi-server'},
        style: {backgroundColor: 'transparent', textColor: '#0f172a', accentColor: '#2563eb', borderStyle: 'none', fontSize: '15px', fontWeight: '800', textAlign: 'left'}
      },
      {
        type: 'STATUS_DOT', relX: 8, relY: 0, w: 4, h: 2,
        props: {label: '{{status}}', bindPath: 'status'},
        style: {backgroundColor: 'transparent', textColor: '#334155', borderStyle: 'none', fontSize: '12px', fontWeight: '700', textAlign: 'right'}
      },
      {
        type: 'GAUGE', relX: 0, relY: 2, w: 4, h: 5,
        props: {label: 'CPU', bindPath: 'cpu_usage'},
        style: {backgroundColor: '#ffffff', textColor: '#1e293b', accentColor: '#3b82f6', borderColor: '#e2e8f0', borderWidth: '1px', borderStyle: 'solid', borderRadius: '12px'},
        rules: [{id: 'r_cpu_hot', name: 'Hot', when: {op: 'gt', value: '85'}, style: {accentColor: '#ef4444'}}]
      },
      {
        type: 'GAUGE', relX: 4, relY: 2, w: 4, h: 5,
        props: {label: 'Memory', bindPath: 'memory.used', maxPath: 'memory.total'},
        style: {backgroundColor: '#ffffff', textColor: '#1e293b', accentColor: '#8b5cf6', borderColor: '#e2e8f0', borderWidth: '1px', borderStyle: 'solid', borderRadius: '12px'}
      },
      {
        type: 'METRIC', relX: 8, relY: 2, w: 4, h: 5,
        props: {label: 'Uptime', bindPath: 'uptime', format: {format: 'duration'}, icon: 'pi pi-clock'},
        style: {backgroundColor: '#ffffff', textColor: '#1e293b', accentColor: '#0ea5e9', borderColor: '#e2e8f0', borderWidth: '1px', borderStyle: 'solid', fontSize: '16px', fontWeight: '700', borderRadius: '12px'}
      },
      {
        type: 'CHART', relX: 0, relY: 7, w: 12, h: 5,
        props: {label: 'CPU history', bindPath: 'cpu_usage', chartKind: 'area', historySize: 40, format: {format: 'percent'}},
        style: {backgroundColor: '#ffffff', textColor: '#1e293b', accentColor: '#3b82f6', borderColor: '#e2e8f0', borderWidth: '1px', borderStyle: 'solid', fontSize: '12px', borderRadius: '12px'}
      }
    ]
  },
  {
    id: 'bundle_storage',
    name: 'Storage overview',
    description: 'A donut of what takes the space and a disk table with health dots.',
    badge: '12x10',
    footprint: {w: 12, h: 10},
    items: [
      {
        type: 'DONUT', relX: 0, relY: 0, w: 12, h: 5,
        props: {label: 'Storage', bindPath: 'storage', itemLabelPath: 'name', itemValuePath: 'bytes', itemFormat: {format: 'bytes'}},
        style: {backgroundColor: '#ffffff', textColor: '#1e293b', accentColor: '#f59e0b', borderColor: '#e2e8f0', borderWidth: '1px', borderStyle: 'solid', fontSize: '11px', borderRadius: '12px'}
      },
      {
        type: 'TABLE', relX: 0, relY: 5, w: 12, h: 5,
        props: {
          bindPath: 'disks',
          columns: [
            {id: 'c1', header: 'Disk', path: 'name'},
            {id: 'c2', header: 'Used', path: 'used_percent', format: 'percent'},
            {id: 'c3', header: 'Health', path: 'health', status: true}
          ]
        },
        style: {backgroundColor: '#ffffff', textColor: '#1e293b', accentColor: '#0ea5e9', borderColor: '#e2e8f0', borderWidth: '1px', borderStyle: 'solid', fontSize: '12px', borderRadius: '12px'}
      }
    ]
  },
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
          backgroundColor: 'var(--p-primary-color)',
          accentColor: 'var(--p-primary-color)',
          textColor: 'var(--p-primary-contrast-color)',
          borderColor: 'transparent',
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
          backgroundColor: '#fff1f2',
          accentColor: '#e11d48',
          textColor: '#e11d48',
          borderColor: '#fecdd3',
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
          backgroundColor: 'var(--p-primary-color)',
          accentColor: 'var(--p-primary-color)',
          textColor: 'var(--p-primary-contrast-color)',
          borderColor: 'transparent',
          borderWidth: '1px',
          borderStyle: 'solid',
          fontSize: '12px',
          iconSize: '13px',
          fontWeight: '600',
          borderRadius: '10px'
        }
      }
    ]
  },
  {
    id: 'bundle_service_health',
    name: 'Service health',
    description: 'A tile for every service, how many need attention and the slowest ones.',
    badge: '12x10',
    footprint: {w: 12, h: 10},
    items: [
      {
        type: 'TEXT', relX: 0, relY: 0, w: 8, h: 2,
        props: {text: 'Services', icon: 'pi pi-sitemap'},
        style: {backgroundColor: 'transparent', textColor: '#0f172a', accentColor: '#2563eb', borderStyle: 'none', fontSize: '15px', fontWeight: '800', textAlign: 'left'}
      },
      {
        type: 'BADGE', relX: 8, relY: 0, w: 4, h: 2,
        props: {text: '{{services.length}} total', bindPath: 'services'},
        style: {backgroundColor: '#f1f5f9', textColor: '#334155', accentColor: '#64748b', borderColor: '#e2e8f0', borderWidth: '1px', borderStyle: 'solid', fontSize: '10px', fontWeight: '800', borderRadius: '999px'}
      },
      {
        type: 'STATUS_GRID', relX: 0, relY: 2, w: 8, h: 3,
        props: {bindPath: 'services', itemLabelPath: 'name', itemStatusPath: 'status'},
        style: {backgroundColor: 'transparent', textColor: '#334155', borderStyle: 'none', fontSize: '11px'}
      },
      {
        type: 'METRIC', relX: 8, relY: 2, w: 4, h: 3,
        props: {label: 'Attention', bindPath: 'services', icon: 'pi pi-exclamation-circle', query: {filter: {path: 'status', op: 'neq', value: 'online'}, aggregate: 'count'}},
        style: {backgroundColor: '#fff1f2', textColor: '#9f1239', accentColor: '#e11d48', borderColor: '#fecdd3', borderWidth: '1px', borderStyle: 'solid', fontSize: '20px', fontWeight: '800', borderRadius: '10px', textAlign: 'left'}
      },
      {
        type: 'LIST', relX: 0, relY: 5, w: 12, h: 5,
        props: {
          label: 'Slowest', bindPath: 'services', itemLabelPath: 'name', itemValuePath: 'latency', itemStatusPath: 'status', unit: 'ms',
          itemFormat: {format: 'number', decimals: 0}, query: {sortBy: 'latency', sortDir: 'desc', limit: 4}
        },
        style: {backgroundColor: '#ffffff', textColor: '#1e293b', accentColor: '#2563eb', borderColor: '#e2e8f0', borderWidth: '1px', borderStyle: 'solid', fontSize: '12px', borderRadius: '10px'}
      }
    ]
  },
  {
    id: 'bundle_controls',
    name: 'Device controls',
    description: 'A slider, a choice and a text field that send what you pick to the device.',
    badge: '12x10',
    footprint: {w: 12, h: 10},
    items: [
      {
        type: 'TEXT', relX: 0, relY: 0, w: 12, h: 2,
        props: {text: '{{hostname}} controls', icon: 'pi pi-sliders-h'},
        style: {backgroundColor: 'transparent', textColor: '#0f172a', accentColor: '#2563eb', borderStyle: 'none', fontSize: '15px', fontWeight: '800', textAlign: 'left'}
      },
      {
        type: 'SLIDER', relX: 0, relY: 2, w: 12, h: 3,
        props: {label: 'Fan speed', bindPath: 'fan_speed', min: 0, max: 100, step: 5, unit: '%', actionEndpoint: '/fan', actionMethod: 'PUT', payload: {speed: '{{value}}'}},
        style: {backgroundColor: '#ffffff', textColor: '#1e293b', accentColor: '#2563eb', borderColor: '#e2e8f0', borderWidth: '1px', borderStyle: 'solid', fontSize: '12px', borderRadius: '10px', textAlign: 'left'}
      },
      {
        type: 'SELECT', relX: 0, relY: 5, w: 12, h: 3,
        props: {label: 'Power profile', bindPath: 'profile', options: 'Quiet=quiet, Balanced=balanced, Performance=performance', actionEndpoint: '/profile', actionMethod: 'POST', payload: {profile: '{{value}}'}},
        style: {backgroundColor: '#ffffff', textColor: '#1e293b', accentColor: '#2563eb', borderColor: '#e2e8f0', borderWidth: '1px', borderStyle: 'solid', fontSize: '12px', borderRadius: '10px', textAlign: 'left'}
      },
      {
        type: 'INPUT', relX: 0, relY: 8, w: 12, h: 2,
        props: {placeholder: 'Message to the screen', icon: 'pi pi-send', actionEndpoint: '/notify', actionMethod: 'POST', payload: {message: '{{value}}'}},
        style: {backgroundColor: '#ffffff', textColor: '#1e293b', accentColor: '#2563eb', borderColor: '#e2e8f0', borderWidth: '1px', borderStyle: 'solid', fontSize: '12px', borderRadius: '10px', textAlign: 'left'}
      }
    ]
  },
  {
    id: 'bundle_container_manager',
    name: 'Container manager',
    description: 'Every container with start, restart and stop buttons that fit its state.',
    badge: '12x9',
    footprint: {w: 12, h: 9},
    items: [
      {
        type: 'TEXT', relX: 0, relY: 0, w: 8, h: 2,
        props: {text: 'Containers', icon: 'pi pi-box'},
        style: {backgroundColor: 'transparent', textColor: '#0f172a', accentColor: '#6366f1', borderStyle: 'none', fontSize: '15px', fontWeight: '800', textAlign: 'left'}
      },
      {
        type: 'BADGE', relX: 8, relY: 0, w: 4, h: 2,
        props: {text: '{{containers.length}}', bindPath: 'containers', icon: 'pi pi-box'},
        style: {backgroundColor: '#eef2ff', textColor: '#3730a3', accentColor: '#6366f1', borderColor: '#c7d2fe', borderWidth: '1px', borderStyle: 'solid', fontSize: '10px', fontWeight: '800', borderRadius: '999px'}
      },
      {
        type: 'LIST', relX: 0, relY: 2, w: 12, h: 7,
        props: {
          bindPath: 'containers', itemLabelPath: 'name', itemValuePath: 'cpu', itemStatusPath: 'state', itemFormat: {format: 'percent', decimals: 1},
          query: {sortBy: 'cpu', sortDir: 'desc', limit: 6},
          itemActions: [
            {id: 'a_start', label: 'Start {{name}}', icon: 'pi pi-play', endpoint: '/containers/{{name}}/start', method: 'POST', tone: 'ok', when: {path: 'state', op: 'neq', value: 'running'}},
            {id: 'a_restart', label: 'Restart {{name}}', icon: 'pi pi-refresh', endpoint: '/containers/{{name}}/restart', method: 'POST', tone: 'warn', confirm: true, when: {path: 'state', op: 'eq', value: 'running'}},
            {id: 'a_stop', label: 'Stop {{name}}', icon: 'pi pi-stop', endpoint: '/containers/{{name}}/stop', method: 'POST', tone: 'bad', confirm: true, when: {path: 'state', op: 'eq', value: 'running'}}
          ]
        },
        style: {backgroundColor: '#f8fafc', textColor: '#1e293b', accentColor: '#6366f1', borderColor: '#e2e8f0', borderWidth: '1px', borderStyle: 'solid', fontSize: '12px', borderRadius: '10px'}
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
    style: structuredClone(preset.defaultStyle),
    ...(preset.defaultRules ? {rules: structuredClone(preset.defaultRules)} : {})
  };
}
