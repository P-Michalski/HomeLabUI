import {Component, inject, input} from '@angular/core';
import {TranslatePipe} from '@ngx-translate/core';
import {CommandPaletteService} from '../../../core/services/command-palette/command-palette.service';

/** The search box in a toolbar: looks like an input and opens the command palette, which Ctrl+K opens too. */
@Component({
  selector: 'app-command-palette-trigger',
  standalone: true,
  imports: [TranslatePipe],
  template: `
    <button type="button" class="palette-trigger" [class.palette-trigger--compact]="compact()" (click)="palette.open()"
            aria-haspopup="dialog" [attr.aria-label]="'APP.PALETTE.OPEN' | translate" [attr.aria-keyshortcuts]="isMac ? 'Meta+K' : 'Control+K'"
            [title]="'APP.PALETTE.OPEN' | translate">
      <i class="pi pi-search" aria-hidden="true"></i>
      @if (!compact()) {
        <span class="palette-trigger__text">{{ 'APP.PALETTE.TRIGGER' | translate }}</span>
        <span class="palette-trigger__keys" aria-hidden="true"><kbd>{{ isMac ? '⌘' : 'Ctrl' }}</kbd><kbd>K</kbd></span>
      }
    </button>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

    .palette-trigger {
      display: flex;
      width: 100%;
      height: 2.25rem;
      align-items: center;
      gap: 0.5rem;
      padding: 0 0.5rem 0 0.75rem;
      border: 1px solid rgb(var(--hl-gray-200));
      border-radius: 0.5rem;
      background: rgb(var(--hl-gray-50));
      color: var(--p-text-muted-color);
      font: inherit;
      font-size: 0.85rem;
      cursor: text;
      transition: border-color 0.12s ease;

      &:hover {
        border-color: rgb(var(--hl-gray-300));
      }

      &:focus-visible {
        outline: 2px solid var(--p-primary-color);
        outline-offset: 1px;
      }
    }

    .palette-trigger--compact {
      width: 2.25rem;
      justify-content: center;
      padding: 0;
      cursor: pointer;
    }

    .palette-trigger__text {
      min-width: 0;
      flex: 1 1 auto;
      overflow: hidden;
      text-align: left;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .palette-trigger__keys {
      display: flex;
      flex: 0 0 auto;
      gap: 0.15rem;

      kbd {
        display: inline-flex;
        min-width: 1.3rem;
        height: 1.25rem;
        align-items: center;
        justify-content: center;
        padding: 0 0.3rem;
        border: 1px solid rgb(var(--hl-gray-200));
        border-radius: 0.3rem;
        background: rgb(var(--hl-card));
        font-family: inherit;
        font-size: 0.68rem;
      }
    }
  `,
})
export class CommandPaletteTriggerComponent {
  readonly palette = inject(CommandPaletteService);
  /** Only the magnifier, for narrow bars. */
  compact = input(false);
  readonly isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform ?? '');
}
