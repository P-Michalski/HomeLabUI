import {Component, computed, inject, signal} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {TranslatePipe} from '@ngx-translate/core';
import {ButtonModule} from 'primeng/button';
import {InputTextModule} from 'primeng/inputtext';
import {SliderModule} from 'primeng/slider';
import {ToggleSwitchModule} from 'primeng/toggleswitch';
import {PwaSettingsComponent} from '../../shared/components/pwa/pwa-settings.component';
import {PwaInstallButtonComponent} from '../../shared/components/pwa/pwa-install-button.component';
import {ThemeService} from '../../core/services/theme.service';
import {CustomTheme, ThemeMode, ThemePreset} from '../../core/models/theme/theme.model';
import {AppTheme, AppThemeCategory, THEME_CATEGORIES, themesIn} from '../../core/models/theme/app-themes';
import {UI_STYLES, UiStyleId} from '../../core/models/theme/ui-styles';
import {AppBackground, BackgroundGroup, backgroundKey, BACKGROUNDS, findBackground} from '../../core/models/theme/backgrounds';
import {isHexColor, normalizeHex, suggestedSurfaces} from '../../core/models/theme/color-utils';

interface ThemePreview {
  page: string;
  card: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  /** Styles of the background layer, or null for a plain page. */
  background: Record<string, string> | null;
}

type ColorKey = 'accent' | 'page' | 'card' | 'text' | 'tint';

const OPEN_KEY = 'appearance-open-categories';

@Component({
  selector: 'app-options',
  imports: [TranslatePipe, FormsModule, ButtonModule, InputTextModule, SliderModule, ToggleSwitchModule, PwaSettingsComponent,
    PwaInstallButtonComponent],
  standalone: true,
  templateUrl: './options.component.html',
})
export class OptionsComponent {
  public themeService = inject(ThemeService);

  readonly categories = THEME_CATEGORIES.map(id => ({id, themes: themesIn(id)}));
  readonly presets: ThemePreset[] = ['Aura', 'Lara', 'Nora', 'Material'];
  readonly styles = UI_STYLES;
  readonly colorKeys: ColorKey[] = ['accent', 'page', 'card', 'text', 'tint'];
  readonly backgroundGroups: { id: BackgroundGroup; items: AppBackground[] }[] =
    (['shapes', 'dogs', 'colour'] as BackgroundGroup[]).map(id => ({id, items: BACKGROUNDS.filter(b => b.group === id)}));

  readonly custom = computed(() => this.themeService.config().custom);
  readonly customActive = computed(() => this.themeService.config().theme === 'custom');
  readonly selectedBackground = computed(() => findBackground(this.custom().background));

  /** Categories shown open. The one holding the active theme starts open; the choice is remembered. */
  readonly open = signal<Set<AppThemeCategory>>(this.initialOpen());

  private previews = new Map<string, ThemePreview>(
    this.categories.flatMap(c => c.themes).map(theme => [theme.id, this.buildPreview(theme)]));

  readonly backgroundKey = backgroundKey;

  isOpen(category: AppThemeCategory): boolean {
    return this.open().has(category);
  }

  toggleCategory(category: AppThemeCategory) {
    const next = new Set(this.open());
    if (!next.delete(category)) next.add(category);
    this.open.set(next);
    try {
      localStorage.setItem(OPEN_KEY, JSON.stringify([...next]));
    } catch {
      // Not remembered; the page still works.
    }
  }

  isActive(id: string): boolean {
    return this.themeService.config().theme === id;
  }

  hasActive(themes: AppTheme[]): boolean {
    return themes.some(theme => this.isActive(theme.id));
  }

  preview(theme: AppTheme): ThemePreview {
    return this.previews.get(theme.id)!;
  }

  previewFont(theme: AppTheme): string | null {
    if (theme.id === 'terminal') return 'ui-monospace, Consolas, monospace';
    if (theme.id === 'newsprint') return 'Georgia, serif';
    if (theme.id === 'bauhaus') return "Futura, 'Century Gothic', 'Trebuchet MS', sans-serif";
    return null;
  }

  // ---- custom theme

  setMode(mode: ThemeMode) {
    this.themeService.setMode(mode);
  }

