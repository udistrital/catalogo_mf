import { environment as testEnvironment } from '../../environments/environment.development';
import { environment as productionEnvironment } from '../../environments/environment.production';
import { environment as localEnvironment } from '../../environments/environment';
import {
  buildCatalogoChatApiConfig,
  CatalogoChatApiConfig,
  CATALOGO_CHAT_API_PATH,
  isCatalogoChatApiRequest,
  resolveCatalogoChatApiUrl,
} from './catalogo-chat-api.config';

describe('catalogo chat API configuration', () => {
  it('usa una URL local absoluta sin depender del proxy de Angular', () => {
    const config = buildCatalogoChatApiConfig(localEnvironment);

    expect('TOKEN' in localEnvironment).toBeFalse();
    expect(resolveCatalogoChatApiUrl(config)).toBe(
      `${localEnvironment.api_gestor_vectorial_conocimiento.replace(/\/+$/, '')}${CATALOGO_CHAT_API_PATH}`,
    );
  });

  it('agrega el recurso solo en el servicio y no en los entornos', () => {
    expect(localEnvironment.api_gestor_vectorial_conocimiento).toMatch(/^https?:\/\//);
    expect(buildCatalogoChatApiConfig({
      ...localEnvironment,
      api_gestor_vectorial_conocimiento: 'http://127.0.0.1:8081/contexto/v1/',
    }).url).toBe(`http://127.0.0.1:8081/contexto/v1${CATALOGO_CHAT_API_PATH}`);
  });

  it('permite el proxy local del root solo para el recurso exacto del chat', () => {
    const config = buildCatalogoChatApiConfig({
      ...localEnvironment,
      api_gestor_vectorial_conocimiento: 'http://localhost:4200',
      TOKEN: { REDIRECT_URL: 'http://localhost:4200/' },
    });
    expect(resolveCatalogoChatApiUrl(config)).toBe(`http://localhost:4200${CATALOGO_CHAT_API_PATH}`);
    expect(isCatalogoChatApiRequest(config.url, config)).toBeTrue();
    expect(() => resolveCatalogoChatApiUrl({ ...config, url: `http://localhost:4200/other${CATALOGO_CHAT_API_PATH}` }))
      .toThrowError();
  });

  it('bloquea pruebas y producción mientras WSO2 no publique sus URLs', () => {
    expect(() => resolveCatalogoChatApiUrl(
      buildCatalogoChatApiConfig(testEnvironment),
    )).toThrowError();
    expect(() => resolveCatalogoChatApiUrl(
      buildCatalogoChatApiConfig(productionEnvironment),
    )).toThrowError();
  });

  it('rechaza rutas relativas, HTTP fuera de local y el origen estático del catálogo', () => {
    const base: CatalogoChatApiConfig = {
      environmentName: 'test',
      url: `https://api.example.invalid${CATALOGO_CHAT_API_PATH}`,
      clientOrigin: 'https://catalogo.example.invalid/',
    };

    expect(() => resolveCatalogoChatApiUrl({ ...base, url: CATALOGO_CHAT_API_PATH }))
      .toThrowError();
    expect(() => resolveCatalogoChatApiUrl({
      ...base,
      url: `http://api.example.invalid${CATALOGO_CHAT_API_PATH}`,
    })).toThrowError();
    expect(() => resolveCatalogoChatApiUrl({
      ...base,
      url: `https://catalogo.example.invalid${CATALOGO_CHAT_API_PATH}`,
    })).toThrowError();
  });

  it('rechaza rutas duplicadas y adjunta Bearer solo a la URL exacta', () => {
    const config: CatalogoChatApiConfig = {
      environmentName: 'test',
      url: `https://api.example.invalid/gateway${CATALOGO_CHAT_API_PATH}`,
      clientOrigin: 'https://catalogo.example.invalid/',
    };

    expect(() => resolveCatalogoChatApiUrl({
      ...config,
      url: `${config.url}${CATALOGO_CHAT_API_PATH}`,
    })).toThrowError();
    expect(isCatalogoChatApiRequest(config.url, config)).toBeTrue();
    expect(isCatalogoChatApiRequest(`${config.url}/history`, config)).toBeFalse();
    expect(isCatalogoChatApiRequest(
      `https://other.example.invalid${CATALOGO_CHAT_API_PATH}`,
      config,
    )).toBeFalse();
  });
});
