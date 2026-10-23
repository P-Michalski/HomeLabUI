import {Injectable, signal} from '@angular/core';
import {WebHaptics, defaultPatterns} from 'web-haptics';

@Injectable({
  providedIn: 'root',
})
export class HapticsService {
  private haptics = new WebHaptics();

  public isEnabled = signal<boolean>(true);

  constructor() {
    this.initSettings();
  }

  private initSettings() {
    const savedSetting = localStorage.getItem('haptics_enabled');
    if (savedSetting !== null) {
      const isHapticsEnabled = JSON.parse(savedSetting);
      this.isEnabled.set(isHapticsEnabled);
      this.haptics.setDebug(isHapticsEnabled);
    } else {
      this.setHapticsState(true);
    }
  }

  public toggleHaptics() {
    this.setHapticsState(!this.isEnabled());
  }

  public setHapticsState(state: boolean) {
    this.isEnabled.set(state);
    this.haptics.setDebug(state);
    localStorage.setItem('haptics_enabled', JSON.stringify(state));
  }

  private triggerHaptics(pattern?: any) {
    if (!this.isEnabled()) return;

    if (pattern) {
      this.haptics.trigger(pattern);
    } else {
      this.haptics.trigger();
    }
  }

  lightImpact() {
    this.triggerHaptics(defaultPatterns.light);
  }

  mediumImpact() {
    this.triggerHaptics(); // medium impact
  }

  heavyImpact() {
    this.triggerHaptics(defaultPatterns.heavy);
  }

  success() {
    this.triggerHaptics(defaultPatterns.success);
  }

  error() {
    this.triggerHaptics(defaultPatterns.error);
  }

  warning() {
    this.triggerHaptics(defaultPatterns.warning);
  }

  soft() {
    this.triggerHaptics(defaultPatterns.soft);
  }

  rigid() {
    this.triggerHaptics(defaultPatterns.rigid);
  }

  selection() {
    this.triggerHaptics(defaultPatterns.selection);
  }

  nudge() {
    this.triggerHaptics(defaultPatterns.nudge);
  }

  buzz() {
    this.triggerHaptics(defaultPatterns.buzz);
  }
}
