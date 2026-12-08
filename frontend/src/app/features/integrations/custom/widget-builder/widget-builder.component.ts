import {Component, computed, ElementRef, HostListener, inject, OnInit, signal, viewChild} from '@angular/core';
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

import {IntegrationService} from '../../../../core/services/integrations/integration.service';
import {DashboardService} from '../../../../core/services/integrations/dashboard.service';
import {IntegrationResponse} from '../../../../core/models/integrations/integration.model';
import {WidgetType} from '../../../../core/models/integrations/widget.model';
import {
  ANIMATION_OPTIONS,
  CONTAINER_THEMES,
  CustomElementConfig,
  CustomWidgetSettings,
  DEFAULT_CONTAINER_STYLE,
  ELEMENT_THEME_SWATCHES,
  ICON_CATALOG,
  PresetCategory,
  presetToPreviewElement,
  WIDGET_BUNDLES,
  WIDGET_PRESETS,
  WidgetBundlePreset,
  WidgetContainerStyle,
  WidgetPreset
} from '../../../../core/models/integrations/custom-widget.model';

type ResizeDirection = 'e' | 's' | 'se' | 'w' | 'n';

export interface PresetViewItem {
  preset: WidgetPreset;
  previewElem: CustomElementConfig;
}

import {UserMenuComponent} from '../../../../shared/components/user-menu/user-menu.component';

import {themedContainer, themedElement, themedElementStyle} from '../../../../core/models/integrations/custom-widget-theme';
import {CheckboxModule} from 'primeng/checkbox';
import {TranslatePipe, TranslateService} from '@ngx-translate/core';

import {switchMap} from 'rxjs';
@Component({
  selector: 'app-widget-builder',
  standalone: true,
  imports: [TranslatePipe, 
    CommonModule,
    UserMenuComponent,
    CheckboxModule,
    FormsModule,
    ButtonModule,
    InputTextModule,
    InputNumberModule,
    SelectModule,
    ColorPickerModule,
    PopoverModule,
    TooltipModule
  ],
  templateUrl: './widget-builder.component.html',
  styleUrl: './widget-builder.component.scss'
})
export class WidgetBuilderComponent implements OnInit {
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private integrationService = inject(IntegrationService);
  private dashboardService = inject(DashboardService);

  canvasRef = viewChild<ElementRef<HTMLDivElement>>('canvasGrid');

  // Katalogi
  presetViewItems: PresetViewItem[] = WIDGET_PRESETS.map(p => ({
    preset: p,
    previewElem: presetToPreviewElement(p)
  }));
  bundles = WIDGET_BUNDLES;
  iconOptions = ICON_CATALOG;
  animationOptions = ANIMATION_OPTIONS;
  colorSwatches = ELEMENT_THEME_SWATCHES;
  containerThemes = CONTAINER_THEMES;

  presetCategories: PresetCategory[] = ['Buttons', 'Metrics', 'Status & Badges', 'Decor & Text'];
  activePresetCategory = signal<PresetCategory | 'ALL'>('ALL');

  filteredPresetItems = computed(() => {
    const cat = this.activePresetCategory();
    return cat === 'ALL'
      ? this.presetViewItems
      : this.presetViewItems.filter(item => item.preset.category === cat);
  });

  // Integracje
  integrations = signal<IntegrationResponse[]>([]);
  selectedIntegrationId = signal<string>('');

  // Zakładki UI (Blocks | Multi-Packs | Layers)
  leftTab = signal<'presets' | 'bundles' | 'layers'>('presets');
  rightTab = signal<'data' | 'style' | 'fx' | 'tile'>('data');

  // Konfiguracja Widgetu
  widgetName = signal<string>('Custom Service Widget');
  // One tile in the builder spans two units of the finer dashboard grid.
  private readonly dashboardUnitsPerTile = 2;
  macroWidth = signal<number>(4);
  macroHeight = signal<number>(4);
  microColumns = signal<number>(12);
  microRows = signal<number>(12);
  containerStyle = signal<WidgetContainerStyle>(structuredClone(DEFAULT_CONTAINER_STYLE));
  /** New widgets follow the app theme; the canvas previews them the way the dashboard will show them. */
  followAppTheme = signal(true);
  /** Set when an existing widget is open; saving then updates it instead of adding a new one. */
  editing = signal<{id: string; x: number; y: number} | null>(null);
  private i18n = inject(TranslateService);

