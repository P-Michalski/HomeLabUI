import {Component, computed, effect, ElementRef, HostListener, inject, signal, untracked, viewChild} from '@angular/core';
import {TranslatePipe} from '@ngx-translate/core';
import {CommandPaletteService} from '../../../core/services/command-palette/command-palette.service';
import {CommandGroup, CommandItem, searchItems} from '../../../core/services/command-palette/command-search';

export type PaletteScope = 'all' | CommandGroup;

/** The scopes in the order of the chips; Tab moves to the next one. */
export const PALETTE_SCOPES: {value: PaletteScope; label: string; icon: string}[] = [
  {value: 'all', label: 'APP.PALETTE.SCOPE_ALL', icon: 'pi-search'},
  {value: 'action', label: 'APP.PALETTE.SCOPE_ACTION', icon: 'pi-bolt'},
  {value: 'board', label: 'APP.PALETTE.SCOPE_BOARD', icon: 'pi-objects-column'},
  {value: 'widget', label: 'APP.PALETTE.SCOPE_WIDGET', icon: 'pi-th-large'},
  {value: 'integration', label: 'APP.PALETTE.SCOPE_INTEGRATION', icon: 'pi-link'},
  {value: 'machine', label: 'APP.PALETTE.SCOPE_MACHINE', icon: 'pi-server'},
  {value: 'page', label: 'APP.PALETTE.SCOPE_PAGE', icon: 'pi-compass'},
  {value: 'command', label: 'APP.PALETTE.SCOPE_COMMAND', icon: 'pi-cog'},
];

const GROUP_LABELS: Record<CommandGroup, string> = {
  action: 'APP.PALETTE.GROUP_ACTION',
  command: 'APP.PALETTE.GROUP_COMMAND',
  board: 'APP.PALETTE.GROUP_BOARD',
  widget: 'APP.PALETTE.GROUP_WIDGET',
  integration: 'APP.PALETTE.GROUP_INTEGRATION',
  machine: 'APP.PALETTE.GROUP_MACHINE',
  page: 'APP.PALETTE.GROUP_PAGE',
};

/** How many items each group shows while nothing is typed; typing searches all of them. */
const IDLE_LIMITS: Partial<Record<CommandGroup, number>> = {board: 8, command: 6, page: 20};

interface Section {
  label: string;
  items: CommandItem[];
}

/**
 * The command palette: Ctrl+K (⌘K on a Mac) anywhere in the app, or the search box in the toolbar. Type to find a
 * board, widget, integration, machine or page, or a quick action such as "restart jellyfin"; arrows move, Enter
 * runs, Tab changes what is searched, Esc closes. Actions that change something ask first.
 */
@Component({
  selector: 'app-command-palette',
  standalone: true,
  imports: [TranslatePipe],
  templateUrl: './command-palette.component.html',
  styleUrl: './command-palette.component.scss',
})
export class CommandPaletteComponent {
  readonly palette = inject(CommandPaletteService);
  private input = viewChild<ElementRef<HTMLInputElement>>('input');
  private list = viewChild<ElementRef<HTMLElement>>('list');

