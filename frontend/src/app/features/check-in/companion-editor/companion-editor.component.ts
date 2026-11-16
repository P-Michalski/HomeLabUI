import {Component, computed, effect, inject, input, model, output, signal, untracked} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {TranslatePipe, TranslateService} from '@ngx-translate/core';
import {DialogModule} from 'primeng/dialog';
import {ButtonModule} from 'primeng/button';
import {SelectModule} from 'primeng/select';
import {InputTextModule} from 'primeng/inputtext';
import {TooltipModule} from 'primeng/tooltip';
import {
  ABSOLUTE_LOOKS, COLLAR_COLORS, CompanionConfig, CompanionLook, defaultCompanion, LOOK_SLIDERS, NECKWEAR_STYLES,
  NeckwearStyle, resolveDog
} from '../dog/companion';
import {
  Breed, BREEDS, COAT_TYPES, CoatPattern, EAR_STYLES, findBreed, labelIn, MARKINGS, MarkingId, PATTERN_TYPES, PatternType,
  SIZED_MARKINGS, TAIL_STYLES
} from '../dog/breeds';
import {Toy, TOYS, ToyId} from '../dog/toys';
import {Accessory, ACCESSORIES, GearSlot} from '../dog/accessories';
import {Achievement, achievementFor, progressOf, Reward} from '../dog/achievements';
import {rewardLabel} from '../rewards';
import {CheckInStore} from '../check-in.service';
import {RewardArtComponent} from '../reward-art.component';
import {DOG_STYLES, DogStyleId} from '../dog/styles';
import {DogStageComponent} from '../dog-stage.component';
import {SHOWCASE} from '../dog/dog-actor';
import {ToySvgPipe} from '../toy-svg.pipe';
import {LanguageService} from '../../../core/services/language.service';

type Tab = 'style' | 'breed' | 'look' | 'colors' | 'pattern' | 'gear' | 'toy' | 'achievements';

/**
 * Picks and dresses up the check-in dog: a breed and one of its coats as a start, then ears, tail, fur,
 * proportions, colours, markings, collar and toy, with a live preview of every change.
 */
@Component({
  selector: 'app-companion-editor',
  standalone: true,
  imports: [FormsModule, TranslatePipe, DialogModule, ButtonModule, SelectModule, InputTextModule, TooltipModule,
    DogStageComponent, ToySvgPipe, RewardArtComponent],
  templateUrl: './companion-editor.component.html',
  styleUrl: './companion-editor.component.scss',
})
export class CompanionEditorComponent {
  visible = model(false);
  config = input.required<CompanionConfig>();
  save = output<CompanionConfig>();

  private i18n = inject(TranslateService);
  private language = inject(LanguageService);
  private store = inject(CheckInStore);
  readonly unlocked = this.store.unlocked;
  readonly progress = this.store.progress;
  readonly achievements = this.store.achievements;
  readonly patternTypes = PATTERN_TYPES;
  readonly neckwearStyles = NECKWEAR_STYLES;
  readonly sizedMarkings = new Set<MarkingId>(SIZED_MARKINGS);
  readonly gearSlots: {slot: GearSlot; items: Accessory[]}[] = (['head', 'eyes', 'neck'] as GearSlot[])
    .map(slot => ({slot, items: ACCESSORIES.filter(item => item.slot === slot)}));

  readonly draft = signal<CompanionConfig>(defaultCompanion());
  readonly tab = signal<Tab>('breed');
  /** The preview: the animations it can show, the one playing, the views to jump to and whether it turns by itself. */
  readonly animations = SHOWCASE.map(item => item.id);
  readonly playing = signal<string | null>(null);
  readonly rotating = signal(false);
  readonly views = [
    {id: 'SIDE', angle: -0.3},
    {id: 'QUARTER', angle: 0.55},
    {id: 'FRONT', angle: Math.PI / 2 - 0.3},
    {id: 'BACK', angle: Math.PI * 1.5 - 0.3},
  ];
  readonly breeds = BREEDS;
  readonly toys = TOYS;
  readonly sliders = LOOK_SLIDERS;
  readonly markings = MARKINGS;
  readonly collarColors = COLLAR_COLORS;
  readonly tabs: Tab[] = ['style', 'breed', 'look', 'colors', 'pattern', 'gear', 'toy', 'achievements'];

