import {Component, computed, inject} from '@angular/core';
import {LanguageService} from '../../../core/services/language.service';
import {CommonModule} from '@angular/common';
import {ButtonModule} from 'primeng/button';
import {PopoverModule} from 'primeng/popover';
import {HapticDirective} from '../../directives/haptic.directive';
import {HapticsService} from '../../../core/services/haptics.service';

@Component({
  selector: 'app-language-picker',
  standalone: true,
  imports: [
    CommonModule,
    ButtonModule,
    PopoverModule,
    HapticDirective
  ],
  templateUrl: './language-picker.component.html',
  styleUrl: './language-picker.component.scss',
})
export class LanguagePickerComponent {
  languageService = inject(LanguageService);
  haptics = inject(HapticsService);

  currentFlagUrl = computed(() => {
    const currentCode = this.languageService.currentLanguage()
    return this.languageService.availableLanguages.find(lang => lang.code === currentCode)?.flagUrl || '🌐';
  });

  changeLang(code: string, popover: any) {
    this.languageService.setLanguage(code);
    this.haptics.selection();
    popover.hide();
  }
}
