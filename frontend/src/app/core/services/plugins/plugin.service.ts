import {inject, Injectable, signal} from '@angular/core';
import {HttpClient, HttpHeaders} from '@angular/common/http';
import {Observable, tap} from 'rxjs';
import {environment} from '../../../../environments/environment';
import {IntegrationType} from '../../models/integrations/integration.model';
import {WidgetType} from '../../models/integrations/widget.model';
import {WidgetDefinition} from '../../constants/widget-catalog';

export interface PluginWidgetInfo {
  key: string;
  name: string;
  category: string;
  description: string | null;
  width: number;
  height: number;
}

export interface PluginInfo {
  id: string;
  name: string;
  description: string | null;
  version: string | null;
  author: string | null;
  icon: string;
  homepage: string | null;
  /** Login methods the service accepts. */
  auth: string[];
  /** The header an API key goes in, for CUSTOM_HEADER. */
  defaultHeader: string | null;
  widgets: PluginWidgetInfo[];
  problems: number;
  builtIn: boolean;
  integrations: number;
}

export interface PluginCheck {
  valid: boolean;
  errors: string[];
  plugin: PluginInfo | null;
}

/** The widgets of every plugin, in the shape of the built-in widget catalog. */
export function pluginWidgetDefinitions(plugins: PluginInfo[]): WidgetDefinition[] {
  return plugins.flatMap(plugin => plugin.widgets.map(widget => ({
    type: WidgetType.PLUGIN,
    integrationType: IntegrationType.PLUGIN,
    name: widget.name,
    category: widget.category,
    defaultWidth: widget.width,
    defaultHeight: widget.height,
    dataView: widget.key,
    description: widget.description ?? undefined,
    plugin: plugin.id,
    pluginWidget: widget.key,
  })));
}

/**
 * Declarative integration plugins. The list is kept in a signal, because the widget catalog and the dashboards need
 * the plugins' widgets wherever they are.
 */
@Injectable({providedIn: 'root'})
export class PluginService {
  private http = inject(HttpClient);
  private url = `${environment.apiUrl}/plugins`;
  private json = new HttpHeaders({'Content-Type': 'application/json'});

  plugins = signal<PluginInfo[]>([]);
  private loaded = false;

  /** Loads the plugins once; pass true to read them again after a change. */
  load(force = false): void {
    if (this.loaded && !force) return;
    this.loaded = true;
    this.http.get<PluginInfo[]>(this.url).subscribe({next: plugins => this.plugins.set(plugins), error: () => this.loaded = false});
  }

  check(definition: string): Observable<PluginCheck> {
    return this.http.post<PluginCheck>(`${this.url}/check`, definition, {headers: this.json});
  }

  save(definition: string): Observable<PluginInfo> {
    return this.http.post<PluginInfo>(this.url, definition, {headers: this.json}).pipe(tap(() => this.load(true)));
  }

  remove(id: string): Observable<void> {
    return this.http.delete<void>(`${this.url}/${id}`).pipe(tap(() => this.load(true)));
  }

  download(id: string): Observable<string> {
    return this.http.get(`${this.url}/${id}/json`, {responseType: 'text'});
  }
}
