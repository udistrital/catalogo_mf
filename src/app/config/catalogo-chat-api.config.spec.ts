import { environment as testEnvironment } from '../../environments/environment.development';
import { environment as productionEnvironment } from '../../environments/environment.production';
import { environment as localEnvironment } from '../../environments/environment';
import { CATALOGO_CHAT_API_PATH } from '../components/catalogo-chat/catalogo-chat.service';
import {
  buildCatalogoChatApiConfig,
  CatalogoChatApiConfig,
  isCatalogoChatApiRequest,
  resolveCatalogoChatApiUrl,
} from './catalogo-chat-api.config';

describe('catalogo chat API configuration', () => {
  it('lee la base local y agrega la ruta solo una vez, sin proxy ni origen del catálogo', () => {
    const config = buildCatalogoChatApiConfig(localEnvironment);
    expect(config.baseUrl).toBe('http://127.0.0.1:8081/api');
    expect(resolveCatalogoChatApiUrl(config, CATALOGO_CHAT_API_PATH))
      .toBe('http://127.0.0.1:8081/api/v1/catalogo/chat');
    expect('TOKEN' in localEnvironment).toBeFalse();
  });

  it('usa la base publicada de pruebas y conserva /v1 en la URL final', () => {
    const config = buildCatalogoChatApiConfig(testEnvironment);
    expect(config.baseUrl).toBe('https://autenticacion.portaloas.udistrital.edu.co/apioas/gestor_vectorial_conocimiento');
    expect(CATALOGO_CHAT_API_PATH).toBe('/v1/catalogo/chat');
    expect(resolveCatalogoChatApiUrl(config, CATALOGO_CHAT_API_PATH))
      .toBe('https://autenticacion.portaloas.udistrital.edu.co/apioas/gestor_vectorial_conocimiento/v1/catalogo/chat');
  });

  it('deja producción sin URL mientras la publicación no esté confirmada', () => {
    const config = buildCatalogoChatApiConfig(productionEnvironment);
    expect(config.baseUrl).toBe('');
    expect(() => resolveCatalogoChatApiUrl(config, CATALOGO_CHAT_API_PATH)).toThrowError();
  });

  it('normaliza la barra final, pero no acepta una base que ya incluya la versión o el recurso', () => {
    const config = buildCatalogoChatApiConfig({
      ...testEnvironment,
      api_gestor_vectorial_conocimiento: `${testEnvironment.api_gestor_vectorial_conocimiento}/`,
    });
    expect(resolveCatalogoChatApiUrl(config, CATALOGO_CHAT_API_PATH))
      .toBe(`${testEnvironment.api_gestor_vectorial_conocimiento}${CATALOGO_CHAT_API_PATH}`);
    for (const suffix of ['/v1', '/v1/catalogo/chat', '/catalogo/chat']) {
      expect(() => resolveCatalogoChatApiUrl({
        ...config, baseUrl: `${testEnvironment.api_gestor_vectorial_conocimiento}${suffix}`,
      }, CATALOGO_CHAT_API_PATH)).toThrowError();
    }
  });

  it('rechaza rutas relativas, HTTP fuera de local y el origen del catálogo', () => {
    const config: CatalogoChatApiConfig = {
      environmentName: 'test',
      baseUrl: 'https://api.example.invalid/gateway',
      clientOrigin: 'https://catalogo.example.invalid/',
    };
    for (const baseUrl of ['/gateway', 'http://api.example.invalid/gateway', 'https://catalogo.example.invalid']) {
      expect(() => resolveCatalogoChatApiUrl({ ...config, baseUrl }, CATALOGO_CHAT_API_PATH)).toThrowError();
    }
  });

  it('adjunta Bearer solo a la URL exacta autorizada', () => {
    const config = buildCatalogoChatApiConfig(testEnvironment);
    const url = resolveCatalogoChatApiUrl(config, CATALOGO_CHAT_API_PATH);
    expect(isCatalogoChatApiRequest(url, config, CATALOGO_CHAT_API_PATH)).toBeTrue();
    expect(isCatalogoChatApiRequest(`${url}/history`, config, CATALOGO_CHAT_API_PATH)).toBeFalse();
    expect(isCatalogoChatApiRequest('https://other.example.invalid/v1/catalogo/chat', config, CATALOGO_CHAT_API_PATH))
      .toBeFalse();
  });
});
