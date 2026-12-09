import {afterNextRender, Component, computed, DestroyRef, effect, ElementRef, HostListener, inject, OnInit, signal, untracked, viewChild} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {ActivatedRoute, Router} from '@angular/router';
import {ButtonModule} from 'primeng/button';
import {InputTextModule} from 'primeng/inputtext';
import {InputNumberModule} from 'primeng/inputnumber';
import {SelectModule} from 'primeng/select';
import {ColorPickerModule} from 'primeng/colorpicker';
import {PopoverModule} from 'primeng/popover';
import {TooltipModule} from 'primeng/tooltip';
import {CheckboxModule} from 'primeng/checkbox';
import {TextareaModule} from 'primeng/textarea';
import {TranslatePipe, TranslateService} from '@ngx-translate/core';
import {switchMap} from 'rxjs';

import {IntegrationService} from '../../../../core/services/integrations/integration.service';
import {DashboardService} from '../../../../core/services/integrations/dashboard.service';
import {WidgetDataService} from '../../../../core/services/integrations/widget-data.service';
import {IntegrationResponse} from '../../../../core/models/integrations/integration.model';
import {WidgetType} from '../../../../core/models/integrations/widget.model';
import {
  Aggregate,
  ANIMATION_OPTIONS,
  ConditionOperator,
  CONTAINER_THEMES,
  CustomElementConfig,
  CustomWidgetSettings,
  DataCondition,
  DEFAULT_CONTAINER_STYLE,
  ELEMENT_THEME_SWATCHES,
  ElementStateRule,
  PresetCategory,
  presetToPreviewElement,
  StatusTone,
  TableColumn,
  ValueFormat,
  WIDGET_BUNDLES,
  WIDGET_PRESETS,
  WidgetBundlePreset,
  WidgetContainerStyle,
  WidgetMessages,
  WidgetPreset,
  WidgetStateRule
} from '../../../../core/models/integrations/custom-widget.model';
import {themedContainer, themedElementStyle} from '../../../../core/models/integrations/custom-widget-theme';
import {
  activeWidgetState,
  applyElementRules,
  arrayFields,
  DataField,
  evaluateCondition,
  formatValue,
  interpolate,
  listFields,
  listItemFields,
  resolveValue
} from '../../../../core/models/integrations/custom-widget-data';
import {widgetLocale} from '../../../../core/i18n/widget-text';
import {CustomElementComponent} from '../custom-element/custom-element.component';
import {CustomWidgetHistory, widgetFrameStyle} from '../custom-widget/custom-widget-view';
import {PathPickerComponent} from './path-picker.component';
import {IconPickerComponent} from '../../../../shared/components/icon-picker/icon-picker.component';
import {studioDemoData} from './studio-demo-data';
import {
  CATEGORY_KEYS,
  DesignHistory,
  elementForField,
  LIST_TYPES,
  newId,
  SINGLE_VALUE_TYPES,
  TEXT_TYPES
} from './studio-helpers';
import {TourService} from '../../../../core/services/tour.service';

type ResizeDirection = 'e' | 's' | 'se' | 'w' | 'n';
type LeftTab = 'presets' | 'bundles' | 'data' | 'layers';
type RightTab = 'content' | 'data' | 'style' | 'states';
type PreviewMode = 'data' | 'loading' | 'error' | 'empty';

export interface PresetViewItem {
  preset: WidgetPreset;
  previewElem: CustomElementConfig;
}

/** Pixels of one dashboard tile on the studio's canvas. */
const TILE_W = 135;
const TILE_H = 115;

/**
 * Widget Studio: builds a dashboard widget out of elements on a fine grid, each showing a value from the integration's
 * GET answer. Fields are picked from a real sample of that answer (or the example data), values are formatted, lists
 * are filtered and counted, and states change an element or the whole widget depending on the data.
 */
@Component({
  selector: 'app-widget-builder',
  standalone: true,
  imports: [
    TranslatePipe, CommonModule, FormsModule, ButtonModule, InputTextModule, InputNumberModule, SelectModule,
    ColorPickerModule, PopoverModule, TooltipModule, CheckboxModule, TextareaModule, CustomElementComponent,
    PathPickerComponent, IconPickerComponent
  ],
  templateUrl: './widget-builder.component.html',
  styleUrls: ['./widget-builder.component.scss', './studio-canvas.scss', './studio-inspector.scss']
})
export class WidgetBuilderComponent implements OnInit {
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private integrationService = inject(IntegrationService);
  private dashboardService = inject(DashboardService);
  private dataService = inject(WidgetDataService);
  private i18n = inject(TranslateService);
  private tour = inject(TourService);

  canvasRef = viewChild<ElementRef<HTMLDivElement>>('canvasGrid');
  canvasAreaRef = viewChild<ElementRef<HTMLElement>>('canvasArea');
  /** The width of the canvas area, to shrink a tile that would not fit (both panels open on a laptop). */
  private readonly canvasAreaWidth = signal(0);
  /** How much the tile is shrunk to fit: 1 is the dashboard's real size. Pointer maths reads the real rectangle. */
  readonly canvasScale = computed(() => {
    const area = this.canvasAreaWidth();
    if (!area) return 1;
    const scale = (area - 72) / (this.macroWidth() * TILE_W);
    return Math.max(0.35, Math.min(1, Math.floor(scale * 100) / 100));
  });
  readonly tileWidth = computed(() => this.macroWidth() * TILE_W);
  readonly tileHeight = computed(() => this.macroHeight() * TILE_H);

  // --- Catalogues -------------------------------------------------------------------------------------------------
  presetViewItems: PresetViewItem[] = WIDGET_PRESETS.map(p => ({preset: p, previewElem: presetToPreviewElement(p)}));
  bundles = WIDGET_BUNDLES;
  animationOptions = ANIMATION_OPTIONS;
  colorSwatches = ELEMENT_THEME_SWATCHES;
  containerThemes = CONTAINER_THEMES;
  categoryKeys = CATEGORY_KEYS;
  presetCategories: PresetCategory[] = ['Metrics', 'Lists & Tables', 'Charts', 'Status & Badges', 'Buttons', 'Decor & Text'];
  formats: ValueFormat[] = ['auto', 'number', 'percent', 'bytes', 'bitrate', 'duration', 'relative', 'datetime', 'date', 'time', 'boolean', 'text', 'uppercase', 'lowercase'];
  operators: ConditionOperator[] = ['eq', 'neq', 'in', 'gt', 'gte', 'lt', 'lte', 'between', 'contains', 'not_contains', 'starts_with', 'matches', 'empty', 'not_empty', 'truthy', 'falsy'];
  aggregates: Aggregate[] = ['none', 'count', 'sum', 'avg', 'min', 'max', 'first', 'last', 'join'];
  tones: StatusTone[] = ['ok', 'warn', 'bad', 'info'];
  httpMethods = ['POST', 'PUT', 'PATCH', 'DELETE'];
  borderStyles = ['solid', 'dashed', 'none'];
  textAligns = ['left', 'center', 'right'];
  fontWeights = ['400', '500', '600', '700', '800'];
  chartKinds = ['line', 'area', 'bar'];
  previewModes: PreviewMode[] = ['data', 'loading', 'error', 'empty'];
  readonly singleValueTypes = SINGLE_VALUE_TYPES;
  readonly listTypes = LIST_TYPES;
  readonly textTypes = TEXT_TYPES;
  /** Shown literally next to the hints; translations cannot hold double braces. */
  readonly placeholderExample = '{{cpu_usage|percent:1}}';
  readonly urlExample = 'https://{{hostname}}:8080';