  readonly breed = computed(() => findBreed(this.draft().breed));
  readonly styles = DOG_STYLES;
  readonly styleThumbs = computed(() => DOG_STYLES.map(style => ({style, config: {...this.draft(), style: style.id} as CompanionConfig})));
  readonly currentStyle = computed(() => this.draft().style ?? 'sticker');
  /** The dog as drawn, so pickers can show the colours in use. */
  readonly resolved = computed(() => resolveDog(this.draft()));
  /** Every breed as it would look in the style now chosen. */
  readonly breedThumbs = computed(() => BREEDS.map(breed => ({
    breed,
    config: {
      ...defaultCompanion(), breed: breed.id, coat: breed.coats[0].id, collar: this.draft().collar, neckwear: this.draft().neckwear,
      style: this.currentStyle(),
    } as CompanionConfig,
  })));
  readonly coatThumbs = computed(() => this.breed().coats.map(coat => ({
    coat,
    config: {...this.draft(), coat: coat.id, colors: {}} as CompanionConfig,
  })));

  readonly earOptions = computed(() => this.styleOptions(EAR_STYLES, 'EARS', this.breed().shape.ears));
  readonly tailOptions = computed(() => this.styleOptions(TAIL_STYLES, 'TAILS', this.breed().shape.tail));
  readonly coatOptions = computed(() => this.styleOptions(COAT_TYPES, 'COATS', this.breed().shape.coat));

  constructor() {
    // Every opening starts from the saved dog.
    effect(() => {
      if (this.visible()) {
        const saved = untracked(() => this.config());
        untracked(() => {
          this.draft.set(structuredClone(saved));
          this.tab.set('style');
          this.rotating.set(false);
        });
      }
    });
  }

  label(item: {label: {en: string; pl: string}}): string {
    return labelIn(item.label, this.language.currentLanguage());
  }

  private styleOptions(values: readonly string[], group: string, breedDefault: string) {
    this.language.currentLanguage();
    const name = (value: string) => this.i18n.instant(`APP.CHECK_IN.EDITOR.${group}.${value.toUpperCase()}`);
    return [
      {label: `${this.i18n.instant('APP.CHECK_IN.EDITOR.BREED_DEFAULT')} (${name(breedDefault)})`, value: null},
      ...values.map(value => ({label: name(value), value})),
    ];
  }

  update(changes: Partial<CompanionConfig>) {
    this.draft.update(config => ({...config, ...changes}));
  }

  chooseBreed(breed: Breed) {
    // A new breed starts from its own build and first coat; the name, collar and toy stay.
    this.update({breed: breed.id, coat: breed.coats[0].id, look: {}, colors: {}});
  }

  chooseStyle(style: DogStyleId) {
    this.update({style});
  }

  chooseCoat(coat: string) {
    this.update({coat, colors: {}});
  }

  setLook<K extends keyof CompanionLook>(key: K, value: CompanionLook[K] | null) {
    const look = {...this.draft().look};
    if (value === null || value === undefined) delete look[key];
    else look[key] = value;
    this.update({look});
  }

  lookValue(key: keyof CompanionLook): number {
    const value = this.draft().look[key] as number | undefined;
    if (value !== undefined) return value;
    if (ABSOLUTE_LOOKS.has(key)) return (this.breed().shape[key as 'beard' | 'brows'] as number | undefined) ?? 0;
    return 1;
  }

  /* ---------- markings and pattern ---------- */

  markingSize(marking: MarkingId): number {
    return this.draft().colors.markingSizes?.[marking] ?? 1;
  }

  setMarkingSize(marking: MarkingId, size: number) {
    const colors = this.draft().colors;
    this.update({colors: {...colors, markingSizes: {...(colors.markingSizes ?? {}), [marking]: size}}});
  }

  readonly pattern = computed(() => this.resolved().pattern);

  setPatternType(type: PatternType | null) {
    const colors = this.draft().colors;
    if (type === null) {
      this.update({colors: {...colors, pattern: null}});
      return;
    }
    const current = this.pattern();
    const fallback: Record<PatternType, string> = {
      dots: '#1f1d1d', patches: '#3a2a20', merle: '#2b2b30', brindle: '#2a1f19', ticked: '#3a2a20', tabby: '#5a3a1e', sable: '#2a1f19',
    };
    this.update({colors: {...colors, pattern: {type, color: current?.color ?? fallback[type], density: current?.density ?? 1, size: current?.size ?? 1}}});
  }

  setPattern(changes: Partial<CoatPattern>) {
    const current = this.pattern();
    if (!current) return;
    this.update({colors: {...this.draft().colors, pattern: {...current, ...changes}}});
  }

  /* ---------- gear ---------- */

  readonly neckwear = computed<NeckwearStyle>(() => this.resolved().neckwear);

