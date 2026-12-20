export interface CatalogoRuntimeConfig {
  production: boolean;
  entorno: 'local' | 'test' | 'prod';
  // OAuth is configured by catalogo_root, not by the MF environments.
  TOKEN?: {
    AUTORIZATION_URL: string;
    CLIENTE_ID: string;
    RESPONSE_TYPE: string;
    SCOPE: string;
    REDIRECT_URL: string;
    SIGN_OUT_URL: string;
    SIGN_OUT_REDIRECT_URL: string;
    AUTENTICACION_MID: string;
  };
  api_gestor_vectorial_conocimiento?: string;
  assetBaseUrl?: string;
}

export function isCatalogoRootConfig(value: unknown): value is CatalogoRuntimeConfig & { TOKEN: NonNullable<CatalogoRuntimeConfig['TOKEN']> } {
  if (!value || typeof value !== 'object') return false;
  const runtime = value as Partial<CatalogoRuntimeConfig>;
  return !!runtime.TOKEN
    && typeof runtime.TOKEN.CLIENTE_ID === 'string'
    && typeof runtime.TOKEN.RESPONSE_TYPE === 'string'
    && typeof runtime.TOKEN.REDIRECT_URL === 'string'
    && (runtime.entorno === 'local' || runtime.entorno === 'test' || runtime.entorno === 'prod')
    && typeof runtime.assetBaseUrl === 'string';
}
