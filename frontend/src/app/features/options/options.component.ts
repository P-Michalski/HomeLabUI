import {Component, inject} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {ThemeService} from '../../core/services/theme.service';
import {ThemeAccent, ThemePreset, ThemeSurface} from '../../core/models/theme/theme.model';
import {APP_THEMES, AppTheme, AppThemeGroup, AppThemeId} from '../../core/models/theme/app-themes';
import {ButtonModule} from 'primeng/button';
import {CardModule} from 'primeng/card';
import {InputTextModule} from 'primeng/inputtext';
import {CheckboxModule} from 'primeng/checkbox';
import {ToggleSwitchModule} from 'primeng/toggleswitch';
import {SliderModule} from 'primeng/slider';

interface ThemePreview {
  page: string;
  card: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
}

import {TranslatePipe} from '@ngx-translate/core';
import {PwaSettingsComponent} from '../../shared/components/pwa/pwa-settings.component';
import {PwaInstallButtonComponent} from '../../shared/components/pwa/pwa-install-button.component';

@Component({
  selector: 'app-options',
  imports: [TranslatePipe, 
    CommonModule,
    FormsModule,
    ButtonModule,
    CardModule,
    InputTextModule,
    CheckboxModule,
    ToggleSwitchModule,
    SliderModule,
    PwaSettingsComponent,
    PwaInstallButtonComponent
  ],
  standalone: true,
  templateUrl: './options.component.html',
  styleUrl: './options.component.scss',
})
export class OptionsComponent {
  public themeService = inject(ThemeService);

  public groups: { id: AppThemeGroup; label: string }[] = [
    {id: 'light', label: 'APP.APPEARANCE.LIGHT'},
    {id: 'dark', label: 'APP.APPEARANCE.DARK'},
    {id: 'special', label: 'APP.APPEARANCE.SPECIAL'}
  ];

  public presets: ThemePreset[] = ['Aura', 'Lara', 'Nora', 'Material'];
  public accents: ThemeAccent[] = ['noir', 'emerald', 'green', 'lime', 'orange', 'amber', 'yellow', 'teal', 'cyan', 'sky', 'blue', 'indigo', 'violet', 'purple', 'fuchsia', 'pink', 'rose'];
  public surfaces: ThemeSurface[] = ['slate', 'gray', 'zinc', 'neutral', 'stone', 'soho', 'viva', 'ocean'];

  public testBool = true;
  public testValue = 50;

  private previews = new Map<AppThemeId, ThemePreview>(APP_THEMES.map(theme => [theme.id, this.buildPreview(theme)]));

  themesIn(group: AppThemeGroup): AppTheme[] {
    return APP_THEMES.filter(theme => theme.group === group);
  }

  isActive(id: AppThemeId | 'custom'): boolean {
    return this.themeService.config().theme === id;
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

  /** The same steps the app uses: page, card, border, text and accent, in the theme's own mode. */
  private buildPreview(theme: AppTheme): ThemePreview {
    const {surface: s, primary: p} = theme;
    return theme.mode === 'dark'
      ? {page: s['950'], card: s['900'], border: s['700'], text: s['100'], muted: s['600'], accent: p[theme.accentFill?.color ?? '400']}
      : {page: s['100'], card: s['0'], border: s['200'], text: s['800'], muted: s['300'], accent: p['500']};
  }
}