  setNeckwear(style: NeckwearStyle) {
    this.update({neckwear: style, collar: style === 'none' ? this.draft().collar : this.draft().collar ?? COLLAR_COLORS[0]});
  }

  isUnlocked(id: string): boolean {
    return this.unlocked().has(id);
  }

  toggleGear(item: Accessory) {
    if (!this.isUnlocked(item.id)) return;
    const gear = {...(this.draft().gear ?? {})};
    if (gear[item.slot] === item.id) delete gear[item.slot];
    else gear[item.slot] = item.id;
    this.update({gear});
  }

  requirement(rewardId: string): string {
    const achievement = achievementFor(rewardId);
    return achievement ? this.goal(achievement) : '';
  }

  goal(achievement: Achievement): string {
    return this.i18n.instant(achievement.kind === 'total' ? 'APP.CHECK_IN.ACHIEVEMENT.TOTAL' : 'APP.CHECK_IN.ACHIEVEMENT.STREAK',
      {count: achievement.threshold});
  }

  achievementProgress(achievement: Achievement): number {
    return Math.min(1, progressOf(achievement, this.progress()) / achievement.threshold);
  }

  rewardOf(item: Accessory): Reward {
    return {type: 'accessory', id: item.id};
  }

  rewardNames(achievement: Achievement): string {
    return achievement.rewards.map(reward => rewardLabel(reward, this.language.currentLanguage())).join(' + ');
  }

  toyAvailable(toy: Toy): boolean {
    return !toy.mesh || this.isUnlocked(toy.id);
  }

  setColor(key: 'base' | 'nose' | 'eye', value: string) {
    this.update({colors: {...this.draft().colors, [key]: value}});
  }

  markingColor(marking: MarkingId): string | undefined {
    return this.resolved().colors.markings[marking];
  }

  toggleMarking(marking: MarkingId, on: boolean) {
    const fallback: Partial<Record<MarkingId, string>> = {
      saddle: '#2b2420', mask: '#2b2420', spots: '#2b2420', ears: '#5a3a24', brows: '#c1793b',
    };
    this.setMarking(marking, on ? fallback[marking] ?? '#fbf7ef' : null);
  }

  setMarking(marking: MarkingId, color: string | null) {
    const colors = this.draft().colors;
    this.update({colors: {...colors, markings: {...(colors.markings ?? {}), [marking]: color}}});
  }

  setCollar(color: string | null) {
    this.update({collar: color});
  }

  chooseToy(toy: Toy) {
    if (!this.toyAvailable(toy)) return;
    this.update({toy: toy.id as ToyId});
  }

  resetLook() {
    this.update({look: {}, colors: {}, neckwear: undefined});
  }

  randomize() {
    const pick = <T>(items: readonly T[]) => items[Math.floor(Math.random() * items.length)];
    const breed = pick(BREEDS);
    const look: CompanionLook = {};
    for (const slider of LOOK_SLIDERS) {
      if (Math.random() < 0.35) {
        (look as Record<string, number>)[slider.key] = +(slider.min + Math.random() * (slider.max - slider.min)).toFixed(2);
      }
    }
    if (Math.random() < 0.2) look.ears = pick(EAR_STYLES);
    if (Math.random() < 0.2) look.tail = pick(TAIL_STYLES);
    const colors: CompanionConfig['colors'] = Math.random() < 0.3
      ? {pattern: {type: pick(PATTERN_TYPES), color: pick(['#1f1d1d', '#3a2a20', '#5a3a1e', '#7a4a20']), density: 1, size: 1}}
      : {};
    const toys = TOYS.filter(toy => this.toyAvailable(toy));
    const gear: CompanionConfig['gear'] = {};
    for (const {slot, items} of this.gearSlots) {
      const owned = items.filter(item => this.isUnlocked(item.id));
      if (owned.length && Math.random() < 0.5) gear[slot] = pick(owned).id;
    }
    this.update({breed: breed.id, coat: pick(breed.coats).id, look, colors, toy: pick(toys).id as ToyId, gear,
      neckwear: pick(NECKWEAR_STYLES), collar: pick(COLLAR_COLORS)});
  }

  setName(name: string) {
    this.update({name: name.slice(0, 24)});
  }

  confirm() {
    const draft = this.draft();
    this.save.emit({...draft, name: draft.name.trim() || defaultCompanion().name});
    this.visible.set(false);
  }

  sliderPercent(key: keyof CompanionLook, min: number, max: number): number {
    return Math.round((this.lookValue(key) - min) / (max - min) * 100);
  }
}
