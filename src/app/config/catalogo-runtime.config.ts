export interface CatalogoRuntimeConfig {
  production: boolean;
  entorno: 'local' | 'test' | 'prod';
  autenticacion: boolean;
  notificaciones: boolean;
  menuApps: boolean;
  appname: string;
  appMenu: string;
  TOKEN: {
    AUTORIZATION_URL: string;
    CLIENTE_ID: string;
    RESPONSE_TYPE: string;
    SCOPE: string;
    REDIRECT_URL: string;
    SIGN_OUT_URL: string;
    SIGN_OUT_REDIRECT_URL: string;
    AUTENTICACION_MID: string;
  };
  CHAT_API_BASE_URL: string;
  assetBaseUrl?: string;
}

export function isCatalogoRootConfig(value: unknown): value is CatalogoRuntimeConfig {
  if (!value || typeof value !== 'object') return false;
  const runtime = value as Partial<CatalogoRuntimeConfig>;
  return !!runtime.TOKEN
    && typeof runtime.TOKEN.CLIENTE_ID === 'string'
    && typeof runtime.TOKEN.RESPONSE_TYPE === 'string'
    && typeof runtime.TOKEN.REDIRECT_URL === 'string'
    && typeof runtime.CHAT_API_BASE_URL === 'string'
    && typeof runtime.assetBaseUrl === 'string';
}