  // --- Panels -----------------------------------------------------------------------------------------------------
  activePresetCategory = signal<PresetCategory | 'ALL'>('ALL');
  paletteQuery = signal('');
  leftTab = signal<LeftTab>('presets');
  rightTab = signal<RightTab>('content');
  /** Below this width the panels float over the canvas, start closed and only one is open at a time. */
  private readonly narrow = () => typeof window !== 'undefined' && window.innerWidth < 1100;
  leftOpen = signal(!this.narrow());
  rightOpen = signal(!this.narrow());
  showGrid = signal(true);
  previewMode = signal<PreviewMode>('data');
  iconPickerOpen = signal(false);

  filteredPresetItems = computed(() => {
    const cat = this.activePresetCategory();
    const words = this.paletteQuery().toLowerCase().split(/\s+/).filter(Boolean);
    this.i18n.currentLang;
    return this.presetViewItems.filter(item => {
      if (cat !== 'ALL' && item.preset.category !== cat) return false;
      if (!words.length) return true;
      const text = `${this.presetName(item.preset)} ${item.preset.name} ${item.preset.type} ${this.typeName(item.preset.type)}`.toLowerCase();
      return words.every(w => text.includes(w));
    });
  });

  // --- Integration and data ---------------------------------------------------------------------------------------
  integrations = signal<IntegrationResponse[]>([]);
  selectedIntegrationId = signal<string>('');
  dataSourceEndpoint = signal<string>('/');
  refreshIntervalSec = signal<number>(15);
  /** The answer the canvas shows: the example data, a fetched sample or one the user pasted. */
  sampleData = signal<unknown>(studioDemoData());
  sampleSource = signal<'demo' | 'live' | 'manual'>('demo');
  sampleLoading = signal(false);
  sampleError = signal<string | null>(null);
  sampleJson = signal('');
  sampleJsonError = signal(false);
  fieldQuery = signal('');
  private readonly previewHistory = new CustomWidgetHistory();
  readonly historyVersion = signal(0);

  readonly fields = computed<DataField[]>(() => listFields(this.sampleData()));
  readonly arrays = computed<DataField[]>(() => arrayFields(this.sampleData()));
  readonly filteredFields = computed(() => {
    const words = this.fieldQuery().toLowerCase().split(/\s+/).filter(Boolean);
    return this.fields().filter(f => words.every(w => f.path.toLowerCase().includes(w) || f.preview.toLowerCase().includes(w)));
  });

  // --- The design -------------------------------------------------------------------------------------------------
  widgetName = signal<string>('');
  private readonly dashboardUnitsPerTile = 2;
  macroWidth = signal<number>(4);
  macroHeight = signal<number>(4);
  microColumns = signal<number>(12);
  microRows = signal<number>(12);
  containerStyle = signal<WidgetContainerStyle>(structuredClone(DEFAULT_CONTAINER_STYLE));
  followAppTheme = signal(true);
  widgetStates = signal<WidgetStateRule[]>([]);
  messages = signal<WidgetMessages>({keepLastOnError: true});
  editing = signal<{id: string; x: number; y: number} | null>(null);

  elements = signal<CustomElementConfig[]>([]);
  selectedElementId = signal<string | null>(null);
  justAddedId = signal<string | null>(null);

  selectedElement = computed<CustomElementConfig | null>(() => {
    const id = this.selectedElementId();
    return this.elements().find(e => e.id === id) || null;
  });

  readonly itemFields = computed<DataField[]>(() => {
    const el = this.selectedElement();
    return el ? listItemFields(this.sampleData(), el.props.bindPath) : [];
  });

  /** What the selected element shows now, formatted, for the inspector. */
  readonly selectedValue = computed(() => {
    const el = this.selectedElement();
    if (!el?.props.bindPath) return null;
    const value = resolveValue(this.sampleData(), el.props.bindPath, el.props.query);
    if (Array.isArray(value)) return `[${value.length}]`;
    return formatValue(value, {...el.props.format, unit: el.props.unit, locale: widgetLocale(), fallback: '∅'});
  });

  readonly activeState = computed(() => this.previewMode() === 'data' ? activeWidgetState(this.widgetStates(), this.sampleData()) : null);
  readonly stateBanner = computed(() => {
    const state = this.activeState();
    return state?.banner ? interpolate(state.banner, this.sampleData(), widgetLocale()) : '';
  });

  gridCells = computed(() => Array.from({length: this.microColumns() * this.microRows()}));

  // --- Drag and drop ----------------------------------------------------------------------------------------------
  draggingPresetElem = signal<CustomElementConfig | null>(null);
  draggingCanvasElement = signal<CustomElementConfig | null>(null);
  draggingBundle = signal<WidgetBundlePreset | null>(null);
  activeGhostElement = computed<CustomElementConfig | null>(() => this.draggingPresetElem() || this.draggingCanvasElement());
  resizingElementId = signal<string | null>(null);
  resizingMacroDir = signal<'e' | 's' | 'se' | null>(null);
  pointerPos = signal<{x: number; y: number}>({x: 0, y: 0});
  dragOffset = signal<{x: number; y: number}>({x: 80, y: 28});
  dragPixelSize = signal<{w: number; h: number}>({w: 170, h: 60});
  dropPreviewCells = signal<Array<{x: number; y: number; w: number; h: number; valid: boolean}>>([]);

  private activeSourcePreset: WidgetPreset | null = null;
  private pendingCanvasElement: CustomElementConfig | null = null;
  private dragStartPointer = {x: 0, y: 0};
  private dragStartRect = {x: 0, y: 0, w: 0, h: 0};
  private macroStartSize = {w: 4, h: 4};
  private activeResizeDir: ResizeDirection = 'se';
  private hasMovedDuringDrag = false;

  toastMessage = signal<string | null>(null);
  isSaving = signal<boolean>(false);
  rawPayloadJson = signal<string>('{\n  "enabled": true\n}');
  designJson = signal('');
  designJsonError = signal(false);

