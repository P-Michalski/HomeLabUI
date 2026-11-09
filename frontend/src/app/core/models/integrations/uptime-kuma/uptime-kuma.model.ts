export type UptimeKumaStatus = 'UP' | 'DOWN' | 'PENDING' | 'MAINTENANCE' | 'UNKNOWN';

export interface UptimeKumaMonitorDto {
  id: string;
  name: string;
  type: string;
  status: UptimeKumaStatus;
  responseTimeMs: number | null;
  /** Keyed by Uptime Kuma's window label, such as 1d, 30d or 365d. */
  uptimeRatio: Record<string, number>;
  averageResponseMs: Record<string, number>;
  certDaysRemaining: number | null;
  certValid: boolean | null;
}
