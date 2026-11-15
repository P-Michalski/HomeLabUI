/** The capacity report from GET /api/capacity, and the pure helpers the page uses. */

export type Trend = 'COLLECTING' | 'GROWING' | 'STEADY' | 'SHRINKING';
export type CapacityStatus = 'OK' | 'WARNING' | 'BAD';

export interface CapacityResource {
  integrationId: string;
  integrationName: string;
  integrationType: string;
  key: string;
  label: string;
  kind: 'STORAGE' | 'POOL' | 'DATASTORE' | 'DISK';
  used: number;
  total: number;
  percent: number;
  trend: Trend;
  perDay: number | null;
  daysToFull: number | null;
  fullAt: string | null;
  serviceEstimate: string | null;
  status: CapacityStatus;
  lastSample: string;
  times: number[];
  percents: number[];
}

export interface CapacityReport {
  generatedAt: string;
  resources: CapacityResource[];
}

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];

/** Bytes in decimal units, as disk makers and Proxmox show them: "1.8 TB". */
export function bytes(value: number, locale: string): string {
  let size = Math.abs(value);
  let unit = 0;
  while (size >= 1000 && unit < UNITS.length - 1) {
    size /= 1000;
    unit++;
  }
  const digits = size >= 100 || unit === 0 ? 0 : 1;
  return `${value < 0 ? '−' : ''}${size.toLocaleString(locale, {maximumFractionDigits: digits})} ${UNITS[unit]}`;
}

/** The storages that need attention first; within a status, what fills up first. */
export function attention(resources: CapacityResource[]): {bad: number; warning: number} {
  return {bad: resources.filter(r => r.status === 'BAD').length, warning: resources.filter(r => r.status === 'WARNING').length};
}

/** Days written for people: "today" under a day, whole days below two months, months after. */
export function daysKey(days: number): {key: string; count: number} {
  if (days < 1) return {key: 'APP.CAPACITY.TODAY', count: 0};
  if (days < 60) return {key: 'APP.CAPACITY.IN_DAYS', count: Math.round(days)};
  if (days < 730) return {key: 'APP.CAPACITY.IN_MONTHS', count: Math.round(days / 30)};
  return {key: 'APP.CAPACITY.IN_YEARS', count: Math.round(days / 365)};
}