  // --- Undo / redo ------------------------------------------------------------------------------------------------
  private readonly history = new DesignHistory();
  private restoring = false;
  readonly canUndo = signal(false);
  readonly canRedo = signal(false);

  private readonly snapshot = computed(() => JSON.stringify({
    elements: this.elements(), containerStyle: this.containerStyle(), microColumns: this.microColumns(), microRows: this.microRows(),
    macroWidth: this.macroWidth(), macroHeight: this.macroHeight(), followAppTheme: this.followAppTheme(),
    widgetStates: this.widgetStates(), messages: this.messages()
  }));

  formattedSchemaJson = computed(() => JSON.stringify(this.buildSettings(), null, 2));

  constructor() {
    this.watchCanvasArea();
    this.widgetName.set(this.i18n.instant('APP.STUDIO.DEFAULT_NAME'));
    effect(() => {
      const snap = this.snapshot();
      if (this.restoring) return;
      untracked(() => {
        this.history.record(snap);
        this.canUndo.set(this.history.canUndo);
        this.canRedo.set(this.history.canRedo);
      });
    });
    // Charts of one value and trends get a made-up history in the studio, so they have a line to show.
    effect(() => {
      const elements = this.elements();
      const data = this.sampleData();
      untracked(() => {
        this.previewHistory.seed(elements, data);
        this.historyVersion.update(v => v + 1);
      });
    });
  }

