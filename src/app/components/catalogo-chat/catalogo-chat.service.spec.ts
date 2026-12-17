import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import {
  CATALOGO_CHAT_API_CONFIG,
  CatalogoChatApiConfig,
  CATALOGO_CHAT_API_PATH,
} from '../../config/catalogo-chat-api.config';
import { CatalogoChatRequestError, CatalogoChatService } from './catalogo-chat.service';

describe('CatalogoChatService', () => {
  let service: CatalogoChatService;
  let httpMock: HttpTestingController;
  let apiConfig: CatalogoChatApiConfig;
  const sessionId = 'f65cb17c-0b20-47ae-9c68-129e929c5bc6';

  beforeEach(() => {
    apiConfig = {
      environmentName: 'test',
      url: `https://api.example.invalid/gateway${CATALOGO_CHAT_API_PATH}`,
      clientOrigin: 'https://catalogo.example.invalid/',
    };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: CATALOGO_CHAT_API_CONFIG, useValue: apiConfig },
      ],
    });
    service = TestBed.inject(CatalogoChatService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('envía únicamente el contrato público', () => {
    service.sendMessage('¿Para qué sirve Argo?', sessionId).subscribe((response) => {
      expect(response.respuesta).toBe('Respuesta');
      expect(response.fuentes.length).toBe(1);
    });

    const request = httpMock.expectOne(apiConfig.url);
    expect(request.request.method).toBe('POST');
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

  it('convierte el límite de consumo en un error reintentable', () => {
    let receivedError: CatalogoChatRequestError | undefined;
    service.sendMessage('Hola', sessionId).subscribe({
      error: (error: CatalogoChatRequestError) => receivedError = error,
    });

    httpMock.expectOne(apiConfig.url).flush(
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
    httpMock.expectOne(apiConfig.url).flush(
      {},
      { status: 401, statusText: 'Unauthorized' },
    );

    service.sendMessage('Hola', sessionId).subscribe({
      error: (error: CatalogoChatRequestError) => errors.push(error),
    });
    httpMock.expectOne(apiConfig.url).flush(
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
    apiConfig.url = '';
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

    httpMock.expectOne(apiConfig.url).flush(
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

    httpMock.expectOne(apiConfig.url).flush(
      {},
      { status: 503, statusText: 'Service Unavailable' },
    );

    expect(receivedError?.translationKey).toBe('CHAT.ERROR.UNAVAILABLE');
    expect(receivedError?.retryable).toBeTrue();
  });
});
