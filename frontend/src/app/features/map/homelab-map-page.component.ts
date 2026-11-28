import {Component, computed, DestroyRef, ElementRef, inject, OnInit, signal, viewChild} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {HttpClient} from '@angular/common/http';
import {NgTemplateOutlet} from '@angular/common';
import {ActivatedRoute, Router, RouterLink} from '@angular/router';
import {TranslatePipe} from '@ngx-translate/core';
import {ButtonModule} from 'primeng/button';
import {TooltipModule} from 'primeng/tooltip';
import {catchError, debounceTime, interval, of} from 'rxjs';
import {environment} from '../../../environments/environment';
import {LiveService} from '../../core/services/live/live.service';
import {widgetLocale} from '../../core/i18n/widget-text';
import {
  ancestorsOf, buildTrees, defaultFolded, findNodes, layoutTrees, MapGraph, MapNode, MapOrientation, MapStatus, MapTree, needsAttention,
  NODE_HEIGHT, NODE_WIDTH, PlacedNode, walk,
} from './map-layout';
import {describeFacts, KIND_ICON, safeServiceUrl, STATUS_ICON} from './map-facts';

const REFRESH_MS = 30_000;
const MIN_SCALE = 0.2;
const MAX_SCALE = 2;
/** The first view is not zoomed out further than this, so the cards stay readable; the fit button shows everything. */
const READABLE_SCALE = 0.7;
const ORIENTATION_KEY = 'map_orientation';

function savedOrientation(): MapOrientation {
  try {
    return localStorage.getItem(ORIENTATION_KEY) === 'vertical' ? 'vertical' : 'horizontal';
  } catch {
    return 'horizontal';
  }
}

/**
 * The homelab map: every machine, container, device and service the user's integrations see, as one tree from
 * the cluster down to the services, coloured by state and open problems. Drag to move, scroll to zoom, click a
 * card for details. A list view shows the same tree for keyboards and screen readers.
 */
@Component({
  selector: 'app-homelab-map-page',
  standalone: true,
  imports: [RouterLink, TranslatePipe, ButtonModule, TooltipModule, NgTemplateOutlet],
  templateUrl: './homelab-map-page.component.html',
  styleUrl: './homelab-map-page.component.scss',
})
export class HomelabMapPageComponent implements OnInit {
  private http = inject(HttpClient);
  private live = inject(LiveService);
  private destroyRef = inject(DestroyRef);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  /** A machine the command palette asked for (/map?node=…), shown once the map has loaded. */
  private wantedNode: string | null = null;
  private viewport = viewChild<ElementRef<HTMLDivElement>>('viewport');

  readonly nodeWidth = NODE_WIDTH;
  readonly nodeHeight = NODE_HEIGHT;
  readonly orientations: {value: MapOrientation; label: string}[] = [
    {value: 'horizontal', label: 'APP.MAP.ORIENTATION_HORIZONTAL'},
    {value: 'vertical', label: 'APP.MAP.ORIENTATION_VERTICAL'},
  ];

  graph = signal<MapGraph | null>(null);
  failed = signal(false);
  loading = signal(false);
  view = signal<'graph' | 'list'>('graph');
  /** Which way the tree grows on the map; remembered in this browser. */
  orientation = signal<MapOrientation>(savedOrientation());
  folded = signal<Set<string>>(new Set());
  onlyProblems = signal(false);
  query = signal('');
  selectedId = signal<string | null>(null);
  scale = signal(1);
  offset = signal({x: 0, y: 0});
  private initialised = false;
  private drag: {x: number; y: number; ox: number; oy: number; pointer: number} | null = null;

  trees = computed(() => {
    const graph = this.graph();
    return graph ? buildTrees(graph) : [];
  });

  found = computed(() => findNodes(this.trees(), this.query()));

  layout = computed(() => {
    const keep = this.onlyProblems() ? (tree: MapTree) => needsAttention(tree.worst) : undefined;
    return layoutTrees(this.trees(), this.folded(), keep, this.graph()?.links ?? [], this.orientation());
  });

  selected = computed(() => {
    const id = this.selectedId();
    return id ? this.graph()?.nodes.find(node => node.id === id) ?? null : null;
  });

  selectedFacts = computed(() => {
    const node = this.selected();
    return node ? describeFacts(node) : [];
  });

  selectedUrl = computed(() => safeServiceUrl(this.selected()?.url ?? null));

  failedSources = computed(() => (this.graph()?.sources ?? []).filter(source => source.state === 'FAILED'));