  // Źródło danych GET
  dataSourceEndpoint = signal<string>('/control/status');
  refreshIntervalSec = signal<number>(10);

  // Elementy na płótnie
  elements = signal<CustomElementConfig[]>([]);
  selectedElementId = signal<string | null>(null);
  justAddedId = signal<string | null>(null);

  selectedElement = computed<CustomElementConfig | null>(() => {
    const id = this.selectedElementId();
    return this.elements().find(e => e.id === id) || null;
  });

  gridCells = computed(() => Array.from({length: this.microColumns() * this.microRows()}));

  // --- STAN FIZYKI DRAG & DROP (1:1 VISUAL GHOST + WIELOPAKI) ---
  draggingPresetElem = signal<CustomElementConfig | null>(null);
  draggingCanvasElement = signal<CustomElementConfig | null>(null);
  draggingBundle = signal<WidgetBundlePreset | null>(null);

  // Zunifikowany obiekt przekazywany do pływającego ducha 1:1
  activeGhostElement = computed<CustomElementConfig | null>(() => {
    return this.draggingPresetElem() || this.draggingCanvasElement();
  });

  resizingElementId = signal<string | null>(null);
  resizingMacroDir = signal<'e' | 's' | 'se' | null>(null);

  pointerPos = signal<{ x: number; y: number }>({x: 0, y: 0});
  dragOffset = signal<{ x: number; y: number }>({x: 80, y: 28});
  dragPixelSize = signal<{ w: number; h: number }>({w: 170, h: 60});

  // Podgląd lądowania dla pojedynczego klocka lub każdego klocka w Wielopaku
  dropPreviewCells = signal<Array<{ x: number; y: number; w: number; h: number; valid: boolean }>>([]);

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

  httpMethods = [
    {label: 'POST', value: 'POST'},
    {label: 'PUT', value: 'PUT'},
    {label: 'DELETE', value: 'DELETE'}
  ];

  borderStyles = [
    {label: 'Solid', value: 'solid'},
    {label: 'Dashed', value: 'dashed'},
    {label: 'None', value: 'none'}
  ];

