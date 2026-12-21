import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { ChatAuthService } from '../../auth/chat-auth.service';
import { chatAuthInterceptor } from '../../auth/chat-auth.interceptor';
import {
  CATALOGO_CHAT_API_CONFIG,
  CatalogoChatApiConfig,
  resolveCatalogoChatApiUrl,
} from '../../config/catalogo-chat-api.config';
import { CATALOGO_CHAT_API_PATH, CatalogoChatRequestError, CatalogoChatService } from './catalogo-chat.service';

describe('CatalogoChatService', () => {
  let service: CatalogoChatService;
  let httpMock: HttpTestingController;
  let http: HttpClient;
  let auth: jasmine.SpyObj<ChatAuthService>;
  let apiConfig: CatalogoChatApiConfig;
  let endpoint: string;
  const sessionId = 'f65cb17c-0b20-47ae-9c68-129e929c5bc6';

  beforeEach(() => {
    apiConfig = {
      environmentName: 'test',
      baseUrl: 'https://api.example.invalid/gateway',
      clientOrigin: 'https://catalogo.example.invalid/',
    };
    endpoint = resolveCatalogoChatApiUrl(apiConfig, CATALOGO_CHAT_API_PATH);
    auth = jasmine.createSpyObj<ChatAuthService>(
      'ChatAuthService', ['getAccessToken', 'expireSession'], { authenticationRequired: true },
    );
    auth.getAccessToken.and.returnValue(of('institutional-access-token'));
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([chatAuthInterceptor])),
        provideHttpClientTesting(),
        { provide: ChatAuthService, useValue: auth },
        { provide: CATALOGO_CHAT_API_CONFIG, useValue: apiConfig },
      ],
    });
    service = TestBed.inject(CatalogoChatService);
    httpMock = TestBed.inject(HttpTestingController);
    http = TestBed.inject(HttpClient);
  });

  afterEach(() => httpMock.verify());

  it('envía únicamente el contrato público', () => {
    service.sendMessage('¿Para qué sirve Argo?', sessionId).subscribe((response) => {
      expect(response.respuesta).toBe('Respuesta');
      expect(response.fuentes.length).toBe(1);
    });

    const request = httpMock.expectOne(endpoint);
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('Authorization')).toBe('Bearer institutional-access-token');
    expect(request.request.body).toEqual({
      mensaje: '¿Para qué sirve Argo?',
      session_id: sessionId,
    });
    expect(request.request.body.flowId).toBeUndefined();
    request.flush({
      respuesta: 'Respuesta',
      session_id: sessionId,
      fuentes: [
        { titulo: 'Fuente', url: 'https://catalogo.udistrital.edu.co/fuente' },
        { titulo: 'No segura', url: 'javascript:alert(1)' },
        { titulo: 'Externa', url: 'https://example.com/fuente' },
        { titulo: 'Puerto no permitido', url: 'https://catalogo.udistrital.edu.co:8443/fuente' },
        { titulo: 'Credenciales', url: 'https://user:pass@catalogo.udistrital.edu.co/fuente' },
        { titulo: '   ', url: 'https://catalogo.udistrital.edu.co/sin-titulo' },
      ],
    });
  });

  it('no envía el Bearer a otros orígenes aunque tengan la misma ruta', () => {
    const otherUrl = `https://untrusted.example.invalid${CATALOGO_CHAT_API_PATH}`;
    http.post(otherUrl, { mensaje: 'Hola', session_id: sessionId }).subscribe();
    const request = httpMock.expectOne(otherUrl);
    expect(request.request.headers.has('Authorization')).toBeFalse();
    request.flush({});
  });

  it('convierte el límite de consumo en un error reintentable', () => {
    let receivedError: CatalogoChatRequestError | undefined;
    service.sendMessage('Hola', sessionId).subscribe({
      error: (error: CatalogoChatRequestError) => receivedError = error,
    });

    httpMock.expectOne(endpoint).flush(
      {},
      { status: 429, statusText: 'Too Many Requests' },
    );

    expect(receivedError?.status).toBe(429);
    expect(receivedError?.retryable).toBeTrue();
  });

  it('distingue sesión expirada de permiso insuficiente', () => {
    const errors: CatalogoChatRequestError[] = [];
    service.sendMessage('Hola', sessionId).subscribe({
      error: (error: CatalogoChatRequestError) => errors.push(error),
    });
    httpMock.expectOne(endpoint).flush(
      {},
      { status: 401, statusText: 'Unauthorized' },
    );

    service.sendMessage('Hola', sessionId).subscribe({
      error: (error: CatalogoChatRequestError) => errors.push(error),
    });
    httpMock.expectOne(endpoint).flush(
      {},
      { status: 403, statusText: 'Forbidden' },
    );

    expect(errors.map((error) => error.status)).toEqual([401, 403]);
    expect(errors.map((error) => error.retryable)).toEqual([false, false]);
    expect(errors.map((error) => error.translationKey)).toEqual([
      'CHAT.ERROR.UNAUTHORIZED',
      'CHAT.ERROR.FORBIDDEN',
    ]);
  });

  it('bloquea una configuración incompleta sin generar solicitudes', () => {
    apiConfig.baseUrl = '';
    let receivedError: CatalogoChatRequestError | undefined;

    service.sendMessage('Hola', sessionId).subscribe({
      error: (error: CatalogoChatRequestError) => receivedError = error,
    });

    httpMock.expectNone(() => true);
    expect(receivedError?.translationKey).toBe('CHAT.ERROR.CONFIGURATION');
    expect(receivedError?.retryable).toBeFalse();
  });

  it('clasifica un 403 HTML de CloudFront como fallo de integración', () => {
    let receivedError: CatalogoChatRequestError | undefined;
    service.sendMessage('Hola', sessionId).subscribe({
      error: (error: CatalogoChatRequestError) => receivedError = error,
    });

    httpMock.expectOne(endpoint).flush(
      '<html><body>Forbidden</body></html>',
      {
        status: 403,
        statusText: 'Forbidden',
        headers: {
          'Content-Type': 'text/html',
          'Server': 'CloudFront',
        },
      },
    );

    expect(receivedError?.translationKey).toBe('CHAT.ERROR.INTEGRATION');
    expect(receivedError?.retryable).toBeTrue();
  });

  it('clasifica errores 5xx como indisponibilidad temporal', () => {
    let receivedError: CatalogoChatRequestError | undefined;
    service.sendMessage('Hola', sessionId).subscribe({
      error: (error: CatalogoChatRequestError) => receivedError = error,
    });

    httpMock.expectOne(endpoint).flush(
      {},
      { status: 503, statusText: 'Service Unavailable' },
    );

    expect(receivedError?.translationKey).toBe('CHAT.ERROR.UNAVAILABLE');
    expect(receivedError?.retryable).toBeTrue();
  });

  it('no confunde fallos de red/CORS ni un 404 de WSO2 con falta de configuración', () => {
    const errors: CatalogoChatRequestError[] = [];
    service.sendMessage('Hola', sessionId).subscribe({
      error: (error: CatalogoChatRequestError) => errors.push(error),
    });
    httpMock.expectOne(endpoint).error(new ProgressEvent('error'));

    service.sendMessage('Hola', sessionId).subscribe({
      error: (error: CatalogoChatRequestError) => errors.push(error),
    });
    httpMock.expectOne(endpoint).flush({}, { status: 404, statusText: 'Not Found' });

    expect(errors.map((error) => error.translationKey)).toEqual([
      'CHAT.ERROR.CONNECTION', 'CHAT.ERROR.UNAVAILABLE',
    ]);
    expect(errors.map((error) => error.status)).toEqual([0, 404]);
  });
});
