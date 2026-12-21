import { InjectionToken } from '@angular/core';

export type CatalogoChatEnvironmentName = 'local' | 'test' | 'production';

export interface CatalogoChatApiConfig {
  environmentName: CatalogoChatEnvironmentName;
  baseUrl: string;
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
  return {
    environmentName: environment.entorno === 'prod' ? 'production' : environment.entorno,
    baseUrl: environment.api_gestor_vectorial_conocimiento.trim(),
    clientOrigin: environment.TOKEN?.REDIRECT_URL ?? (typeof window === 'undefined' ? '' : window.location.origin),
  };
}

export function resolveCatalogoChatApiUrl(config: CatalogoChatApiConfig, chatPath: string): string {
  if (!config.baseUrl.trim() || !chatPath.startsWith('/')) {
    throw new CatalogoChatApiConfigurationError();
  }

  let base: URL;
  let clientOrigin: URL;
  try {
    base = new URL(config.baseUrl.trim());
    clientOrigin = new URL(config.clientOrigin);
  } catch {
    throw new CatalogoChatApiConfigurationError();
  }

  const isHttp = base.protocol === 'http:';
  const isHttps = base.protocol === 'https:';
  if (
    (!isHttp && !isHttps)
    || (config.environmentName !== 'local' && !isHttps)
    || Boolean(base.username)
    || Boolean(base.password)
    || Boolean(base.search)
    || Boolean(base.hash)
    || base.pathname.includes('//')
    || /\/v1(?:\/|$)|\/catalogo\/chat(?:\/|$)/.test(base.pathname)
    || (base.origin === clientOrigin.origin && config.environmentName !== 'local')
  ) {
    throw new CatalogoChatApiConfigurationError();
  }

  const endpoint = new URL(base.href.replace(/\/+$/, '') + chatPath);
  return endpoint.href;
}

export function isCatalogoChatApiRequest(
  requestUrl: string,
  config: CatalogoChatApiConfig,
  chatPath: string,
): boolean {
  try {
    const endpoint = new URL(resolveCatalogoChatApiUrl(config, chatPath));
    const request = new URL(requestUrl);
    return request.href === endpoint.href;
  } catch {
    return false;
  }
}
