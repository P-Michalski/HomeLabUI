export enum IntegrationAuthType {
  NONE = 'NONE',
  BASIC = 'BASIC',
  BEARER_TOKEN = 'BEARER_TOKEN',
  CUSTOM_HEADER = 'CUSTOM_HEADER',
  QUERY_PARAM = 'QUERY_PARAM',
  SESSION_COOKIE_FLOW = 'SESSION_COOKIE_FLOW',
  WEBSOCKET_AUTH = 'WEBSOCKET_AUTH'
}

export enum IntegrationType {
  ADGUARD_HOME = 'ADGUARD_HOME',
  UPTIME_KUMA = 'UPTIME_KUMA',
  CUSTOM = 'CUSTOM'
}

export interface IntegrationRequest {
  name: string;
  type: IntegrationType;
  url: string;

  authType: IntegrationAuthType;
  authCredentials?: Record<string, string>;

  settings?: Record<string, any>;
  isActive: boolean;
}

export interface IntegrationResponse {
  id: string;
  name: string;
  type: IntegrationType;
  url: string;

  authType: IntegrationAuthType;

  isActive: boolean;
}
