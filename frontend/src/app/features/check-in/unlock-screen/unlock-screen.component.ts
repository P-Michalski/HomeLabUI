import {Component, computed, ElementRef, inject, input, OnDestroy, OnInit, output} from '@angular/core';
import {TranslatePipe} from '@ngx-translate/core';
import {Achievement} from '../dog/achievements';
import {CompanionConfig} from '../dog/companion';
import {RewardArtComponent} from '../reward-art.component';
import {LanguageService} from '../../../core/services/language.service';
import {rewardKind, rewardLabel} from '../rewards';

/**
 * The game-style unlock screen: the page dims, light rays turn behind the new reward, it pops in with sparks,
 * and the user can put it on straight away or close the screen.
 */
@Component({
  selector: 'app-unlock-screen',
  standalone: true,
  imports: [TranslatePipe, RewardArtComponent],
  templateUrl: './unlock-screen.component.html',
  styleUrl: './unlock-screen.component.scss',
})
export class UnlockScreenComponent implements OnInit, OnDestroy {
  achievement = input.required<Achievement>();
  dog = input.required<CompanionConfig>();
  /** How many unlocks are waiting, this one included. */
  remaining = input(1);
  equip = output<void>();
  dismiss = output<void>();
  skipAll = output<void>();

  private host = inject(ElementRef<HTMLElement>);
  private language = inject(LanguageService);
  readonly sparks = Array.from({length: 18}, (_, i) => ({
    angle: (i / 18) * 360 + (i % 3) * 7,
    distance: 120 + (i * 37) % 90,
    delay: 0.35 + (i % 6) * 0.04,
    color: ['#ffd23a', '#ff5d8f', '#4cc9f0', '#a3e635', '#f97316', '#8b5cf6'][i % 6],
  }));
  readonly rewards = computed(() => this.achievement().rewards.map(reward => ({
    reward, name: rewardLabel(reward, this.language.currentLanguage()), kind: rewardKind(reward),
  })));

  ngOnInit() {
    // Over everything on the page, whatever transforms the dashboard grid puts on the widget.
    document.body.appendChild(this.host.nativeElement);
  }

  ngOnDestroy() {
    this.host.nativeElement.remove();
  }

  onKey(event: KeyboardEvent) {
    if (event.key === 'Escape') this.dismiss.emit();
  }
}