  /** Follows the canvas area's width, so the tile shrinks to fit when the panels leave little room. */
  private watchCanvasArea() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const area = this.canvasAreaRef()?.nativeElement;
      if (!area || typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(entries => this.canvasAreaWidth.set(entries[0]?.contentRect.width ?? 0));
      observer.observe(area);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  ngOnInit() {
    const preselectedIntegrationId = this.route.snapshot.queryParamMap.get('integrationId');
    const widgetId = this.route.snapshot.queryParamMap.get('widgetId');
    if (widgetId) this.loadWidgetForEditing(widgetId);
    this.integrationService.getAllowedIntegrations().subscribe(list => {
      this.integrations.set(list);
      if (this.editing()) return;
      if (preselectedIntegrationId && list.some(i => i.id === preselectedIntegrationId)) {
        this.selectedIntegrationId.set(preselectedIntegrationId);
      } else if (list.length > 0) {
        this.selectedIntegrationId.set(list[0].id);
      }
    });
    this.sampleJson.set(JSON.stringify(this.sampleData(), null, 2));
    // The studio's own tutorial opens on the first visit.
    setTimeout(() => this.tour.startStudioIfNew(), 900);
  }

  toggleLeft() {
    this.leftOpen.update(open => !open);
    if (this.leftOpen() && this.narrow()) this.rightOpen.set(false);
  }

  toggleRight() {
    this.rightOpen.update(open => !open);
    if (this.rightOpen() && this.narrow()) this.leftOpen.set(false);
  }

  // --- Names ------------------------------------------------------------------------------------------------------

  presetName(preset: WidgetPreset): string {
    const key = `APP.STUDIO.PRESET.${preset.id}`;
    const text = this.i18n.instant(key);
    return text === key ? preset.name : text;
  }

  bundleText(bundle: WidgetBundlePreset, part: 'NAME' | 'DESC'): string {
    const key = `APP.STUDIO.PACK.${bundle.id}.${part}`;
    const text = this.i18n.instant(key);
    return text === key ? (part === 'NAME' ? bundle.name : bundle.description) : text;
  }

  typeName(type: string): string {
    return this.i18n.instant(`APP.STUDIO.TYPE.${type}`);
  }

  elementTitle(el: CustomElementConfig): string {
    return el.name || el.props.label || el.props.text || this.typeName(el.type);
  }

  /** A text with its placeholders filled from the sample data, for the pack previews. */
  sampleText(text: string | undefined): string {
    return interpolate(text, this.sampleData(), widgetLocale());
  }

  /** A colour theme's name: `APP.STUDIO.THEME_NAME.CLEAN_WHITE` for "Clean White". */
  themeName(name: string): string {
    const key = `APP.STUDIO.THEME_NAME.${name.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}`;
    const text = this.i18n.instant(key);
    return text === key ? name : text;
  }

  /** The options of a select, translated: `prefix.value`. */
  options(values: readonly string[], prefix: string) {
    return values.map(value => ({value, label: this.i18n.instant(`${prefix}.${value}`)}));
  }

  // --- Keyboard ---------------------------------------------------------------------------------------------------
  @HostListener('window:keydown', ['$event'])
  handleKeyDown(event: KeyboardEvent) {
    const target = event.target as HTMLElement;
    const tag = target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return;
    if (this.tour.active()) return;
    const mod = event.ctrlKey || event.metaKey;
    if (mod && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      if (event.shiftKey) this.redo(); else this.undo();
      return;
    }
    if (mod && event.key.toLowerCase() === 'y') {
      event.preventDefault();
      this.redo();
      return;
    }
    const selected = this.selectedElement();
    if (!selected) return;
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      this.removeSelectedElement();
      return;
    }
    if (event.key === 'Escape') {
      this.selectedElementId.set(null);
      return;
    }
    if (mod && event.key.toLowerCase() === 'd') {
      event.preventDefault();
      this.duplicateSelectedElement();
      return;
    }
    const arrows: Record<string, [number, number]> = {ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1]};
    const step = arrows[event.key];
    if (!step) return;
    event.preventDefault();
    if (event.shiftKey) this.stepResize(step[0], step[1]);
    else this.nudgeSelected(step[0], step[1]);
  }

  // --- Drag from the palette, of packs, and on the canvas ------------------------------------------------------------
  startPresetDrag(event: PointerEvent, item: PresetViewItem, previewBoxEl: HTMLElement) {
    if (event.button !== 0) return;
    event.preventDefault();
    const rect = previewBoxEl.getBoundingClientRect();
    this.activeSourcePreset = item.preset;
    this.draggingPresetElem.set(structuredClone(item.previewElem));
    this.pointerPos.set({x: event.clientX, y: event.clientY});
    this.dragOffset.set({x: event.clientX - rect.left, y: event.clientY - rect.top});
    this.dragPixelSize.set({w: rect.width, h: rect.height});
    this.dragStartPointer = {x: event.clientX, y: event.clientY};
    this.hasMovedDuringDrag = false;
  }

  startBundleDrag(event: PointerEvent, bundle: WidgetBundlePreset, previewBoxEl: HTMLElement) {
    if (event.button !== 0) return;
    event.preventDefault();
    const rect = previewBoxEl.getBoundingClientRect();
    this.draggingBundle.set(bundle);
    this.pointerPos.set({x: event.clientX, y: event.clientY});
    this.dragOffset.set({x: event.clientX - rect.left, y: event.clientY - rect.top});
    this.dragPixelSize.set({w: rect.width, h: rect.height});
    this.dragStartPointer = {x: event.clientX, y: event.clientY};
    this.hasMovedDuringDrag = false;
  }

  startCanvasElementDrag(event: PointerEvent, elem: CustomElementConfig) {
    if (event.button !== 0) return;
    event.stopPropagation();
    this.selectElement(elem.id);
    if (elem.locked) return;
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    this.pendingCanvasElement = elem;
    this.pointerPos.set({x: event.clientX, y: event.clientY});
    this.dragOffset.set({x: event.clientX - rect.left, y: event.clientY - rect.top});
    this.dragPixelSize.set({w: rect.width, h: rect.height});
    this.dragStartPointer = {x: event.clientX, y: event.clientY};
    this.dragStartRect = {...elem.position};
    this.hasMovedDuringDrag = false;
  }

  startResizeElement(event: PointerEvent, elem: CustomElementConfig, dir: ResizeDirection) {
    if (event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();
    this.selectElement(elem.id);
    this.resizingElementId.set(elem.id);
    this.activeResizeDir = dir;
    this.dragStartPointer = {x: event.clientX, y: event.clientY};
    this.dragStartRect = {...elem.position};
  }

  startMacroResize(event: PointerEvent, dir: 'e' | 's' | 'se') {
    if (event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();
    this.resizingMacroDir.set(dir);
    this.dragStartPointer = {x: event.clientX, y: event.clientY};
    this.macroStartSize = {w: this.macroWidth(), h: this.macroHeight()};
  }

  @HostListener('window:pointermove', ['$event'])
  onGlobalPointerMove(event: PointerEvent) {
    const macroDir = this.resizingMacroDir();
    if (macroDir) {
      const scale = this.canvasScale();
      const dCols = Math.round((event.clientX - this.dragStartPointer.x) / (TILE_W * scale));
      const dRows = Math.round((event.clientY - this.dragStartPointer.y) / (TILE_H * scale));
      if (macroDir === 'e' || macroDir === 'se') this.macroWidth.set(Math.max(1, Math.min(12, this.macroStartSize.w + dCols)));
      if (macroDir === 's' || macroDir === 'se') this.macroHeight.set(Math.max(1, Math.min(12, this.macroStartSize.h + dRows)));
      return;
    }

    const dist = Math.hypot(event.clientX - this.dragStartPointer.x, event.clientY - this.dragStartPointer.y);
    if (this.pendingCanvasElement && !this.draggingCanvasElement() && dist > 4) {
      this.draggingCanvasElement.set(this.pendingCanvasElement);
      this.hasMovedDuringDrag = true;
    }

    const singleGhost = this.activeGhostElement();
    const bundleGhost = this.draggingBundle();
    const resizingId = this.resizingElementId();
    if (!singleGhost && !bundleGhost && !resizingId) return;

    this.pointerPos.set({x: event.clientX, y: event.clientY});
    if (dist > 4) this.hasMovedDuringDrag = true;

    const canvasEl = this.canvasRef()?.nativeElement;
    if (!canvasEl) return;
    const rect = canvasEl.getBoundingClientRect();
    const cellW = rect.width / this.microColumns();
    const cellH = rect.height / this.microRows();
    const isInside = event.clientX >= rect.left - 25 && event.clientX <= rect.right + 25 &&
      event.clientY >= rect.top - 25 && event.clientY <= rect.bottom + 25;

    if (singleGhost) {
      if (!isInside) {
        this.dropPreviewCells.set([]);
        return;
      }
      const w = Math.min(singleGhost.position.w, this.microColumns());
      const h = Math.min(singleGhost.position.h, this.microRows());
      this.dragPixelSize.set({w: w * cellW - 6, h: h * cellH - 6});
      const rawCol = Math.round((event.clientX - this.dragOffset().x - rect.left) / cellW);
      const rawRow = Math.round((event.clientY - this.dragOffset().y - rect.top) / cellH);
      const x = Math.max(0, Math.min(this.microColumns() - w, rawCol));
      const y = Math.max(0, Math.min(this.microRows() - h, rawRow));
      const valid = this.canPlace(x, y, w, h, this.draggingCanvasElement()?.id);
      this.dropPreviewCells.set([{x, y, w, h, valid}]);
      return;
    }

    if (bundleGhost) {
      if (!isInside) {
        this.dropPreviewCells.set([]);
        return;
      }
      const bw = Math.min(bundleGhost.footprint.w, this.microColumns());
      const bh = Math.min(bundleGhost.footprint.h, this.microRows());
      const rawCol = Math.round((event.clientX - this.dragOffset().x - rect.left) / cellW);
      const rawRow = Math.round((event.clientY - this.dragOffset().y - rect.top) / cellH);
      const baseX = Math.max(0, Math.min(this.microColumns() - bw, rawCol));
      const baseY = Math.max(0, Math.min(this.microRows() - bh, rawRow));
      const isFullKit = bw >= this.microColumns() && bh >= this.microRows();
      this.dropPreviewCells.set(bundleGhost.items.map(item => {
        const x = baseX + item.relX;
        const y = baseY + item.relY;
        return {x, y, w: item.w, h: item.h, valid: isFullKit || this.canPlace(x, y, item.w, item.h)};
      }));
      return;
    }

    if (resizingId) {
      const deltaCols = Math.round((event.clientX - this.dragStartPointer.x) / cellW);
      const deltaRows = Math.round((event.clientY - this.dragStartPointer.y) / cellH);
      let {x, y, w, h} = this.dragStartRect;
      if (this.activeResizeDir === 'e' || this.activeResizeDir === 'se') w = Math.max(1, Math.min(this.microColumns() - x, this.dragStartRect.w + deltaCols));
      if (this.activeResizeDir === 's' || this.activeResizeDir === 'se') h = Math.max(1, Math.min(this.microRows() - y, this.dragStartRect.h + deltaRows));
      if (this.activeResizeDir === 'w') {
        const clamped = Math.max(-this.dragStartRect.x, Math.min(this.dragStartRect.w - 1, deltaCols));
        x = this.dragStartRect.x + clamped;
        w = this.dragStartRect.w - clamped;
      }
      if (this.activeResizeDir === 'n') {
        const clamped = Math.max(-this.dragStartRect.y, Math.min(this.dragStartRect.h - 1, deltaRows));
        y = this.dragStartRect.y + clamped;
        h = this.dragStartRect.h - clamped;
      }
      if (this.canPlace(x, y, w, h, resizingId)) {
        this.elements.update(list => list.map(el => (el.id === resizingId ? {...el, position: {x, y, w, h}} : el)));
      }
    }
  }

  @HostListener('window:pointerup')
  onGlobalPointerUp() {
    const preset = this.activeSourcePreset;
    const floatingElem = this.draggingCanvasElement();
    const bundle = this.draggingBundle();
    const previews = this.dropPreviewCells();

    if (preset) {
      const first = previews[0];
      if (first && first.valid) this.createElementFromPreset(preset, first.x, first.y);
      else if (!this.hasMovedDuringDrag) this.createElementFromPreset(preset);
      else if (first && !first.valid) this.showToast(this.i18n.instant('APP.STUDIO.OCCUPIED'));
    }

    if (floatingElem) {
      const first = previews[0];
      if (first && first.valid) {
        this.elements.update(list => list.map(el => el.id === floatingElem.id ? {...el, position: {...el.position, x: first.x, y: first.y}} : el));
        this.flash(floatingElem.id);
      } else if (first && !first.valid) {
        this.showToast(this.i18n.instant('APP.STUDIO.CANNOT_DROP'));
      }
    }

    if (bundle) {
      const allValid = previews.length > 0 && previews.every(c => c.valid);
      if (allValid) this.placeBundleAt(bundle, previews[0].x - bundle.items[0].relX, previews[0].y - bundle.items[0].relY);
      else if (!this.hasMovedDuringDrag) this.autoPlaceBundle(bundle);
      else if (previews.length > 0) this.showToast(this.i18n.instant('APP.STUDIO.NO_SPACE_PACK_HERE'));
    }

    this.activeSourcePreset = null;
    this.pendingCanvasElement = null;
    this.draggingPresetElem.set(null);
    this.draggingCanvasElement.set(null);
    this.draggingBundle.set(null);
    this.resizingElementId.set(null);
    this.resizingMacroDir.set(null);
    this.dropPreviewCells.set([]);
  }

  private placeBundleAt(bundle: WidgetBundlePreset, baseX: number, baseY: number) {
    const isFullKit = bundle.footprint.w >= this.microColumns() && bundle.footprint.h >= this.microRows();
    const created: CustomElementConfig[] = bundle.items.map(item => ({
      id: newId(),
      type: item.type,
      position: {x: baseX + item.relX, y: baseY + item.relY, w: item.w, h: item.h},
      props: structuredClone(item.props),
      style: structuredClone(item.style),
      ...(item.rules ? {rules: structuredClone(item.rules)} : {})
    }));
    if (bundle.recommendedContainerStyle) this.applyContainerTheme(bundle.recommendedContainerStyle);
    if (bundle.widgetStates) {
      this.widgetStates.update(states => [...states, ...structuredClone(bundle.widgetStates!).map(s => ({...s, id: newId('ws')}))]);
    }
    if (isFullKit) this.elements.set(created);
    else this.elements.update(els => [...els, ...created]);
    if (created.length > 0) this.selectElement(created[0].id);
    this.showToast(this.i18n.instant('APP.STUDIO.PACK_APPLIED', {name: this.bundleText(bundle, 'NAME'), count: created.length}));
  }

  private autoPlaceBundle(bundle: WidgetBundlePreset) {
    const bw = bundle.footprint.w;
    const bh = bundle.footprint.h;
    if (bw >= this.microColumns() && bh >= this.microRows()) {
      this.placeBundleAt(bundle, 0, 0);
      return;
    }
    for (let y = 0; y <= this.microRows() - bh; y++) {
      for (let x = 0; x <= this.microColumns() - bw; x++) {
        if (bundle.items.every(it => this.canPlace(x + it.relX, y + it.relY, it.w, it.h))) {
          this.placeBundleAt(bundle, x, y);
          return;
        }
      }
    }
    this.showToast(this.i18n.instant('APP.STUDIO.NO_SPACE_PACK'));
  }

  canPlace(x: number, y: number, w: number, h: number, ignoreId?: string): boolean {
    if (x < 0 || y < 0 || x + w > this.microColumns() || y + h > this.microRows()) return false;
    return !this.elements().some(el => {
      if (el.id === ignoreId) return false;
      const p = el.position;
      return x < p.x + p.w && x + w > p.x && y < p.y + p.h && y + h > p.y;
    });
  }

  private findFirstFreeSlot(w: number, h: number): {x: number; y: number} | null {
    for (let y = 0; y <= this.microRows() - h; y++) {
      for (let x = 0; x <= this.microColumns() - w; x++) {
        if (this.canPlace(x, y, w, h)) return {x, y};
      }
    }
    return null;
  }

  /** Puts a new element in the first free place (or the given one), and selects it. */
  private addElement(element: Omit<CustomElementConfig, 'id' | 'position'>, w: number, h: number, targetX?: number, targetY?: number): boolean {
    w = Math.min(w, this.microColumns());
    h = Math.min(h, this.microRows());
    const pos = targetX !== undefined && targetY !== undefined && this.canPlace(targetX, targetY, w, h)
      ? {x: targetX, y: targetY}
      : this.findFirstFreeSlot(w, h) ?? this.findFirstFreeSlot(Math.min(w, 4), Math.min(h, 2));
    if (!pos) {
      this.showToast(this.i18n.instant('APP.STUDIO.GRID_FULL'));
      return false;
    }
    const fits = this.canPlace(pos.x, pos.y, w, h);
    const created: CustomElementConfig = {
      ...structuredClone(element),
      id: newId(),
      position: {x: pos.x, y: pos.y, w: fits ? w : Math.min(w, 4), h: fits ? h : Math.min(h, 2)}
    };
    this.elements.update(els => [...els, created]);
    this.selectElement(created.id);
    this.flash(created.id);
    return true;
  }

  createElementFromPreset(preset: WidgetPreset, targetX?: number, targetY?: number) {
    this.addElement({
      type: preset.type,
      props: preset.defaultProps,
      style: preset.defaultStyle,
      ...(preset.defaultRules ? {rules: preset.defaultRules} : {})
    }, preset.defaultW, preset.defaultH, targetX, targetY);
  }

  /** Adds an element that suits the field picked in the field explorer. */
  addFromField(field: DataField) {
    const {w, h, ...element} = elementForField(field, this.sampleData());
    if (this.addElement(element, w, h)) this.rightTab.set('data');
  }

  /** Points the selected element at a field of the answer. */
  bindSelected(field: DataField) {
    const el = this.selectedElement();
    if (!el) return;
    el.props.bindPath = field.path;
    this.refreshElements();
    this.showToast(this.i18n.instant('APP.STUDIO.BOUND', {path: field.path}));
  }

  private flash(id: string) {
    this.justAddedId.set(id);
    setTimeout(() => this.justAddedId.set(null), 350);
  }

  nudgeSelected(dx: number, dy: number) {
    const el = this.selectedElement();
    if (!el || el.locked) return;
    const nx = el.position.x + dx;
    const ny = el.position.y + dy;
    if (this.canPlace(nx, ny, el.position.w, el.position.h, el.id)) {
      this.updateSelected(e => ({...e, position: {...e.position, x: nx, y: ny}}));
    } else {
      this.showToast(this.i18n.instant('APP.STUDIO.BLOCKED'));
    }
  }

  stepResize(dw: number, dh: number) {
    const el = this.selectedElement();
    if (!el || el.locked) return;
    const nw = Math.max(1, el.position.w + dw);
    const nh = Math.max(1, el.position.h + dh);
    if (this.canPlace(el.position.x, el.position.y, nw, nh, el.id)) {
      this.updateSelected(e => ({...e, position: {...e.position, w: nw, h: nh}}));
    } else {
      this.showToast(this.i18n.instant('APP.STUDIO.CANNOT_EXPAND'));
    }
  }

  private updateSelected(change: (el: CustomElementConfig) => CustomElementConfig) {
    const id = this.selectedElementId();
    this.elements.update(list => list.map(e => e.id === id ? change(e) : e));
  }

  duplicateSelectedElement() {
    const el = this.selectedElement();
    if (!el) return;
    const slot = this.findFirstFreeSlot(el.position.w, el.position.h);
    if (!slot) {
      this.showToast(this.i18n.instant('APP.STUDIO.NO_SPACE_DUPLICATE'));
      return;
    }
    const copy: CustomElementConfig = {...structuredClone(el), id: newId(), locked: false, position: {...el.position, x: slot.x, y: slot.y}};
    this.elements.update(els => [...els, copy]);
    this.selectElement(copy.id);
  }

  removeSelectedElement() {
    const id = this.selectedElementId();
    if (!id) return;
    this.elements.update(els => els.filter(e => e.id !== id));
    this.selectedElementId.set(null);
  }

  toggleLock(el: CustomElementConfig) {
    el.locked = !el.locked;
    this.refreshElements();
  }

  /** Moves an element up or down the layers list (later elements are drawn on top). */
  moveLayer(el: CustomElementConfig, step: number) {
    this.elements.update(list => {
      const index = list.indexOf(el);
      const target = index + step;
      if (index < 0 || target < 0 || target >= list.length) return list;
      const copy = list.slice();
      copy.splice(index, 1);
      copy.splice(target, 0, el);
      return copy;
    });
  }

  clearCanvas() {
    this.elements.set([]);
    this.widgetStates.set([]);
    this.selectedElementId.set(null);
  }

  selectElement(id: string) {
    this.selectedElementId.set(id);
    const el = this.elements().find(e => e.id === id);
    if (el && (el.type === 'BUTTON' || el.type === 'TOGGLE')) this.rawPayloadJson.set(JSON.stringify(el.props.payload || {}, null, 2));
  }

  deselect() {
    this.selectedElementId.set(null);
  }

  applyColorSwatch(swatch: {bg: string; text: string; accent: string; border: string}) {
    const el = this.selectedElement();
    if (!el) return;
    el.style = {...el.style, backgroundColor: swatch.bg, textColor: swatch.text, accentColor: swatch.accent, borderColor: swatch.border};
    this.refreshElements();
  }

  applyContainerTheme(theme: Partial<WidgetContainerStyle>) {
    this.containerStyle.update(cs => ({...cs, ...theme}));
  }

  updateContainerStyle() {
    this.containerStyle.update(cs => ({...cs}));
  }

  /** Inspector fields change the selected element in place; this makes the change visible. */
  refreshElements() {
    const id = this.selectedElementId();
    this.elements.update(els => els.map(e => e.id === id ? {...e, props: {...e.props}, style: {...e.style}} : e));
  }

  onPayloadJsonChange(val: string) {
    this.rawPayloadJson.set(val);
    const el = this.selectedElement();
    if (!el) return;
    try {
      el.props.payload = JSON.parse(val);
      this.refreshElements();
    } catch {
      // Waiting for the JSON to be complete.
    }
  }

  // --- Inspector helpers ------------------------------------------------------------------------------------------

  setIcon(name: string | null) {
    const el = this.selectedElement();
    if (!el) return;
    el.props.icon = name ? `pi pi-${name}` : '';
    this.refreshElements();
  }

  iconName(el: CustomElementConfig): string | null {
    return el.props.icon ? el.props.icon.replace(/^pi\s+pi-/, '') : null;
  }

  /** Makes sure an optional object of the selected element's props exists before its fields are edited. */
  ensure<K extends 'format' | 'query' | 'itemFormat'>(el: CustomElementConfig, key: K): NonNullable<CustomElementConfig['props'][K]> {
    if (!el.props[key]) (el.props as any)[key] = {};
    return el.props[key] as NonNullable<CustomElementConfig['props'][K]>;
  }

  ensureFilter(el: CustomElementConfig): DataCondition {
    const query = this.ensure(el, 'query');
    if (!query.filter) query.filter = {op: undefined as unknown as ConditionOperator, path: '', value: ''};
    return query.filter;
  }

  addColumn(el: CustomElementConfig) {
    const columns = el.props.columns ?? [];
    const used = new Set(columns.map(c => c.path));
    const next = this.itemFields().find(f => !f.path.includes('[') && !used.has(f.path) && f.kind !== 'object' && f.kind !== 'array');
    el.props.columns = [...columns, {id: newId('c'), header: next ? next.path : '', path: next?.path ?? ''}];
    this.refreshElements();
  }

  removeColumn(el: CustomElementConfig, column: TableColumn) {
    el.props.columns = (el.props.columns ?? []).filter(c => c !== column);
    this.refreshElements();
  }

  moveColumn(el: CustomElementConfig, column: TableColumn, step: number) {
    const columns = (el.props.columns ?? []).slice();
    const index = columns.indexOf(column);
    const target = index + step;
    if (target < 0 || target >= columns.length) return;
    columns.splice(index, 1);
    columns.splice(target, 0, column);
    el.props.columns = columns;
    this.refreshElements();
  }

  needsValue(op: ConditionOperator | undefined): boolean {
    return !!op && !['empty', 'not_empty', 'truthy', 'falsy'].includes(op);
  }

  // --- Element states ---------------------------------------------------------------------------------------------

  addRule(el: CustomElementConfig) {
    el.rules = [...(el.rules ?? []), {
      id: newId('r'),
      name: this.i18n.instant('APP.STUDIO.STATE_N', {n: (el.rules?.length ?? 0) + 1}),
      when: {op: 'eq', value: ''},
      style: {}
    }];
    this.elements.update(list => list.map(e => e.id === el.id ? {...el} : e));
  }

  removeRule(el: CustomElementConfig, rule: ElementStateRule) {
    el.rules = (el.rules ?? []).filter(r => r !== rule);
    this.elements.update(list => list.map(e => e.id === el.id ? {...el} : e));
  }

  moveRule(el: CustomElementConfig, rule: ElementStateRule, step: number) {
    const rules = (el.rules ?? []).slice();
    const index = rules.indexOf(rule);
    const target = index + step;
    if (target < 0 || target >= rules.length) return;
    rules.splice(index, 1);
    rules.splice(target, 0, rule);
    el.rules = rules;
    this.elements.update(list => list.map(e => e.id === el.id ? {...el} : e));
  }

  ruleStyle(rule: ElementStateRule): NonNullable<ElementStateRule['style']> {
    if (!rule.style) rule.style = {};
    return rule.style;
  }

  /** Whether a state of the selected element holds for the data on the canvas. */
  ruleMatches(el: CustomElementConfig, rule: ElementStateRule): boolean {
    return this.previewMode() === 'data' && !!rule.when?.op && evaluateCondition(this.sampleData(), rule.when, el.props.bindPath);
  }

  ruleCount(el: CustomElementConfig): number {
    return applyElementRules(el, this.sampleData()).matched.length;
  }

  // --- Widget states and messages ---------------------------------------------------------------------------------

  addWidgetState() {
    this.widgetStates.update(states => [...states, {
      id: newId('ws'),
      name: this.i18n.instant('APP.STUDIO.STATE_N', {n: states.length + 1}),
      tone: 'bad',
      when: {path: this.fields().find(f => /status|state|running/i.test(f.path))?.path ?? '', op: 'falsy'},
      banner: ''
    }]);
  }

  removeWidgetState(state: WidgetStateRule) {
    this.widgetStates.update(states => states.filter(s => s !== state));
  }

  moveWidgetState(state: WidgetStateRule, step: number) {
    this.widgetStates.update(states => {
      const copy = states.slice();
      const index = copy.indexOf(state);
      const target = index + step;
      if (target < 0 || target >= copy.length) return states;
      copy.splice(index, 1);
      copy.splice(target, 0, state);
      return copy;
    });
  }

  refreshWidgetStates() {
    this.widgetStates.update(states => [...states]);
  }

  updateMessages(change: Partial<WidgetMessages>) {
    this.messages.update(m => ({...m, ...change}));
  }

  // --- Sample data ------------------------------------------------------------------------------------------------

  fetchSample() {
    const integrationId = this.selectedIntegrationId();
    if (!integrationId) {
      this.showToast(this.i18n.instant('APP.STUDIO.SELECT_INTEGRATION_FIRST'));
      return;
    }
    const endpoint = this.dataSourceEndpoint().trim() || '/';
    this.sampleLoading.set(true);
    this.sampleError.set(null);
    this.dataService.sampleCustomData<unknown>(integrationId, endpoint).subscribe({
      next: data => {
        this.setSample(data, 'live');
        this.sampleLoading.set(false);
        this.showToast(this.i18n.instant('APP.STUDIO.SAMPLE_LOADED', {count: this.fields().length}));
      },
      error: err => {
        this.sampleLoading.set(false);
        this.sampleError.set(err?.error?.message || err?.message || this.i18n.instant('APP.STUDIO.SAMPLE_FAILED'));
      }
    });
  }

  useDemoData() {
    this.setSample(studioDemoData(), 'demo');
    this.sampleError.set(null);
  }

  applySampleJson() {
    try {
      this.setSample(JSON.parse(this.sampleJson()), 'manual');
      this.sampleJsonError.set(false);
    } catch {
      this.sampleJsonError.set(true);
    }
  }

  private setSample(data: unknown, source: 'demo' | 'live' | 'manual') {
    this.previewHistory.clear();
    this.sampleData.set(data);
    this.sampleSource.set(source);
    this.sampleJson.set(JSON.stringify(data, null, 2));
    this.sampleJsonError.set(false);
  }

  historyOf(element: CustomElementConfig): number[] {
    this.historyVersion();
    const own = this.previewHistory.of(element.id);
    return own.length ? own : this.paletteHistory().of(element.id);
  }

  /** Made-up past values for the palette's previews (and their ghosts), drawn around the sample's real values. */
  private readonly paletteHistory = computed(() => {
    const history = new CustomWidgetHistory();
    history.seed(this.presetViewItems.map(item => item.previewElem), this.sampleData());
    return history;
  });

  // --- Undo / redo ------------------------------------------------------------------------------------------------

  undo() {
    const snap = this.history.undo();
    if (snap) this.restore(snap);
  }

  redo() {
    const snap = this.history.redo();
    if (snap) this.restore(snap);
  }

  private restore(json: string) {
    const s = JSON.parse(json);
    this.restoring = true;
    this.elements.set(s.elements);
    this.containerStyle.set(s.containerStyle);
    this.microColumns.set(s.microColumns);
    this.microRows.set(s.microRows);
    this.macroWidth.set(s.macroWidth);
    this.macroHeight.set(s.macroHeight);
    this.followAppTheme.set(s.followAppTheme);
    this.widgetStates.set(s.widgetStates);
    this.messages.set(s.messages);
    if (this.selectedElementId() && !s.elements.some((e: CustomElementConfig) => e.id === this.selectedElementId())) this.selectedElementId.set(null);
    this.canUndo.set(this.history.canUndo);
    this.canRedo.set(this.history.canRedo);
    // The effect sees the restored design on its next run; only then may changes be recorded again.
    setTimeout(() => this.restoring = false);
  }

  // --- Import / export --------------------------------------------------------------------------------------------

  openDesignJson() {
    this.designJson.set(this.formattedSchemaJson());
    this.designJsonError.set(false);
  }

  copyDesignJson() {
    void navigator.clipboard?.writeText(this.designJson()).then(() => this.showToast(this.i18n.instant('APP.STUDIO.COPIED')));
  }

  applyDesignJson() {
    try {
      const settings = JSON.parse(this.designJson()) as CustomWidgetSettings;
      if (!settings || !Array.isArray(settings.elements) || !settings.microGrid) throw new Error('not a design');
      this.applySettings(settings);
      this.designJsonError.set(false);
      this.showToast(this.i18n.instant('APP.STUDIO.IMPORTED'));
    } catch {
      this.designJsonError.set(true);
    }
  }

  private applySettings(settings: Partial<CustomWidgetSettings>) {
    if (settings.name) this.widgetName.set(settings.name);
    if (settings.dataSource) {
      this.dataSourceEndpoint.set(settings.dataSource.endpoint);
      this.refreshIntervalSec.set(settings.dataSource.refreshIntervalSec ?? this.refreshIntervalSec());
    }
    if (settings.microGrid) {
      this.microColumns.set(settings.microGrid.columns);
      this.microRows.set(settings.microGrid.rows);
    }
    this.containerStyle.set({...structuredClone(DEFAULT_CONTAINER_STYLE), ...(settings.containerStyle ?? {})});
    this.followAppTheme.set(settings.followAppTheme !== false);
    this.elements.set(structuredClone(settings.elements ?? []).map(e => ({...e, id: e.id || newId()})));
    this.widgetStates.set(structuredClone(settings.widgetStates ?? []));
    this.messages.set({keepLastOnError: true, ...(settings.messages ?? {})});
    this.selectedElementId.set(null);
  }

  // --- Styles of the canvas ---------------------------------------------------------------------------------------

  /** A palette card: the element's box, with its colours as the dashboard will show them. */
  getVisualBoxStyle(elem: CustomElementConfig): Record<string, string> {
    return {'grid-column': `1 / span ${elem.position.w}`};
  }

  getElementGridStyle(elem: CustomElementConfig): Record<string, string> {
    return {
      'grid-column': `${elem.position.x + 1} / span ${elem.position.w}`,
      'grid-row': `${elem.position.y + 1} / span ${elem.position.h}`
    };
  }

  getBundleMiniGridStyle(bundle: WidgetBundlePreset): Record<string, string> {
    return {
      'display': 'grid',
      'grid-template-columns': `repeat(${bundle.footprint.w}, minmax(0, 1fr))`,
      'grid-template-rows': `repeat(${bundle.footprint.h}, minmax(0, 1fr))`,
      'gap': '3px'
    };
  }

  getBundleSubItemStyle(item: WidgetBundlePreset['items'][0]): Record<string, string> {
    const original = {...item.style, backgroundColor: item.style?.backgroundColor === 'transparent' ? '#f8fafc' : (item.style?.backgroundColor || '#ffffff')};
    const st = this.followAppTheme() ? themedElementStyle(original) : original;
    return {
      'grid-column': `${item.relX + 1} / span ${item.w}`,
      'grid-row': `${item.relY + 1} / span ${item.h}`,
      'background-color': st.backgroundColor ?? '',
      'color': st.textColor || 'var(--p-text-color)',
      'border': `1px solid ${st.borderColor || 'var(--p-content-border-color)'}`,
      'border-radius': '4px'
    };
  }

  /** The tile on the canvas: its frame in the dashboard's size, coloured by the widget state that holds. */
  getOuterWidgetStyle(): Record<string, string> {
    const cs = this.followAppTheme() ? themedContainer(this.containerStyle()) : this.containerStyle();
    const frame = widgetFrameStyle(cs, {columns: this.microColumns(), rows: this.microRows()}, this.activeState());
    return {
      'width': `${this.macroWidth() * TILE_W}px`,
      'height': `${this.macroHeight() * TILE_H}px`,
      'background': frame['background'],
      'border-color': frame['border-color'],
      'border-width': this.activeState() ? frame['border-width'] : (cs.borderWidth || '1px'),
      'border-style': 'solid',
      'border-radius': cs.borderRadius || '16px',
      'padding': `${cs.padding ?? 10}px`
    };
  }

  getCanvasGridStyle(): Record<string, string> {
    return {
      'display': 'grid',
      'grid-template-columns': `repeat(${this.microColumns()}, minmax(0, 1fr))`,
      'grid-template-rows': `repeat(${this.microRows()}, minmax(0, 1fr))`,
      'gap': `${this.containerStyle().gridGap ?? 6}px`
    };
  }

  getPreviewCellStyle(cell: {x: number; y: number; w: number; h: number}): Record<string, string> {
    return {'grid-column': `${cell.x + 1} / span ${cell.w}`, 'grid-row': `${cell.y + 1} / span ${cell.h}`};
  }

  private showToast(msg: string) {
    this.toastMessage.set(msg);
    setTimeout(() => {
      if (this.toastMessage() === msg) this.toastMessage.set(null);
    }, 2600);
  }

  startTutorial() {
    this.tour.startStudio();
  }

  // --- Load and save ----------------------------------------------------------------------------------------------

  /**
   * Opens a widget that is already on the active dashboard. Its integration stays fixed, because a widget cannot move
   * to another integration; everything else, including its size, can change. A sample of its data is fetched at once.
   */
  private loadWidgetForEditing(widgetId: string) {
    const boardId = this.dashboardService.activeDashboardId();
    if (!boardId) return;
    this.dashboardService.getDashboardWidgets(boardId).subscribe(widgets => {
      const widget = widgets.find(w => w.id === widgetId && w.type === WidgetType.CUSTOM);
      if (!widget) {
        this.showToast(this.i18n.instant('APP.STUDIO.NOT_FOUND'));
        return;
      }
      const settings = (widget.settings ?? {}) as Partial<CustomWidgetSettings>;
      this.editing.set({id: widget.id, x: widget.positionX, y: widget.positionY});
      this.selectedIntegrationId.set(widget.integrationId ?? '');
      this.applySettings(settings);
      this.macroWidth.set(Math.max(1, Math.round(widget.width / this.dashboardUnitsPerTile)));
      this.macroHeight.set(Math.max(1, Math.round(widget.height / this.dashboardUnitsPerTile)));
      this.history.reset(this.snapshot());
      this.fetchSample();
    });
  }

  buildSettings(): CustomWidgetSettings {
    return {
      name: this.widgetName(),
      dataSource: {endpoint: this.dataSourceEndpoint(), refreshIntervalSec: this.refreshIntervalSec()},
      microGrid: {columns: this.microColumns(), rows: this.microRows()},
      containerStyle: this.containerStyle(),
      followAppTheme: this.followAppTheme(),
      elements: this.elements(),
      widgetStates: this.widgetStates(),
      messages: this.messages()
    };
  }

  saveWidget() {
    if (!this.selectedIntegrationId()) {
      this.showToast(this.i18n.instant('APP.STUDIO.SELECT_INTEGRATION_FIRST'));
      return;
    }
    const settings = this.buildSettings();
    const width = this.macroWidth() * this.dashboardUnitsPerTile;
    const height = this.macroHeight() * this.dashboardUnitsPerTile;
    this.isSaving.set(true);
    const done = {
      next: () => {
        this.isSaving.set(false);
        this.goBack();
      },
      error: (err: unknown) => {
        console.error('Failed to save custom widget', err);
        this.showToast(this.i18n.instant('APP.STUDIO.SAVE_FAILED'));
        this.isSaving.set(false);
      }
    };
    const editing = this.editing();
    if (editing) {
      // Settings first, then the size; the widget keeps its place on the board.
      this.dashboardService.updateWidgetSettings(editing.id, settings as any).pipe(
        switchMap(() => this.dashboardService.saveLayout([{id: editing.id, x: editing.x, y: editing.y, width, height}]))
      ).subscribe(done);
      return;
    }
    this.dashboardService.addWidget({
      integrationId: this.selectedIntegrationId(),
      type: WidgetType.CUSTOM,
      positionX: 0,
      positionY: 0,
      width,
      height,
      settings: settings as any
    }).subscribe(done);
  }

  goBack() {
    this.router.navigate(['/dashboard']);
  }
}
