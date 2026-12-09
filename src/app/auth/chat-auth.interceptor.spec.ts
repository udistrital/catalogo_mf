import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { environment } from '../../environments/environment';
import { chatAuthInterceptor } from './chat-auth.interceptor';
import { ChatAuthService } from './chat-auth.service';

describe('chatAuthInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let auth: jasmine.SpyObj<ChatAuthService>;

  beforeEach(() => {
    auth = jasmine.createSpyObj<ChatAuthService>(
      'ChatAuthService',
      ['getAccessToken', 'expireSession'],
      { authenticationRequired: true },
    );
    auth.getAccessToken.and.returnValue(of('user-access-token'));
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([chatAuthInterceptor])),
        provideHttpClientTesting(),
        { provide: ChatAuthService, useValue: auth },
      ],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('adjunta el access token únicamente al endpoint exacto del chat', () => {
    http.post(environment.chatApiUrl, {}).subscribe();
    const chatRequest = httpMock.expectOne(environment.chatApiUrl);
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
    const similarPath = `${environment.chatApiUrl}/history`;
    http.get(similarPath).subscribe();
    const similarRequest = httpMock.expectOne(similarPath);
    expect(similarRequest.request.headers.has('Authorization')).toBeFalse();
    similarRequest.flush({});

    const externalUrl = `https://example.invalid${environment.chatApiUrl}`;
    http.get(externalUrl).subscribe();
    const externalRequest = httpMock.expectOne(externalUrl);
    expect(externalRequest.request.headers.has('Authorization')).toBeFalse();
    externalRequest.flush({});
  });

  it('deja pasar el chat sin Bearer cuando la autenticación local está pausada', () => {
    const requiredGetter = Object.getOwnPropertyDescriptor(
      auth,
      'authenticationRequired',
    )?.get as jasmine.Spy;
    requiredGetter.and.returnValue(false);

    http.post(environment.chatApiUrl, {}).subscribe();
    const chatRequest = httpMock.expectOne(environment.chatApiUrl);

    expect(chatRequest.request.headers.has('Authorization')).toBeFalse();
    expect(auth.getAccessToken).not.toHaveBeenCalled();
    chatRequest.flush({});
  });

  it('expira la sesión local cuando el chat responde 401', () => {
    let receivedError: HttpErrorResponse | undefined;
    http.post(environment.chatApiUrl, {}).subscribe({
      error: (error: HttpErrorResponse) => receivedError = error,
    });
    httpMock.expectOne(environment.chatApiUrl).flush(
      {},
      { status: 401, statusText: 'Unauthorized' },
    );

    expect(receivedError?.status).toBe(401);
    expect(auth.expireSession).toHaveBeenCalledTimes(1);
  });
});
