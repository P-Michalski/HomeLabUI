export interface AdGuardStatusDto {
  protectionEnabled: boolean;
  /** Milliseconds until protection resumes; 0 while disabled means it stays off until turned back on. */
  protectionDisabledDurationMs: number;
  version: string;
  running: boolean;
}

export interface AdGuardStatsDto {
  numDnsQueries: number;
  numBlockedFiltering: number;
  numReplacedSafebrowsing: number;
  numReplacedSafesearch: number;
  numReplacedParental: number;
  avgProcessingTimeMs: number;
}

export interface TopClientDto {
  ip: string;
  name: string;
  queriesCount: number;
}

export interface TopEntryDto {
  name: string;
  count: number;
}

export interface AdGuardResponseTimeDto {
  averageMs: number;
  upstreams: {upstream: string; averageMs: number}[];
}

export interface AdGuardUpdateDto {
  currentVersion: string;
  newVersion: string | null;
  updateAvailable: boolean;
  canAutoUpdate: boolean;
  updateCheckDisabled: boolean;
}