  setColor(key: ColorKey, value: string) {
    if (!isHexColor(value)) return;
    const changes: Partial<CustomTheme> = {[key]: value};
    // A pattern that followed the accent keeps following it.
    if (key === 'accent' && this.custom().patternColor === this.custom().accent) changes.patternColor = value;
    this.themeService.updateCustom(changes);
  }

  /** The hex field: accepts "abc", "#abc" or "#aabbcc"; anything else puts the current colour back. */
  setHex(key: ColorKey | 'patternColor', input: HTMLInputElement) {
    const raw = input.value.trim();
    const value = raw.startsWith('#') ? raw : `#${raw}`;
    if (!isHexColor(value)) {
      input.value = this.custom()[key];
      return;
    }
    const hex = normalizeHex(value, this.custom()[key]);
    input.value = hex;
    if (key === 'patternColor') this.themeService.updateCustom({patternColor: hex});
    else this.setColor(key, hex);
  }

  suggestFromTint() {
    const custom = this.custom();
    this.themeService.updateCustom(suggestedSurfaces(custom.tint, custom.mode));
  }

  setPreset(preset: ThemePreset) {
    this.themeService.setPreset(preset);
  }

  setStyle(style: UiStyleId) {
    this.themeService.updateCustom({style});
  }

  setBackground(background: AppBackground | null) {
    const key = background ? backgroundKey(background) : null;
    const changes: Partial<CustomTheme> = {background: key};
    // Opaque images look like themselves at full strength; patterns start faint.
    const previous = this.selectedBackground();
    if (background && previous?.kind !== background.kind) changes.patternOpacity = background.kind === 'pattern' ? 12 : 100;
    this.themeService.updateCustom(changes);
  }

  update(changes: Partial<CustomTheme>) {
    this.themeService.updateCustom(changes);
  }

  /** The thumbnail of a background, drawn the way the app draws it, on the custom page colour. */
  thumbnail(background: AppBackground): Record<string, string> {
    const size = `${Math.round(background.size * 0.45)}px auto`;
    const url = `url("${background.file}")`;
    if (background.kind === 'image') return {'background-image': url, 'background-size': size};
    return {
      'background-color': this.custom().patternColor,
      'mask-image': url, '-webkit-mask-image': url,
      'mask-size': size, '-webkit-mask-size': size
    };
  }

  private initialOpen(): Set<AppThemeCategory> {
    try {
      const saved = JSON.parse(localStorage.getItem(OPEN_KEY) ?? 'null');
      if (Array.isArray(saved)) return new Set(saved.filter(c => THEME_CATEGORIES.includes(c)));
    } catch {
      // Fall through to the default.
    }
    const active = this.categories.find(c => c.themes.some(t => t.id === this.themeService.config().theme));
    return new Set([active?.id ?? 'light']);
  }

  /** The same steps the app uses: page, card, border, text and accent, in the theme's own mode. */
  private buildPreview(theme: AppTheme): ThemePreview {
    const {surface: s, primary: p} = theme;
    const colors = theme.mode === 'dark'
      ? {page: s['950'], card: s['900'], border: s['700'], text: theme.text ?? s['100'], muted: s['600'], accent: p[theme.accentFill?.color ?? '400']}
      : {page: s['100'], card: s['0'], border: s['200'], text: theme.text ?? s['800'], muted: s['300'], accent: p[theme.accentFill?.color ?? '500']};
    const bg = findBackground(theme.background?.key);
    let background: Record<string, string> | null = null;
    if (bg) {
      const url = `url("${bg.file}")`;
      const size = `${Math.round(bg.size * 0.4 * (theme.background?.scale ?? 100) / 100)}px auto`;
      const opacity = String((theme.background?.opacity ?? (bg.kind === 'pattern' ? 12 : 100)) / 100);
      background = bg.kind === 'image'
        ? {'background-image': url, 'background-size': size, opacity}
        : {'background-color': theme.background?.color ?? colors.accent, 'mask-image': url, '-webkit-mask-image': url,
          'mask-size': size, '-webkit-mask-size': size, opacity};
    }
    return {...colors, background};
  }
}
