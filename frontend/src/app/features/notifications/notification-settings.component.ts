import {Component, computed, inject, OnInit, signal} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {TranslatePipe} from '@ngx-translate/core';
import {ButtonModule} from 'primeng/button';
import {SelectButtonModule} from 'primeng/selectbutton';
import {ToggleSwitchModule} from 'primeng/toggleswitch';
import {
  CHANNEL_FIELDS,
  ChannelType,
  NotificationChannel,
  NotificationSettings,
  NotificationsService,
} from '../../core/services/notifications/notifications.service';
import {widgetLocale} from '../../core/i18n/widget-text';
import {AuthService} from '../../core/services/auth/auth.service';
import {LanguageService} from '../../core/services/language.service';

interface Draft {
  id: string | null;
  name: string;
  type: ChannelType;
  target: string;
  secret: string;
  secretSet: boolean;
  enabled: boolean;
}

const TYPES: ChannelType[] = ['NTFY', 'DISCORD', 'TELEGRAM', 'GOTIFY', 'WEBHOOK', 'EMAIL'];
/** The server sends notifications from inside the network, so only administrators may use any address. */
const USER_TYPES: ChannelType[] = ['NTFY', 'DISCORD', 'TELEGRAM', 'EMAIL'];

/**
 * Where and when problems are sent: the rules (how severe, how long it must last, whether the end is sent)
 * and the channels, each with a test button. Tokens and webhook URLs can be replaced but are never shown.
 */
@Component({
  selector: 'app-notification-settings',
  standalone: true,
  imports: [FormsModule, TranslatePipe, ButtonModule, SelectButtonModule, ToggleSwitchModule],
  templateUrl: './notification-settings.component.html',
})
export class NotificationSettingsComponent implements OnInit {
  private service = inject(NotificationsService);
  private auth = inject(AuthService);

  readonly isAdmin = computed(() => this.auth.currentUser()?.role === 'ADMIN');
  readonly types = computed(() => this.isAdmin() ? TYPES : USER_TYPES);
  readonly fields = CHANNEL_FIELDS;
  settings = signal<NotificationSettings | null>(null);
  channels = signal<NotificationChannel[] | null>(null);
  draft = signal<Draft | null>(null);
  saving = signal(false);
  formError = signal<string | null>(null);
  testing = signal<string | null>(null);
  testResult = signal<{id: string; ok: boolean; message?: string} | null>(null);
  confirmingDelete = signal<string | null>(null);
  settingsSaved = signal(false);

  /** "Like the account", then every language of the app under its own name. */
  languageOptions: {value: string | null; label: string; translated: boolean}[] = [
    {value: null, label: 'APP.NOTIFY.LANGUAGE_ACCOUNT', translated: true},
    ...inject(LanguageService).availableLanguages.map(language => ({value: language.code, label: language.name, translated: false})),
  ];

  severityOptions = [
    {value: 'bad', key: 'APP.NOTIFY.ONLY_ERRORS'},
    {value: 'warning', key: 'APP.NOTIFY.ERRORS_AND_WARNINGS'},
  ];

  draftFields = computed(() => {
    const draft = this.draft();
    return draft ? CHANNEL_FIELDS[draft.type] : null;
  });

  ngOnInit() {
    this.service.settings().subscribe(settings => this.settings.set(settings));
    this.loadChannels();
  }

  loadChannels() {
    this.service.channels().subscribe(channels => this.channels.set(channels));
  }

  updateSettings(change: Partial<NotificationSettings>) {
    const current = this.settings();
    if (!current) return;
    const next = {...current, ...change};
    next.delayMinutes = Math.min(1440, Math.max(0, Math.round(Number(next.delayMinutes) || 0)));
    this.settings.set(next);
    this.settingsSaved.set(false);
    this.service.saveSettings(next).subscribe(saved => {
      this.settings.set(saved);
      this.settingsSaved.set(true);
    });
  }

  add() {
    this.formError.set(null);
    this.draft.set({id: null, name: '', type: 'NTFY', target: '', secret: '', secretSet: false, enabled: true});
  }

  edit(channel: NotificationChannel) {
    this.formError.set(null);
    this.draft.set({id: channel.id, name: channel.name, type: channel.type, target: channel.target ?? '', secret: '',
      secretSet: channel.secretSet, enabled: channel.enabled});
  }

  setDraft(change: Partial<Draft>) {
    const draft = this.draft();
    if (!draft) return;
    // Switching the type of a saved channel drops its secret on the server, so it must be entered again.
    const typeChanged = change.type && change.type !== draft.type;
    this.draft.set({...draft, ...change, ...(typeChanged ? {secretSet: false} : {})});
  }

  save() {
    const draft = this.draft();
    if (!draft) return;
    const fields = CHANNEL_FIELDS[draft.type];
    const request = {
      name: draft.name.trim() || draft.type,
      type: draft.type,
      target: fields.target ? draft.target.trim() || null : null,
      secret: fields.secret ? draft.secret.trim() || null : null,
      enabled: draft.enabled,
    };
    this.saving.set(true);
    this.formError.set(null);
    const call = draft.id ? this.service.update(draft.id, request) : this.service.create(request);
    call.subscribe({
      next: saved => {
        this.saving.set(false);
        this.draft.set(null);
        this.loadChannels();
        if (!draft.id) this.test(saved);
      },
      error: error => {
        this.saving.set(false);
        this.formError.set(error?.error?.message ?? null);
      },
    });
  }

  toggle(channel: NotificationChannel, enabled: boolean) {
    this.service.update(channel.id, {name: channel.name, type: channel.type, target: channel.target, secret: null, enabled})
      .subscribe(() => this.loadChannels());
  }

  test(channel: NotificationChannel) {
    this.testing.set(channel.id);
    this.testResult.set(null);
    this.service.test(channel.id).subscribe({
      next: () => {
        this.testing.set(null);
        this.testResult.set({id: channel.id, ok: true});
        this.loadChannels();
      },
      error: error => {
        this.testing.set(null);
        this.testResult.set({id: channel.id, ok: false, message: error?.error?.message});
        this.loadChannels();
      },
    });
  }

  remove(channel: NotificationChannel) {
    this.service.delete(channel.id).subscribe(() => {
      this.confirmingDelete.set(null);
      this.loadChannels();
    });
  }

  when(iso: string): string {
    return new Date(iso).toLocaleString(widgetLocale(), {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'});
  }
}