  formattedSchemaJson = computed(() => {
    const schema: CustomWidgetSettings = {
      name: this.widgetName(),
      dataSource: {endpoint: this.dataSourceEndpoint(), refreshIntervalSec: this.refreshIntervalSec()},
      microGrid: {columns: this.microColumns(), rows: this.microRows()},
      containerStyle: this.containerStyle(),
      elements: this.elements()
    };
    return JSON.stringify(schema, null, 2);
  });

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
  }

  // --- SKRÓTY KLAWISZOWE ---
  @HostListener('window:keydown', ['$event'])
  handleKeyDown(event: KeyboardEvent) {
    const tag = (event.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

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
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'd') {
      event.preventDefault();
      this.duplicateSelectedElement();
      return;
    }

    if (event.shiftKey) {
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        this.stepResize(1, 0);
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        this.stepResize(-1, 0);
      }
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        this.stepResize(0, 1);
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        this.stepResize(0, -1);
      }
    } else {
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        this.nudgeSelected(1, 0);
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        this.nudgeSelected(-1, 0);
      }
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        this.nudgeSelected(0, 1);
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        this.nudgeSelected(0, -1);
      }
    }
  }

  // --- 1. CHWYCENIE POJEDYNCZEGO PRESETU Z PANELU (1:1 WYGLĄD) ---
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

  // --- 2. CHWYCENIE WIELOPAKU (BUNDLE) Z PANELU ---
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

  // --- 3. CHWYCENIE ELEMENTU JUŻ ZNAJDUJĄCEGO SIĘ NA PŁÓTNIE ---
  startCanvasElementDrag(event: PointerEvent, elem: CustomElementConfig) {
    if (event.button !== 0) return;
    event.stopPropagation();
    this.selectElement(elem.id);

    const domEl = event.currentTarget as HTMLElement;
    const rect = domEl.getBoundingClientRect();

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

  // --- RUCH KURSORA (PŁYNNE UNOSZENIE + WALIDACJA MIEJSCA LĄDOWANIA) ---
  @HostListener('window:pointermove', ['$event'])
  onGlobalPointerMove(event: PointerEvent) {
    const macroDir = this.resizingMacroDir();
    if (macroDir) {
      const dCols = Math.round((event.clientX - this.dragStartPointer.x) / 135);
      const dRows = Math.round((event.clientY - this.dragStartPointer.y) / 115);
      if (macroDir === 'e' || macroDir === 'se') {
        this.macroWidth.set(Math.max(1, Math.min(12, this.macroStartSize.w + dCols)));
      }
      if (macroDir === 's' || macroDir === 'se') {
        this.macroHeight.set(Math.max(1, Math.min(12, this.macroStartSize.h + dRows)));
      }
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

    const isInside =
      event.clientX >= rect.left - 25 &&
      event.clientX <= rect.right + 25 &&
      event.clientY >= rect.top - 25 &&
      event.clientY <= rect.bottom + 25;

    // A. Lot pojedynczego elementu (z palety lub podniesionego z płótna)
    if (singleGhost) {
      if (!isInside) {
        this.dropPreviewCells.set([]);
        return;
      }

      const w = Math.min(singleGhost.position.w, this.microColumns());
      const h = Math.min(singleGhost.position.h, this.microRows());

      // Skalujemy rozmiar lecącego ducha do rzeczywistego rozmiaru komórek na płótnie!
      this.dragPixelSize.set({
        w: w * cellW - 6,
        h: h * cellH - 6
      });

      const topLeftX = event.clientX - this.dragOffset().x;
      const topLeftY = event.clientY - this.dragOffset().y;

      const rawCol = Math.round((topLeftX - rect.left) / cellW);
      const rawRow = Math.round((topLeftY - rect.top) / cellH);

      const x = Math.max(0, Math.min(this.microColumns() - w, rawCol));
      const y = Math.max(0, Math.min(this.microRows() - h, rawRow));
      const ignoreId = this.draggingCanvasElement()?.id;
      const valid = this.canPlace(x, y, w, h, ignoreId);

      this.dropPreviewCells.set([{x, y, w, h, valid}]);
      return;
    }

    // B. Lot Wielopaku (Bundle)
    if (bundleGhost) {
      if (!isInside) {
        this.dropPreviewCells.set([]);
        return;
      }

      const bw = Math.min(bundleGhost.footprint.w, this.microColumns());
      const bh = Math.min(bundleGhost.footprint.h, this.microRows());

      const topLeftX = event.clientX - this.dragOffset().x;
      const topLeftY = event.clientY - this.dragOffset().y;

      const rawCol = Math.round((topLeftX - rect.left) / cellW);
      const rawRow = Math.round((topLeftY - rect.top) / cellH);

      const baseX = Math.max(0, Math.min(this.microColumns() - bw, rawCol));
      const baseY = Math.max(0, Math.min(this.microRows() - bh, rawRow));

      // Jeśli to pełny szablon 12x12, zawsze pozwalamy go upuścić (zastąpi płótno)
      const isFullKit = bw >= this.microColumns() && bh >= this.microRows();

      const cells = bundleGhost.items.map(item => {
        const x = baseX + item.relX;
        const y = baseY + item.relY;
        const valid = isFullKit || this.canPlace(x, y, item.w, item.h);
        return {x, y, w: item.w, h: item.h, valid};
      });

      this.dropPreviewCells.set(cells);
      return;
    }

    // C. Interaktywne rozciąganie uchwytami (Resize)
    if (resizingId) {
      const deltaCols = Math.round((event.clientX - this.dragStartPointer.x) / cellW);
      const deltaRows = Math.round((event.clientY - this.dragStartPointer.y) / cellH);

      let {x, y, w, h} = this.dragStartRect;

      if (this.activeResizeDir === 'e' || this.activeResizeDir === 'se') {
        w = Math.max(1, Math.min(this.microColumns() - x, this.dragStartRect.w + deltaCols));
      }
      if (this.activeResizeDir === 's' || this.activeResizeDir === 'se') {
        h = Math.max(1, Math.min(this.microRows() - y, this.dragStartRect.h + deltaRows));
      }
      if (this.activeResizeDir === 'w') {
        const maxDelta = this.dragStartRect.w - 1;
        const clampedDelta = Math.max(-this.dragStartRect.x, Math.min(maxDelta, deltaCols));
        x = this.dragStartRect.x + clampedDelta;
        w = this.dragStartRect.w - clampedDelta;
      }
      if (this.activeResizeDir === 'n') {
        const maxDelta = this.dragStartRect.h - 1;
        const clampedDelta = Math.max(-this.dragStartRect.y, Math.min(maxDelta, deltaRows));
        y = this.dragStartRect.y + clampedDelta;
        h = this.dragStartRect.h - clampedDelta;
      }

      if (this.canPlace(x, y, w, h, resizingId)) {
        this.elements.update(list =>
          list.map(el => (el.id === resizingId ? {...el, position: {x, y, w, h}} : el))
        );
      }
    }
  }

  // --- UPUSZCZENIE ELEMENTU LUB WIELOPAKU ---
  @HostListener('window:pointerup')
  onGlobalPointerUp() {
    const preset = this.activeSourcePreset;
    const floatingElem = this.draggingCanvasElement();
    const bundle = this.draggingBundle();
    const previews = this.dropPreviewCells();

    // 1. Upuszczenie pojedynczego presetu
    if (preset) {
      const first = previews[0];
      if (first && first.valid) {
        this.createElementFromPreset(preset, first.x, first.y);
      } else if (!this.hasMovedDuringDrag) {
        this.createElementFromPreset(preset);
      } else if (first && !first.valid) {
        this.showToast(this.i18n.instant('APP.STUDIO.OCCUPIED'));
      }
    }

    // 2. Upuszczenie przesuwanego elementu wewnątrz widgetu
    if (floatingElem) {
      const first = previews[0];
      if (first && first.valid) {
        this.elements.update(list =>
          list.map(el =>
            el.id === floatingElem.id
              ? {...el, position: {...el.position, x: first.x, y: first.y}}
              : el
          )
        );
        this.justAddedId.set(floatingElem.id);
        setTimeout(() => this.justAddedId.set(null), 320);
      } else if (first && !first.valid) {
        this.showToast(this.i18n.instant('APP.STUDIO.CANNOT_DROP'));
      }
    }

    // 3. Upuszczenie lub kliknięcie Wielopaku (Bundle)
    if (bundle) {
      const allValid = previews.length > 0 && previews.every(c => c.valid);
      if (allValid) {
        const baseX = previews[0].x - bundle.items[0].relX;
        const baseY = previews[0].y - bundle.items[0].relY;
        this.placeBundleAt(bundle, baseX, baseY);
      } else if (!this.hasMovedDuringDrag) {
        this.autoPlaceBundle(bundle);
      } else if (previews.length > 0 && !allValid) {
        this.showToast(this.i18n.instant('APP.STUDIO.NO_SPACE_PACK_HERE'));
      }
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

  // --- LOGIKA ROZMIESZCZANIA WIELOPAKÓW (BUNDLES) ---
  private placeBundleAt(bundle: WidgetBundlePreset, baseX: number, baseY: number) {
    const isFullKit = bundle.footprint.w >= this.microColumns() && bundle.footprint.h >= this.microRows();

    const created: CustomElementConfig[] = bundle.items.map((item, idx) => ({
      id: 'el_' + Date.now() + '_' + idx + '_' + Math.floor(Math.random() * 999),
      type: item.type,
      position: {x: baseX + item.relX, y: baseY + item.relY, w: item.w, h: item.h},
      props: structuredClone(item.props),
      style: structuredClone(item.style)
    }));

    if (bundle.recommendedContainerStyle) {
      this.applyContainerTheme(bundle.recommendedContainerStyle);
    }

    if (isFullKit) {
      this.elements.set(created);
    } else {
      this.elements.update(els => [...els, ...created]);
    }

    if (created.length > 0) {
      this.selectElement(created[0].id);
    }
    this.showToast(`Applied "${bundle.name}" (${created.length} elements)`);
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
        const fitsAll = bundle.items.every(it => this.canPlace(x + it.relX, y + it.relY, it.w, it.h));
        if (fitsAll) {
          this.placeBundleAt(bundle, x, y);
          return;
        }
      }
    }
    this.showToast(this.i18n.instant('APP.STUDIO.NO_SPACE_PACK'));
  }

  // --- DETEKCJA KOLIZJI I POJEDYNCZE ELEMENTY ---
  canPlace(x: number, y: number, w: number, h: number, ignoreId?: string): boolean {
    if (x < 0 || y < 0 || x + w > this.microColumns() || y + h > this.microRows()) {
      return false;
    }
    for (const el of this.elements()) {
      if (el.id === ignoreId) continue;
      const p = el.position;
      const overlaps = x < p.x + p.w && x + w > p.x && y < p.y + p.h && y + h > p.y;
      if (overlaps) return false;
    }
    return true;
  }

  private findFirstFreeSlot(w: number, h: number): { x: number; y: number } | null {
    for (let y = 0; y <= this.microRows() - h; y++) {
      for (let x = 0; x <= this.microColumns() - w; x++) {
        if (this.canPlace(x, y, w, h)) return {x, y};
      }
    }
    return null;
  }

  createElementFromPreset(preset: WidgetPreset, targetX?: number, targetY?: number) {
    const w = Math.min(preset.defaultW, this.microColumns());
    const h = Math.min(preset.defaultH, this.microRows());

    const pos =
      targetX !== undefined && targetY !== undefined && this.canPlace(targetX, targetY, w, h)
        ? {x: targetX, y: targetY}
        : this.findFirstFreeSlot(w, h);

    if (!pos) {
      this.showToast(this.i18n.instant('APP.STUDIO.GRID_FULL'));
      return;
    }

    const newElem: CustomElementConfig = {
      id: 'el_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      type: preset.type,
      position: {x: pos.x, y: pos.y, w, h},
      props: structuredClone(preset.defaultProps),
      style: structuredClone(preset.defaultStyle)
    };

    this.elements.update(els => [...els, newElem]);
    this.selectElement(newElem.id);

    this.justAddedId.set(newElem.id);
    setTimeout(() => this.justAddedId.set(null), 350);
  }

  nudgeSelected(dx: number, dy: number) {
    const el = this.selectedElement();
    if (!el) return;
    const newX = el.position.x + dx;
    const newY = el.position.y + dy;

    if (this.canPlace(newX, newY, el.position.w, el.position.h, el.id)) {
      el.position.x = newX;
      el.position.y = newY;
      this.refreshElements();
    } else {
      this.showToast(this.i18n.instant('APP.STUDIO.BLOCKED'));
    }
  }

  stepResize(dw: number, dh: number) {
    const el = this.selectedElement();
    if (!el) return;
    const newW = Math.max(1, el.position.w + dw);
    const newH = Math.max(1, el.position.h + dh);

    if (this.canPlace(el.position.x, el.position.y, newW, newH, el.id)) {
      el.position.w = newW;
      el.position.h = newH;
      this.refreshElements();
    } else {
      this.showToast(this.i18n.instant('APP.STUDIO.CANNOT_EXPAND'));
    }
  }

  duplicateSelectedElement() {
    const el = this.selectedElement();
    if (!el) return;
    const slot = this.findFirstFreeSlot(el.position.w, el.position.h);
    if (!slot) {
      this.showToast(this.i18n.instant('APP.STUDIO.NO_SPACE_DUPLICATE'));
      return;
    }

    const copy: CustomElementConfig = {
      id: 'el_' + Date.now(),
      type: el.type,
      position: {x: slot.x, y: slot.y, w: el.position.w, h: el.position.h},
      props: structuredClone(el.props),
      style: structuredClone(el.style)
    };

    this.elements.update(els => [...els, copy]);
    this.selectElement(copy.id);
  }

  removeSelectedElement() {
    const id = this.selectedElementId();
    if (!id) return;
    this.elements.update(els => els.filter(e => e.id !== id));
    this.selectedElementId.set(null);
  }

  clearCanvas() {
    this.elements.set([]);
    this.selectedElementId.set(null);
  }

  selectElement(id: string) {
    this.selectedElementId.set(id);
    if (this.rightTab() === 'tile') {
      this.rightTab.set('data');
    }
    const el = this.elements().find(e => e.id === id);
    if (el && (el.type === 'BUTTON' || el.type === 'TOGGLE')) {
      this.rawPayloadJson.set(JSON.stringify(el.props.payload || {}, null, 2));
    }
  }

  applyColorSwatch(swatch: { bg: string; text: string; accent: string; border: string }) {
    const el = this.selectedElement();
    if (!el) return;
    el.style.backgroundColor = swatch.bg;
    el.style.textColor = swatch.text;
    el.style.accentColor = swatch.accent;
    el.style.borderColor = swatch.border;
    this.refreshElements();
  }

  applyContainerTheme(theme: Partial<WidgetContainerStyle>) {
    this.containerStyle.update(cs => ({...cs, ...theme}));
  }

  updateContainerStyle() {
    this.containerStyle.update(cs => ({...cs}));
  }

  refreshElements() {
    this.elements.update(els => [...els]);
  }

  onPayloadJsonChange(val: string) {
    this.rawPayloadJson.set(val);
    const el = this.selectedElement();
    if (!el) return;
    try {
      el.props.payload = JSON.parse(val);
      this.refreshElements();
    } catch {
      // Czekamy na domknięcie JSON-a
    }
  }

  // --- WSPÓLNE METODY STYLÓW DLA PODGLĄDU, DUCHA 1:1 I PŁÓTNA ---
  /** An element as the dashboard will draw it: with the theme's colours when the widget follows the theme. */
  shown(elem: CustomElementConfig): CustomElementConfig {
    return this.followAppTheme() ? themedElement(elem) : elem;
  }

  getVisualBoxStyle(elem: CustomElementConfig): any {
    const st = this.shown(elem).style || {};
    const bStyle = st.borderStyle || 'solid';
    return {
      'background-color': st.backgroundColor === 'transparent' ? 'transparent' : (st.backgroundColor || '#ffffff'),
      'color': st.textColor || '#1e293b',
      'border-radius': st.borderRadius || '8px',
      'border': bStyle !== 'none' ? `${st.borderWidth || '1px'} ${bStyle} ${st.borderColor || '#e2e8f0'}` : 'none',
      'opacity': st.opacity !== undefined ? st.opacity / 100 : 1
    };
  }

  getElementGridStyle(elem: CustomElementConfig): any {
    return {
      ...this.getVisualBoxStyle(elem),
      'grid-column': `${elem.position.x + 1} / span ${elem.position.w}`,
      'grid-row': `${elem.position.y + 1} / span ${elem.position.h}`
    };
  }

  getBundleMiniGridStyle(bundle: WidgetBundlePreset): any {
    return {
      'display': 'grid',
      'grid-template-columns': `repeat(${bundle.footprint.w}, minmax(0, 1fr))`,
      'grid-template-rows': `repeat(${bundle.footprint.h}, minmax(0, 1fr))`,
      'gap': '3px'
    };
  }

  getBundleSubItemStyle(item: WidgetBundlePreset['items'][0]): any {
    const original = {...item.style, backgroundColor: item.style?.backgroundColor === 'transparent' ? '#f8fafc' : (item.style?.backgroundColor || '#ffffff')};
    const st = this.followAppTheme() ? themedElementStyle(original) : original;
    return {
      'grid-column': `${item.relX + 1} / span ${item.w}`,
      'grid-row': `${item.relY + 1} / span ${item.h}`,
      'background-color': st.backgroundColor,
      'color': st.textColor || '#1e293b',
      'border': `1px solid ${st.borderColor || '#cbd5e1'}`,
      'border-radius': '4px'
    };
  }

  getOuterWidgetStyle(): any {
    const cs = this.followAppTheme() ? themedContainer(this.containerStyle()) : this.containerStyle();
    return {
      'width.px': this.macroWidth() * 135,
      'height.px': this.macroHeight() * 115,
      'background': cs.backgroundGradient || cs.backgroundColor || '#ffffff',
      'border-color': cs.borderColor || '#cbd5e1',
      'border-width': cs.borderWidth || '2px',
      'border-style': 'solid',
      'border-radius': cs.borderRadius || '16px',
      'padding.px': cs.padding ?? 10
    };
  }

  getCanvasGridStyle(): any {
    const cs = this.containerStyle();
    return {
      'display': 'grid',
      'grid-template-columns': `repeat(${this.microColumns()}, minmax(0, 1fr))`,
      'grid-template-rows': `repeat(${this.microRows()}, minmax(0, 1fr))`,
      'gap': `${cs.gridGap ?? 6}px`
    };
  }

  getPreviewCellStyle(cell: { x: number; y: number; w: number; h: number }): any {
    return {
      'grid-column': `${cell.x + 1} / span ${cell.w}`,
      'grid-row': `${cell.y + 1} / span ${cell.h}`
    };
  }

  getAnimationClass(anim?: string): string {
    if (!anim || anim === 'none') return '';
    return `cw-anim-${anim}`;
  }

  private showToast(msg: string) {
    this.toastMessage.set(msg);
    setTimeout(() => {
      if (this.toastMessage() === msg) this.toastMessage.set(null);
    }, 2600);
  }

  /**
   * Opens a widget that is already on the active dashboard. Its integration stays fixed, because a widget
   * cannot move to another integration; everything else, including its size, can change.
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
      this.widgetName.set(settings.name ?? this.widgetName());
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
      this.elements.set(structuredClone(settings.elements ?? []));
      this.macroWidth.set(Math.max(1, Math.round(widget.width / this.dashboardUnitsPerTile)));
      this.macroHeight.set(Math.max(1, Math.round(widget.height / this.dashboardUnitsPerTile)));
    });
  }

  saveWidget() {
    if (!this.selectedIntegrationId()) {
      this.showToast(this.i18n.instant('APP.STUDIO.SELECT_INTEGRATION_FIRST'));
      return;
    }

    const settings: CustomWidgetSettings = {
      name: this.widgetName(),
      dataSource: {
        endpoint: this.dataSourceEndpoint(),
        refreshIntervalSec: this.refreshIntervalSec()
      },
      microGrid: {
        columns: this.microColumns(),
        rows: this.microRows()
      },
      containerStyle: this.containerStyle(),
      followAppTheme: this.followAppTheme(),
      elements: this.elements()
    };

    this.isSaving.set(true);
    const editing = this.editing();
    if (editing) {
      // Settings first, then the size; the widget keeps its place on the board.
      this.dashboardService.updateWidgetSettings(editing.id, settings as any).pipe(
        switchMap(() => this.dashboardService.saveLayout([{
          id: editing.id, x: editing.x, y: editing.y,
          width: this.macroWidth() * this.dashboardUnitsPerTile, height: this.macroHeight() * this.dashboardUnitsPerTile
        }]))
      ).subscribe({
        next: () => {
          this.isSaving.set(false);
          this.goBack();
        },
        error: (err) => {
          console.error('Failed to save custom widget', err);
          this.showToast(this.i18n.instant('APP.STUDIO.SAVE_FAILED'));
          this.isSaving.set(false);
        }
      });
      return;
    }
    this.dashboardService.addWidget({
      integrationId: this.selectedIntegrationId(),
      type: WidgetType.CUSTOM,
      positionX: 0,
      positionY: 0,
      width: this.macroWidth() * this.dashboardUnitsPerTile,
      height: this.macroHeight() * this.dashboardUnitsPerTile,
      settings: settings as any
    }).subscribe({
      next: () => {
        this.isSaving.set(false);
        this.goBack();
      },
      error: (err) => {
        console.error('Failed to save custom widget', err);
        this.showToast(this.i18n.instant('APP.STUDIO.SAVE_FAILED'));
        this.isSaving.set(false);
      }
    });
  }

  goBack() {
    this.router.navigate(['/dashboard']);
  }
}
