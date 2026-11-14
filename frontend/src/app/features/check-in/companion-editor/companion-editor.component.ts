import {Component, computed, effect, inject, input, model, output, signal, untracked} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {TranslatePipe, TranslateService} from '@ngx-translate/core';
import {DialogModule} from 'primeng/dialog';
import {ButtonModule} from 'primeng/button';
import {SelectModule} from 'primeng/select';
import {InputTextModule} from 'primeng/inputtext';
import {TooltipModule} from 'primeng/tooltip';
import {
  COLLAR_COLORS, CompanionConfig, CompanionLook, defaultCompanion, LOOK_SLIDERS, resolveDog
} from '../dog/companion';
import {
  Breed, BREEDS, COAT_TYPES, EAR_STYLES, findBreed, labelIn, MARKINGS, MarkingId, TAIL_STYLES
} from '../dog/breeds';
import {Toy, TOYS, ToyId} from '../dog/toys';
import {DogStageComponent} from '../dog-stage.component';
import {ToySvgPipe} from '../toy-svg.pipe';
import {LanguageService} from '../../../core/services/language.service';

type Tab = 'breed' | 'look' | 'colors' | 'toy';

/**
 * Picks and dresses up the check-in dog: a breed and one of its coats as a start, then ears, tail, fur,
 * proportions, colours, markings, collar and toy, with a live preview of every change.
 */
@Component({
  selector: 'app-companion-editor',
  standalone: true,
  imports: [FormsModule, TranslatePipe, DialogModule, ButtonModule, SelectModule, InputTextModule, TooltipModule,
    DogStageComponent, ToySvgPipe],
  templateUrl: './companion-editor.component.html',
  styleUrl: './companion-editor.component.scss',
})
export class CompanionEditorComponent {
  visible = model(false);
  config = input.required<CompanionConfig>();
  save = output<CompanionConfig>();

  private i18n = inject(TranslateService);
  private language = inject(LanguageService);

  readonly draft = signal<CompanionConfig>(defaultCompanion());
  readonly tab = signal<Tab>('breed');
  readonly breeds = BREEDS;
  readonly toys = TOYS;
  readonly sliders = LOOK_SLIDERS;
  readonly markings = MARKINGS;
  readonly collarColors = COLLAR_COLORS;
  readonly tabs: Tab[] = ['breed', 'look', 'colors', 'toy'];

  readonly breed = computed(() => findBreed(this.draft().breed));
  /** The dog as drawn, so pickers can show the colours in use. */
  readonly resolved = computed(() => resolveDog(this.draft()));
  readonly breedThumbs = computed(() => BREEDS.map(breed => ({
    breed,
    config: {...defaultCompanion(), breed: breed.id, coat: breed.coats[0].id, collar: this.draft().collar} as CompanionConfig,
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
          this.tab.set('breed');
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
    return (this.draft().look[key] as number | undefined) ?? 1;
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
    this.update({toy: toy.id as ToyId});
  }

  resetLook() {
    this.update({look: {}, colors: {}});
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
    this.update({breed: breed.id, coat: pick(breed.coats).id, look, colors: {}, toy: pick(TOYS).id as ToyId,
      collar: Math.random() < 0.15 ? null : pick(COLLAR_COLORS)});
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
