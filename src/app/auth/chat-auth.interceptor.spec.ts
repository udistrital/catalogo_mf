import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import {
  CATALOGO_CHAT_API_CONFIG,
  CatalogoChatApiConfig,
  resolveCatalogoChatApiUrl,
} from '../config/catalogo-chat-api.config';
import { CATALOGO_CHAT_API_PATH } from '../components/catalogo-chat/catalogo-chat.service';
import { chatAuthInterceptor } from './chat-auth.interceptor';
import { ChatAuthService } from './chat-auth.service';

describe('chatAuthInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let auth: jasmine.SpyObj<ChatAuthService>;
  let apiConfig: CatalogoChatApiConfig;
  let endpoint: string;

  beforeEach(() => {
    auth = jasmine.createSpyObj<ChatAuthService>(
      'ChatAuthService',
      ['getAccessToken', 'expireSession'],
      { authenticationRequired: true },
    );
    auth.getAccessToken.and.returnValue(of('user-access-token'));
    apiConfig = {
      environmentName: 'test',
      baseUrl: 'https://api.example.invalid/gateway',
      clientOrigin: 'https://catalogo.example.invalid/',
    };
    endpoint = resolveCatalogoChatApiUrl(apiConfig, CATALOGO_CHAT_API_PATH);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([chatAuthInterceptor])),
        provideHttpClientTesting(),
        { provide: ChatAuthService, useValue: auth },
        { provide: CATALOGO_CHAT_API_CONFIG, useValue: apiConfig },
      ],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('adjunta el access token únicamente al endpoint exacto del chat', () => {
    http.post(endpoint, {}).subscribe();
    const chatRequest = httpMock.expectOne(endpoint);
    expect(chatRequest.request.headers.get('Authorization')).toBe(
      'Bearer user-access-token',
    );
    chatRequest.flush({});

    http.get('/api/v1/conocimiento/consultar').subscribe();
    const unrelatedRequest = httpMock.expectOne('/api/v1/conocimiento/consultar');
    expect(unrelatedRequest.request.headers.has('Authorization')).toBeFalse();
    unrelatedRequest.flush({});
  });

  it('no adjunta Bearer a una ruta parecida ni a otro origen', () => {
    const similarPath = `${endpoint}/history`;
    http.get(similarPath).subscribe();
    const similarRequest = httpMock.expectOne(similarPath);
    expect(similarRequest.request.headers.has('Authorization')).toBeFalse();
    similarRequest.flush({});

    const externalUrl = `https://example.invalid${CATALOGO_CHAT_API_PATH}`;
    http.get(externalUrl).subscribe();
    const externalRequest = httpMock.expectOne(externalUrl);
    expect(externalRequest.request.headers.has('Authorization')).toBeFalse();
    externalRequest.flush({});
  });

  it('conserva mensaje y session_id del usuario autenticado', () => {
    const body = { mensaje: '¿Para qué sirve Argo?', session_id: 'f65cb17c-0b20-47ae-9c68-129e929c5bc6' };
    http.post(endpoint, body).subscribe();
    const request = httpMock.expectOne(endpoint);
    expect(request.request.body).toEqual(body);
    expect(request.request.headers.get('Authorization')).toBe('Bearer user-access-token');
    request.flush({});
  });

  for (const invalidToken of ['', ' ', 'null', 'undefined']) {
    it(`no envía peticiones con un token ausente o inválido (${JSON.stringify(invalidToken)})`, () => {
      auth.getAccessToken.and.returnValue(of(invalidToken));
      let receivedError: HttpErrorResponse | undefined;
      http.post(endpoint, { mensaje: 'Hola' }).subscribe({
        error: (error: HttpErrorResponse) => receivedError = error,
      });
      httpMock.expectNone(endpoint);
      expect(receivedError?.status).toBe(401);
      expect(auth.expireSession).toHaveBeenCalledTimes(1);
    });
  }

  it('adjunta Bearer para GET al destino autorizado y nunca a recursos estáticos', () => {
    http.get(endpoint).subscribe();
    const getRequest = httpMock.expectOne(endpoint);
    expect(getRequest.request.headers.get('Authorization')).toBe('Bearer user-access-token');
    getRequest.flush({});

    http.get('assets/i18n/es.json').subscribe();
    const translation = httpMock.expectOne('assets/i18n/es.json');
    expect(translation.request.headers.has('Authorization')).toBeFalse();
    translation.flush({});

    http.get('https://flowise.example.invalid/api/v1/prediction/id').subscribe();
    const external = httpMock.expectOne('https://flowise.example.invalid/api/v1/prediction/id');
    expect(external.request.headers.has('Authorization')).toBeFalse();
    external.flush({});
  });

  it('expira la sesión local cuando el chat responde 401', () => {
    let receivedError: HttpErrorResponse | undefined;
    http.post(endpoint, {}).subscribe({
      error: (error: HttpErrorResponse) => receivedError = error,
    });
    httpMock.expectOne(endpoint).flush(
      {},
      { status: 401, statusText: 'Unauthorized' },
    );

    expect(receivedError?.status).toBe(401);
    expect(auth.expireSession).toHaveBeenCalledTimes(1);
  });

});
