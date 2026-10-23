export interface AdGuardStatusDto {
  protectionEnabled: boolean;
  version: string;
  running: boolean;
}

export interface AdGuardStatsDto {
  numDnsQueries: number;
  numBlockedFiltering: number;
}

export interface TopClientDto {
  ip: string;
  name: string;
  queriesCount: number;
}

export interface AdGuardUpdateDto {
  currentVersion: string;
  newVersion: string;
  updateAvailable: boolean;
  canAutoUpdate: boolean;
}
