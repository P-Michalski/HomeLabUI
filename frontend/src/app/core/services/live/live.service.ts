import {DestroyRef, effect, inject, Injectable, NgZone, signal} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Observable, Subject} from 'rxjs';
import {environment} from '../../../../environments/environment';
import {AuthService} from '../auth/auth.service';
import type {Problem} from '../problems/problems.service';

/** One widget update from the server: its new data, or the error its service gave (the same body as a failed GET). */
export interface LiveWidgetUpdate {
  data?: unknown;
  error?: {status?: number; message?: string; reason?: string};
}

const RETRY_DELAYS_MS = [1_000, 2_000, 5_000, 10_000, 30_000];
const WATCH_DEBOUNCE_MS = 300;

/** A Server-Sent Event as it comes off the wire. */
interface SseMessage {
  event: string;
  data: string;
}

/**
 * Splits a text/event-stream into events. Lines starting with ":" are comments (the server's keep-alive), an empty
 * line ends an event, and "data:" lines of one event are joined with newlines.
 */
export class SseParser {
  private buffer = '';
  private event = 'message';
  private data: string[] = [];

  push(chunk: string): SseMessage[] {
    this.buffer += chunk;
    const messages: SseMessage[] = [];
    let newline: number;
    while ((newline = this.buffer.search(/\r?\n/)) >= 0) {
      const line = this.buffer.slice(0, newline);
      this.buffer = this.buffer.slice(newline + (this.buffer[newline] === '\r' ? 2 : 1));
      if (line === '') {
        if (this.data.length) messages.push({event: this.event, data: this.data.join('\n')});
        this.event = 'message';
        this.data = [];
      } else if (!line.startsWith(':')) {
        const colon = line.indexOf(':');
        const field = colon < 0 ? line : line.slice(0, colon);
        const value = colon < 0 ? '' : line.slice(colon + 1).replace(/^ /, '');
        if (field === 'event') this.event = value;
        if (field === 'data') this.data.push(value);
      }
    }
    return messages;
  }
}

/**
 * Keeps one live stream open per tab while the user is signed in. Widgets ask for their updates with watch();
 * while the stream is down, connected() is false and they poll as before.
 * <p>
 * The stream is read with fetch rather than EventSource, because EventSource cannot send the Authorization header.
 */
@Injectable({providedIn: 'root'})
export class LiveService {
  private http = inject(HttpClient);
  private auth = inject(AuthService);
  private zone = inject(NgZone);

  /** True while updates arrive from the server. */
  readonly connected = signal(false);
  /** Seconds between refreshes on the server, from its hello. */
  readonly refreshSeconds = signal(30);

  private readonly problemsSubject = new Subject<Problem[]>();
  /** The open problems, whenever they change. */
  readonly problems$ = this.problemsSubject.asObservable();

  private streamId: string | null = null;
  private abort: AbortController | null = null;
  private retries = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private watchTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly watchers = new Map<string, {count: number; subject: Subject<LiveWidgetUpdate>}>();

  constructor() {
    effect(() => {
      if (this.auth.isAuthenticated()) {
        this.start();
      } else {
        this.stop();
      }
    });
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  /** Updates of one widget while it is on screen. Unsubscribing stops them. */
  watch(widgetId: string): Observable<LiveWidgetUpdate> {
    return new Observable<LiveWidgetUpdate>(subscriber => {
      let entry = this.watchers.get(widgetId);
      if (!entry) {
        entry = {count: 0, subject: new Subject<LiveWidgetUpdate>()};
        this.watchers.set(widgetId, entry);
      }
      entry.count++;
      const subscription = entry.subject.subscribe(subscriber);
      this.scheduleWatchSync();
      return () => {
        subscription.unsubscribe();
        const current = this.watchers.get(widgetId);
        if (current && --current.count <= 0) {
          this.watchers.delete(widgetId);
          this.scheduleWatchSync();
        }
      };
    });
  }

  private start() {
    if (this.abort || typeof fetch === 'undefined' || typeof TextDecoder === 'undefined') return;
    this.connect();
  }

  private stop() {
    this.abort?.abort();
    this.abort = null;
    this.streamId = null;
    this.connected.set(false);
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
  }

  private connect() {
    const abort = new AbortController();
    this.abort = abort;
    const token = localStorage.getItem('access_token');
    // Outside Angular's zone: a stream that never ends would otherwise keep the app "busy" forever.
    this.zone.runOutsideAngular(() => {
      fetch(`${environment.apiUrl}/live`, {
        headers: {Accept: 'text/event-stream', ...(token ? {Authorization: `Bearer ${token}`} : {})},
        signal: abort.signal,
      }).then(async response => {
        if (response.status === 401) {
          this.afterUnauthorized();
          return;
        }
        if (!response.ok || !response.body) {
          throw new Error(`Live stream answered ${response.status}`);
        }
        await this.read(response.body);
        this.disconnected(abort);
      }).catch(() => this.disconnected(abort));
    });
  }

  private async read(body: ReadableStream<Uint8Array>) {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    const parser = new SseParser();
    for (; ;) {
      const {done, value} = await reader.read();
      if (done) return;
      for (const message of parser.push(decoder.decode(value, {stream: true}))) {
        this.zone.run(() => this.handle(message));
      }
    }
  }

  private handle(message: SseMessage) {
    let payload: any;
    try {
      payload = JSON.parse(message.data);
    } catch {
      return;
    }
    switch (message.event) {
      case 'hello':
        this.streamId = payload.streamId;
        this.refreshSeconds.set(payload.refreshSeconds ?? 30);
        this.retries = 0;
        this.connected.set(true);
        this.syncWatches();
        break;
      case 'widget':
        this.watchers.get(payload.widgetId)?.subject.next(payload.error ? {error: payload.error} : {data: payload.data});
        break;
      case 'problems':
        this.problemsSubject.next(payload);
        break;
      case 'session-ended':
        this.stop();
        this.auth.logout();
        break;
    }
  }

  /** The access token expired: an ordinary request lets the auth interceptor refresh it, then the stream reopens. */
  private afterUnauthorized() {
    this.zone.run(() => {
      this.connected.set(false);
      this.abort = null;
      this.http.get(`${environment.apiUrl}/users/me`).subscribe({
        next: () => this.retryLater(),
        error: () => this.stop(),
      });
    });
  }

  private disconnected(abort: AbortController) {
    if (this.abort !== abort) return;
    this.zone.run(() => {
      this.abort = null;
      this.streamId = null;
      this.connected.set(false);
      if (this.auth.isAuthenticated()) this.retryLater();
    });
  }

  private retryLater() {
    const delay = RETRY_DELAYS_MS[Math.min(this.retries++, RETRY_DELAYS_MS.length - 1)];
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      if (this.auth.isAuthenticated() && !this.abort) this.connect();
    }, delay);
  }

  private scheduleWatchSync() {
    if (this.watchTimer) clearTimeout(this.watchTimer);
    this.watchTimer = setTimeout(() => this.syncWatches(), WATCH_DEBOUNCE_MS);
  }

  /** Tells the server which widgets this tab shows. */
  private syncWatches() {
    if (this.watchTimer) clearTimeout(this.watchTimer);
    this.watchTimer = null;
    if (!this.streamId) return;
    this.http.put(`${environment.apiUrl}/live/${this.streamId}/widgets`, {widgetIds: [...this.watchers.keys()]})
      .subscribe({error: () => undefined});
  }
}
