import {ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked} from '@angular/core';
import {DatePipe} from '@angular/common';
import {TranslatePipe, TranslateService} from '@ngx-translate/core';
import {ButtonModule} from 'primeng/button';
import {TooltipModule} from 'primeng/tooltip';
import {
  DESIGN_FILE_FORMAT,
  readDesignFile,
  WidgetDesign,
  WidgetDesignFile,
  WidgetDesignService,
  WidgetDesignSummary
} from '../../../../core/services/integrations/widget-design.service';
import {CustomWidgetSettings} from '../../../../core/models/integrations/custom-widget.model';

/** A design to open in the studio: from the library (with its id when the user may change it) or from a file. */
export interface OpenedDesign {
  id: string | null;
  name: string;
  description: string | null;
  shared: boolean;
  size: {w: number; h: number};
  settings: CustomWidgetSettings;
}

/** Saves a design as a file others can import: the format is named, so an import can tell it from any JSON. */
export function downloadDesign(design: Omit<WidgetDesignFile, 'format' | 'version'>) {
  const file: WidgetDesignFile = {format: DESIGN_FILE_FORMAT, version: 1, ...design};
  const blob = new Blob([JSON.stringify(file, null, 2)], {type: 'application/json'});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${(design.name || 'widget').replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'widget'}.homelabui-widget.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Widget Studio's library: the user's drafts and the designs others shared on this HomeLabUI, to open, share, delete
 * or download as a file; and the import of such a file. Designs hold paths on an integration, never credentials.
 */
@Component({
  selector: 'app-studio-library',
  standalone: true,
  imports: [TranslatePipe, ButtonModule, TooltipModule, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-col gap-3" data-testid="library">
      <p class="m-0 text-[11px] leading-snug text-color-secondary">{{ 'APP.STUDIO.LIBRARY_HINT' | translate }}</p>
      <div class="flex flex-wrap gap-1.5">
        <p-button size="small" severity="secondary" [outlined]="true" icon="pi pi-file-import" [label]="'APP.STUDIO.IMPORT_FILE' | translate"
                  (onClick)="fileInput.click()" data-testid="import-file"/>
        <input #fileInput type="file" accept=".json,application/json" class="hidden" (change)="readFile($event)" data-testid="import-file-input"/>
        <p-button size="small" severity="secondary" [text]="true" icon="pi pi-refresh" [ariaLabel]="'APP.STUDIO.RELOAD' | translate"
                  [pTooltip]="'APP.STUDIO.RELOAD' | translate" (onClick)="load()"/>
      </div>
      @if (importError()) {
        <div class="rounded-md bg-red-50 p-2 text-[11px] text-red-700 dark:bg-red-950/40 dark:text-red-300" role="alert">{{ importError() }}</div>
      }

      <div class="studio-segment self-start" role="radiogroup">
        @for (tab of ['mine', 'shared']; track tab) {
          <button type="button" role="radio" [attr.aria-checked]="show() === tab" [class.studio-segment--on]="show() === tab"
                  (click)="show.set($any(tab))">{{ ('APP.STUDIO.LIBRARY_' + tab.toUpperCase()) | translate }}
            <span class="studio-count">{{ tab === 'mine' ? mine().length : shared().length }}</span></button>
        }
      </div>

      @if (loading()) {
        <div class="py-6 text-center text-xs text-color-secondary"><i class="pi pi-spin pi-spinner"></i></div>
      } @else if (error()) {
        <div class="rounded-md bg-red-50 p-2 text-[11px] text-red-700 dark:bg-red-950/40 dark:text-red-300" role="alert">{{ error() }}</div>
      } @else {
        @for (design of (show() === 'mine' ? mine() : shared()); track design.id) {
          <div class="studio-item" [class.studio-item--on]="design.id === currentId()" data-testid="library-item">
            <div class="flex items-center gap-1.5">
              <i class="pi text-xs" [class.pi-file-edit]="!design.shared" [class.pi-share-alt]="design.shared" [class.text-primary]="design.shared"></i>
              <span class="min-w-0 flex-1 truncate text-xs font-bold text-color" [title]="design.name">{{ design.name }}</span>
              <span class="studio-tag">{{ design.width }}×{{ design.height }}</span>
            </div>
            <span class="text-[11px] text-color-secondary">
              {{ 'APP.STUDIO.LIBRARY_META' | translate: {elements: design.elements, sources: design.sources} }} · {{ design.updatedAt | date: 'short' }}
              @if (!design.mine) {
                · {{ 'APP.STUDIO.BY' | translate: {name: design.ownerName} }}
              }
            </span>
            @if (design.description) {
              <span class="text-[11px] leading-snug text-color">{{ design.description }}</span>
            }
            <div class="flex flex-wrap items-center gap-1">
              <p-button size="small" icon="pi pi-folder-open" [label]="(design.mine ? 'APP.STUDIO.OPEN' : 'APP.STUDIO.OPEN_COPY') | translate"
                        (onClick)="openDesign(design)" [attr.data-testid]="'open-design-' + design.name"/>
              <button type="button" class="studio-mini-btn" (click)="download(design)" [attr.aria-label]="'APP.STUDIO.DOWNLOAD' | translate"
                      [pTooltip]="'APP.STUDIO.DOWNLOAD' | translate"><i class="pi pi-download"></i></button>
              @if (design.mine) {
                <button type="button" class="studio-mini-btn" (click)="toggleShare(design)" [class.studio-mini-btn--primary]="design.shared"
                        [attr.aria-label]="(design.shared ? 'APP.STUDIO.UNSHARE' : 'APP.STUDIO.SHARE') | translate"
                        [pTooltip]="(design.shared ? 'APP.STUDIO.UNSHARE' : 'APP.STUDIO.SHARE') | translate"><i class="pi pi-share-alt"></i></button>
                <button type="button" class="studio-mini-btn text-red-600" (click)="remove(design)" [attr.aria-label]="'APP.COMMON.DELETE' | translate"
                        [pTooltip]="'APP.COMMON.DELETE' | translate"><i class="pi pi-trash"></i></button>
              }
            </div>
          </div>
        } @empty {
          <div class="py-6 text-center text-xs text-color-secondary">{{ (show() === 'mine' ? 'APP.STUDIO.LIBRARY_EMPTY' : 'APP.STUDIO.LIBRARY_NO_SHARED') | translate }}</div>
        }
      }
    </div>
  `
})
export class StudioLibraryComponent {
  /** The design open in the studio, to mark it. */
  currentId = input<string | null>(null);
  /** Bumped by the studio after it saved a design, to read the list again. */
  version = input(0);
  open = output<OpenedDesign>();
  /** Something happened worth a short note (shared, deleted...). */
  notice = output<string>();

  private readonly designs = inject(WidgetDesignService);
  private readonly i18n = inject(TranslateService);

  readonly list = signal<WidgetDesignSummary[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly importError = signal<string | null>(null);
  readonly show = signal<'mine' | 'shared'>('mine');
  readonly mine = computed(() => this.list().filter(d => d.mine));
  readonly shared = computed(() => this.list().filter(d => !d.mine));

  constructor() {
    effect(() => {
      this.version();
      untracked(() => this.load());
    });
  }

  load() {
    this.loading.set(true);
    this.error.set(null);
    this.designs.list().subscribe({
      next: list => {
        this.list.set(list);
        this.loading.set(false);
      },
      error: err => {
        this.loading.set(false);
        this.error.set(err?.error?.message || this.i18n.instant('APP.STUDIO.LIBRARY_FAILED'));
      }
    });
  }

  openDesign(summary: WidgetDesignSummary) {
    this.designs.get(summary.id).subscribe({
      next: design => this.open.emit(this.toOpened(design, !design.mine)),
      error: err => this.error.set(err?.error?.message || this.i18n.instant('APP.STUDIO.LIBRARY_FAILED'))
    });
  }

  download(summary: WidgetDesignSummary) {
    this.designs.get(summary.id).subscribe(design =>
      downloadDesign({name: design.name, description: design.description, size: {w: design.width, h: design.height}, settings: design.settings}));
  }

  toggleShare(summary: WidgetDesignSummary) {
    this.designs.get(summary.id).subscribe(design => {
      const shared = !design.shared;
      this.designs.update(design.id, {
        name: design.name, description: design.description, shared, width: design.width, height: design.height, settings: design.settings
      }).subscribe({
        next: () => {
          this.list.update(list => list.map(d => (d.id === design.id ? {...d, shared} : d)));
          this.notice.emit(this.i18n.instant(shared ? 'APP.STUDIO.SHARED_NOW' : 'APP.STUDIO.UNSHARED_NOW', {name: design.name}));
        },
        error: err => this.error.set(err?.error?.message || this.i18n.instant('APP.STUDIO.LIBRARY_FAILED'))
      });
    });
  }

  remove(summary: WidgetDesignSummary) {
    if (!window.confirm(this.i18n.instant('APP.STUDIO.DELETE_DESIGN_CONFIRM', {name: summary.name}))) return;
    this.designs.delete(summary.id).subscribe({
      next: () => {
        this.list.update(list => list.filter(d => d.id !== summary.id));
        this.notice.emit(this.i18n.instant('APP.STUDIO.DELETED_DESIGN', {name: summary.name}));
      },
      error: err => this.error.set(err?.error?.message || this.i18n.instant('APP.STUDIO.LIBRARY_FAILED'))
    });
  }

  readFile(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > 1024 * 1024) {
      this.importError.set(this.i18n.instant('APP.STUDIO.IMPORT_TOO_LARGE'));
      return;
    }
    file.text().then(text => {
      const design = readDesignFile(text);
      if (!design) {
        this.importError.set(this.i18n.instant('APP.STUDIO.IMPORT_NOT_A_DESIGN'));
        return;
      }
      this.importError.set(null);
      this.open.emit({id: null, name: design.name, description: design.description ?? null, shared: false, size: design.size, settings: design.settings});
    });
  }

  private toOpened(design: WidgetDesign, copy: boolean): OpenedDesign {
    return {
      id: copy ? null : design.id,
      name: copy ? this.i18n.instant('APP.STUDIO.COPY_OF', {name: design.name}) : design.name,
      description: design.description,
      shared: copy ? false : design.shared,
      size: {w: design.width, h: design.height},
      settings: design.settings
    };
  }
}