  summary = computed(() => {
    const counts = {machines: 0, containers: 0, services: 0, attention: 0};
    for (const node of this.graph()?.nodes ?? []) {
      if (node.kind === 'SERVICE') counts.services++;
      else if (node.kind === 'CONTAINER') counts.containers++;
      else if (node.kind !== 'CLUSTER') counts.machines++;
      if (needsAttention(node.status)) counts.attention++;
    }
    return counts;
  });

  transform = computed(() => `translate(${this.offset().x} ${this.offset().y}) scale(${this.scale()})`);

  ngOnInit() {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const node = params.get('node');
      if (!node) return;
      this.wantedNode = node;
      void this.router.navigate([], {queryParams: {}, replaceUrl: true});
      if (this.initialised) requestAnimationFrame(() => this.showWanted());
    });
    this.load(false);
    interval(REFRESH_MS).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (document.visibilityState === 'visible') this.load(false);
    });
    // A problem that starts or ends changes colours at once; the machines themselves are read every 30 s.
    this.live.problems$.pipe(debounceTime(1000), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load(false));
  }

  load(fresh: boolean) {
    this.loading.set(true);
    const params = fresh ? {fresh: 'true'} : undefined;
    this.http.get<MapGraph>(`${environment.apiUrl}/map`, {params}).pipe(catchError(() => of(null))).subscribe(graph => {
      this.loading.set(false);
      this.failed.set(graph === null && this.graph() === null);
      if (!graph) return;
      this.graph.set(graph);
      if (!this.initialised) {
        this.initialised = true;
        this.folded.set(defaultFolded(this.trees()));
        requestAnimationFrame(() => {
          this.fit(READABLE_SCALE);
          this.showWanted();
        });
      }
    });
  }

  /** Unfolds the branch above the machine asked for, selects it and moves it into view. */
  private showWanted() {
    const id = this.wantedNode;
    const graph = this.graph();
    if (!id || !graph) return;
    this.wantedNode = null;
    const node = graph.nodes.find(candidate => candidate.id === id);
    if (!node) return;
    this.view.set('graph');
    this.onlyProblems.set(false);
    const above = ancestorsOf(graph, new Set([id]));
    this.folded.set(new Set([...this.folded()].filter(folded => !above.has(folded))));
    this.selectedId.set(id);
    const placed = this.layout().nodes.find(candidate => candidate.tree.node.id === id);
    if (placed) this.centerOn(placed);
  }

  updatedAt(): string {
    const graph = this.graph();
    return graph ? new Date(graph.generatedAt).toLocaleTimeString(widgetLocale(), {hour: '2-digit', minute: '2-digit', second: '2-digit'}) : '';
  }

  setOnlyProblems(only: boolean) {
    this.onlyProblems.set(only);
    requestAnimationFrame(() => this.fit(READABLE_SCALE));
  }

  /** Turns the tree between growing to the right and growing downwards, and shows the whole of it again. */
  setOrientation(orientation: MapOrientation) {
    if (orientation === this.orientation()) return;
    this.orientation.set(orientation);
    try {
      localStorage.setItem(ORIENTATION_KEY, orientation);
    } catch {
      // Private mode: the choice lasts until the page is closed.
    }
    requestAnimationFrame(() => this.fit(READABLE_SCALE));
  }

  /** The arrow on a card's fold button points to where its children are, or would be. */
  foldIcon(folded: boolean): string {
    if (this.orientation() === 'vertical') return folded ? 'pi-chevron-down' : 'pi-chevron-up';
    return folded ? 'pi-chevron-right' : 'pi-chevron-left';
  }

  // Folding

  toggleFold(id: string, event?: Event) {
    event?.stopPropagation();
    const next = new Set(this.folded());
    if (next.has(id)) next.delete(id); else next.add(id);
    this.folded.set(next);
  }

  unfoldAll() {
    this.folded.set(new Set());
    requestAnimationFrame(() => this.fit(READABLE_SCALE));
  }

  foldAll() {
    const next = new Set<string>();
    for (const tree of walk(this.trees())) {
      // Keeps the machines in view: only what runs inside guests is folded.
      if (tree.children.length && (tree.node.kind === 'VM' || tree.node.kind === 'LXC' || tree.node.kind === 'DOCKER_HOST' || tree.node.kind === 'HOST')) {
        next.add(tree.node.id);
      }
    }
    this.folded.set(next);
    requestAnimationFrame(() => this.fit(READABLE_SCALE));
  }

  // Search

  search(text: string) {
    this.query.set(text);
    const found = this.found();
    if (!found.size || !this.graph()) return;
    const above = ancestorsOf(this.graph()!, found);
    const next = new Set([...this.folded()].filter(id => !above.has(id)));
    this.folded.set(next);
  }

  /** Enter in the search box selects the first match and moves it into view. */
  showFirstMatch() {
    const first = this.layout().nodes.find(placed => this.found().has(placed.tree.node.id));
    if (!first) return;
    this.select(first.tree.node);
    this.centerOn(first);
  }

  // Selection

  select(node: MapNode) {
    this.selectedId.set(this.selectedId() === node.id ? null : node.id);
  }

  closeDetails() {
    this.selectedId.set(null);
  }

  // Moving and zooming

  private viewportSize(): {width: number; height: number} {
    const element = this.viewport()?.nativeElement;
    return {width: element?.clientWidth ?? 800, height: element?.clientHeight ?? 600};
  }

  /** Shows the whole map, or as much as fits at `minScale`, starting at the top left. */
  fit(minScale = MIN_SCALE) {
    const layout = this.layout();
    const {width, height} = this.viewportSize();
    const scale = Math.max(minScale, Math.min(1, width / layout.width, height / layout.height));
    this.scale.set(scale);
    this.offset.set({x: Math.max(0, (width - layout.width * scale) / 2), y: Math.max(0, (height - layout.height * scale) / 2)});
  }

  zoomBy(factor: number, at?: {x: number; y: number}) {
    const {width, height} = this.viewportSize();
    const point = at ?? {x: width / 2, y: height / 2};
    const old = this.scale();
    const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, old * factor));
    const offset = this.offset();
    // The point under the pointer stays where it is.
    this.offset.set({x: point.x - (point.x - offset.x) * scale / old, y: point.y - (point.y - offset.y) * scale / old});
    this.scale.set(scale);
  }

  centerOn(placed: PlacedNode) {
    const {width, height} = this.viewportSize();
    const scale = Math.max(this.scale(), 0.8);
    this.scale.set(scale);
    this.offset.set({x: width / 2 - (placed.x + NODE_WIDTH / 2) * scale, y: height / 2 - (placed.y + NODE_HEIGHT / 2) * scale});
  }

  onWheel(event: WheelEvent) {
    event.preventDefault();
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    this.zoomBy(event.deltaY < 0 ? 1.15 : 1 / 1.15, {x: event.clientX - box.left, y: event.clientY - box.top});
  }

  onPointerDown(event: PointerEvent) {
    if (event.button !== 0) return;
    const offset = this.offset();
    this.drag = {x: event.clientX, y: event.clientY, ox: offset.x, oy: offset.y, pointer: event.pointerId};
  }

  onPointerMove(event: PointerEvent) {
    if (!this.drag || event.pointerId !== this.drag.pointer) return;
    const dx = event.clientX - this.drag.x;
    const dy = event.clientY - this.drag.y;
    // Small movements are clicks, not drags.
    if (Math.abs(dx) + Math.abs(dy) < 4 && !(event.currentTarget as Element).hasPointerCapture(event.pointerId)) return;
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
    this.offset.set({x: this.drag.ox + dx, y: this.drag.oy + dy});
  }

  onPointerUp(event: PointerEvent) {
    const target = event.currentTarget as Element;
    if (target.hasPointerCapture(event.pointerId)) target.releasePointerCapture(event.pointerId);
    this.drag = null;
  }

  onKeyPan(event: KeyboardEvent) {
    const step = 60;
    const moves: Record<string, [number, number]> = {ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step]};
    if (event.key === '+' || event.key === '=') this.zoomBy(1.2);
    else if (event.key === '-') this.zoomBy(1 / 1.2);
    else if (moves[event.key] && event.target === event.currentTarget) {
      const [dx, dy] = moves[event.key];
      this.offset.set({x: this.offset().x + dx, y: this.offset().y + dy});
    } else return;
    event.preventDefault();
  }

  // Display helpers

  statusClass(status: string): string {
    return `status-${status.toLowerCase()}`;
  }

  iconFor(status: string): string {
    return STATUS_ICON[status as MapStatus] ?? STATUS_ICON.UNKNOWN;
  }

  kindIconFor(kind: string): string {
    return KIND_ICON[kind] ?? 'pi-circle';
  }

  subtitle(placed: PlacedNode): string {
    const node = placed.tree.node;
    return node.ips[0] ?? (node.kind === 'CONTAINER' ? String(node.facts['image'] ?? '') : '');
  }

  isFound(id: string): boolean {
    return this.found().has(id);
  }

  trackPlaced = (_: number, placed: PlacedNode) => placed.tree.node.id;
}
