import { InjectionToken } from '@angular/core';

export const CATALOGO_CHAT_API_PATH = '/api/v1/catalogo/chat';

export type CatalogoChatEnvironmentName = 'local' | 'test' | 'production';

export interface CatalogoChatApiConfig {
  environmentName: CatalogoChatEnvironmentName;
  url: string;
  clientOrigin: string;
}

export interface CatalogoChatEnvironmentConfig {
  entorno: 'local' | 'test' | 'prod';
  api_gestor_vectorial_conocimiento: string;
  TOKEN?: { REDIRECT_URL: string };
}

export class CatalogoChatApiConfigurationError extends Error {
  constructor() {
    super('El endpoint institucional del asistente no está configurado correctamente.');
    this.name = 'CatalogoChatApiConfigurationError';
  }
}

export const CATALOGO_CHAT_API_CONFIG = new InjectionToken<CatalogoChatApiConfig>(
  'CATALOGO_CHAT_API_CONFIG',
);

export function buildCatalogoChatApiConfig(
  environment: CatalogoChatEnvironmentConfig,
): CatalogoChatApiConfig {
  const baseUrl = environment.api_gestor_vectorial_conocimiento.trim().replace(/\/+$/, '');
  return {
    environmentName: environment.entorno === 'prod' ? 'production' : environment.entorno,
    url: baseUrl ? `${baseUrl}${CATALOGO_CHAT_API_PATH}` : '',
    clientOrigin: environment.TOKEN?.REDIRECT_URL ?? (typeof window === 'undefined' ? '' : window.location.origin),
  };
}

export function resolveCatalogoChatApiUrl(config: CatalogoChatApiConfig): string {
  const configuredUrl = config.url.trim();
  if (!configuredUrl) {
    throw new CatalogoChatApiConfigurationError();
  }

  let endpoint: URL;
  let clientOrigin: URL;
  try {
    endpoint = new URL(configuredUrl);
    clientOrigin = new URL(config.clientOrigin);
  } catch {
    throw new CatalogoChatApiConfigurationError();
  }

  const isHttp = endpoint.protocol === 'http:';
  const isHttps = endpoint.protocol === 'https:';
  const pathOccurrences = endpoint.pathname.split(CATALOGO_CHAT_API_PATH).length - 1;
  if (
    (!isHttp && !isHttps)
    || (config.environmentName !== 'local' && !isHttps)
    || Boolean(endpoint.username)
    || Boolean(endpoint.password)
    || Boolean(endpoint.search)
    || Boolean(endpoint.hash)
    || endpoint.pathname.includes('//')
    || !endpoint.pathname.endsWith(CATALOGO_CHAT_API_PATH)
    || pathOccurrences !== 1
    || (endpoint.origin === clientOrigin.origin
      && (config.environmentName !== 'local' || endpoint.pathname !== CATALOGO_CHAT_API_PATH))
  ) {
    throw new CatalogoChatApiConfigurationError();
  }

  return endpoint.href;
}

export function isCatalogoChatApiRequest(
  requestUrl: string,
  config: CatalogoChatApiConfig,
): boolean {
  try {
    const endpoint = new URL(resolveCatalogoChatApiUrl(config));
    const request = new URL(requestUrl);
    return request.href === endpoint.href;
  } catch {
    return false;
  }
}
