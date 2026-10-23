export enum IntegrationType {
  ADGUARD_HOME = 'ADGUARD_HOME'
}

export interface IntegrationRequest {
  name: string;
  type: IntegrationType;
  url: string;
  username?: string;
  apiKey?: string;
  settings?: Record<string, any>;
  isActive: boolean;
}

export interface IntegrationResponse {
  id: string;
  name: string;
  type: IntegrationType;
  url: string;
  username?: string;
  isActive: boolean;
}