  readonly scopes = PALETTE_SCOPES;
  readonly groupLabels = GROUP_LABELS;
  readonly isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform ?? '');

  query = signal('');
  scope = signal<PaletteScope>('all');
  activeIndex = signal(0);
  /** The action waiting for Enter (or the button) to run. */
  confirming = signal<CommandItem | null>(null);
  busy = signal(false);
  result = signal<{ok: boolean; text: string} | null>(null);
  private returnFocus: HTMLElement | null = null;

  private readonly scoped = computed(() => {
    const scope = this.scope();
    const items = this.palette.items();
    return scope === 'all' ? items : items.filter(item => item.group === scope);
  });

  /** What is listed: the recent items and a few of each group while nothing is typed, else the best matches. */
  readonly sections = computed<Section[]>(() => {
    const query = this.query().trim();
    const items = this.scoped();
    if (query) {
      const found = searchItems(items, query, 60).map(entry => entry.item);
      return found.length ? [{label: '', items: found}] : [];
    }
    const sections: Section[] = [];
    const byId = new Map(items.map(item => [item.id, item]));
    const recent = this.palette.recentIds().map(id => byId.get(id)).filter((item): item is CommandItem => !!item);
    if (recent.length && this.scope() === 'all') sections.push({label: 'APP.PALETTE.RECENT', items: recent});
    const shown = new Set(recent.map(item => item.id));
    const order: CommandGroup[] = ['action', 'board', 'command', 'widget', 'integration', 'machine', 'page'];
    for (const group of order) {
      const limit = this.scope() === 'all' ? IDLE_LIMITS[group] ?? 5 : 200;
      const inGroup = items.filter(item => item.group === group && !shown.has(item.id)).slice(0, limit);
      if (inGroup.length) sections.push({label: GROUP_LABELS[group], items: inGroup});
    }
    return sections;
  });

  /** The listed items in one row, for the arrow keys. */
  readonly flat = computed(() => this.sections().flatMap(section => section.items));
  readonly activeItem = computed(() => this.flat()[this.activeIndex()] ?? null);

  constructor() {
    effect(() => {
      if (!this.palette.isOpen()) return;
      untracked(() => {
        this.returnFocus = document.activeElement as HTMLElement | null;
        this.reset();
      });
    });
    // The box takes the keys as soon as it is drawn, so what is typed right after Ctrl+K is not lost.
    effect(() => this.input()?.nativeElement.focus());
    // A new list starts at its first item.
    effect(() => {
      this.sections();
      untracked(() => this.activeIndex.set(0));
    });
  }

  @HostListener('document:keydown', ['$event'])
  onGlobalKey(event: KeyboardEvent) {
    if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.palette.toggle();
    }
  }

  private reset() {
    this.query.set('');
    this.scope.set('all');
    this.activeIndex.set(0);
    this.confirming.set(null);
    this.busy.set(false);
    this.result.set(null);
  }

  /** Closes the palette; focus goes back where it was, unless a command took the user somewhere else. */
  close(restoreFocus = true) {
    this.palette.close();
    this.confirming.set(null);
    const target = this.returnFocus;
    this.returnFocus = null;
    if (restoreFocus && target && document.contains(target)) setTimeout(() => target.focus());
  }

  onInput(value: string) {
    this.query.set(value);
    this.result.set(null);
  }

  setScope(scope: PaletteScope) {
    this.scope.set(scope);
    this.input()?.nativeElement.focus();
  }

  onKeydown(event: KeyboardEvent) {
    if (this.confirming()) {
      if (event.key === 'Enter') {
        event.preventDefault();
        void this.runConfirmed();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        this.confirming.set(null);
      }
      return;
    }
    const count = this.flat().length;
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        if (count) this.move((this.activeIndex() + 1) % count);
        break;
      case 'ArrowUp':
        event.preventDefault();
        if (count) this.move((this.activeIndex() - 1 + count) % count);
        break;
      case 'PageDown':
        event.preventDefault();
        if (count) this.move(Math.min(count - 1, this.activeIndex() + 8));
        break;
      case 'PageUp':
        event.preventDefault();
        if (count) this.move(Math.max(0, this.activeIndex() - 8));
        break;
      case 'Enter': {
        event.preventDefault();
        const item = this.activeItem();
        if (item) void this.choose(item);
        break;
      }
      case 'Tab': {
        event.preventDefault();
        const index = this.scopes.findIndex(scope => scope.value === this.scope());
        const step = event.shiftKey ? -1 : 1;
        this.scope.set(this.scopes[(index + step + this.scopes.length) % this.scopes.length].value);
        break;
      }
      case 'Escape':
        event.preventDefault();
        if (this.query()) this.onInput('');
        else this.close();
        break;
      case 'Backspace':
        // Backspace in an empty box goes back to searching everything.
        if (!this.query() && this.scope() !== 'all') this.scope.set('all');
        break;
    }
  }

  move(index: number) {
    this.activeIndex.set(index);
    setTimeout(() => this.list()?.nativeElement.querySelector(`[data-index="${index}"]`)?.scrollIntoView({block: 'nearest'}));
  }

  indexOf(item: CommandItem): number {
    return this.flat().indexOf(item);
  }

  async choose(item: CommandItem) {
    if (item.confirm) {
      this.result.set(null);
      this.confirming.set(item);
      return;
    }
    this.palette.remember(item);
    this.close(false);
    await item.run();
  }

  async runConfirmed() {
    const item = this.confirming();
    if (!item || this.busy()) return;
    this.busy.set(true);
    this.palette.remember(item);
    try {
      await item.run();
      this.busy.set(false);
      this.confirming.set(null);
      this.result.set({ok: true, text: item.label});
      this.palette.actionDone();
    } catch (error: any) {
      this.busy.set(false);
      this.confirming.set(null);
      this.result.set({ok: false, text: error?.error?.message ?? ''});
    }
    this.input()?.nativeElement.focus();
  }

  cancelConfirm() {
    this.confirming.set(null);
    this.input()?.nativeElement.focus();
  }
}
