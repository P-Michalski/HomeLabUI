import {Component, inject} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {ThemeService} from '../../core/services/theme.service';
import {ThemeAccent, ThemePreset, ThemeSurface} from '../../core/models/theme/theme.model';
import {ButtonModule} from 'primeng/button';
import {CardModule} from 'primeng/card';
import {InputTextModule} from 'primeng/inputtext';
import {CheckboxModule} from 'primeng/checkbox';
import {ToggleSwitchModule} from 'primeng/toggleswitch';
import {SliderModule} from 'primeng/slider';

@Component({
  selector: 'app-options',
  imports: [
    CommonModule,
    FormsModule,
    ButtonModule,
    CardModule,
    InputTextModule,
    CheckboxModule,
    ToggleSwitchModule,
    SliderModule
  ],
  standalone: true,
  templateUrl: './options.component.html',
  styleUrl: './options.component.scss',
})
export class OptionsComponent {
  public themeService = inject(ThemeService);

  public presets: ThemePreset[] = ['Aura', 'Lara', 'Nora', 'Material'];
  public accents: ThemeAccent[] = ['noir', 'emerald', 'green', 'lime', 'orange', 'amber', 'yellow', 'teal', 'cyan', 'sky', 'blue', 'indigo', 'violet', 'purple', 'fuchsia', 'pink', 'rose'];
  public surfaces: ThemeSurface[] = ['slate', 'gray', 'zinc', 'neutral', 'stone', 'soho', 'viva', 'ocean'];

  public testBool = true;
  public testValue = 50;
}
