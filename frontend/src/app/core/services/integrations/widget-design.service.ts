import {inject, Injectable} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Observable} from 'rxjs';
import {environment} from '../../../../environments/environment';
import {CustomWidgetSettings} from '../../models/integrations/custom-widget.model';

/** A design in Widget Studio's library: a draft of the user, or one shared on this HomeLabUI. */
export interface WidgetDesignSummary {
  id: string;
  name: string;
  description: string | null;
  shared: boolean;
  mine: boolean;
  ownerName: string;
  /** Size on the dashboard, in tiles. */
  width: number;
  height: number;
  elements: number;
  sources: number;
  updatedAt: string;
}

export interface WidgetDesign extends Omit<WidgetDesignSummary, 'elements' | 'sources'> {
  settings: CustomWidgetSettings;
}

export interface WidgetDesignRequest {
  name: string;
  description?: string | null;
  shared: boolean;
  width: number;
  height: number;
  settings: CustomWidgetSettings;
}

/** The file a design is shared in: it names the format, so an import can tell a design from any JSON. */
export interface WidgetDesignFile {
  format: 'homelabui-widget';
  version: 1;
  name: string;
  description?: string | null;
  size: {w: number; h: number};
  settings: CustomWidgetSettings;
}

export const DESIGN_FILE_FORMAT = 'homelabui-widget';

/** Reads a shared design: the file format, or bare settings as the studio's JSON shows them. Null when it is neither. */
export function readDesignFile(text: string): WidgetDesignFile | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const file = parsed as Partial<WidgetDesignFile> & Partial<CustomWidgetSettings>;
  const settings = (file.format === DESIGN_FILE_FORMAT ? file.settings : file) as CustomWidgetSettings | undefined;
  if (!settings || !Array.isArray(settings.elements) || !settings.microGrid) return null;
  return {
    format: DESIGN_FILE_FORMAT,
    version: 1,
    name: (file.format === DESIGN_FILE_FORMAT ? file.name : settings.name) || 'Widget',
    description: file.format === DESIGN_FILE_FORMAT ? file.description ?? null : null,
    size: file.format === DESIGN_FILE_FORMAT && file.size ? file.size : {w: 4, h: 4},
    settings
  };
}

@Injectable({providedIn: 'root'})
export class WidgetDesignService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/widget-designs`;

  list(): Observable<WidgetDesignSummary[]> {
    return this.http.get<WidgetDesignSummary[]>(this.apiUrl);
  }

  get(id: string): Observable<WidgetDesign> {
    return this.http.get<WidgetDesign>(`${this.apiUrl}/${id}`);
  }

  create(design: WidgetDesignRequest): Observable<WidgetDesign> {
    return this.http.post<WidgetDesign>(this.apiUrl, design);
  }

  update(id: string, design: WidgetDesignRequest): Observable<WidgetDesign> {
    return this.http.put<WidgetDesign>(`${this.apiUrl}/${id}`, design);
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }
}
