import { TestBed } from '@angular/core/testing';
import { OidcSecurityService } from 'angular-auth-oidc-client';
import { of, throwError } from 'rxjs';

import {
  CHAT_AUTH_CONFIG,
  CHAT_OIDC_SERVICE,
  ChatAuthConfig,
} from './chat-auth.config';
import { ChatAuthService } from './chat-auth.service';

describe('ChatAuthService', () => {
  const configuredAuth: ChatAuthConfig = {
    required: true,
    authority: 'https://issuer.example/oauth2/token',
    discoveryUrl: 'https://issuer.example/.well-known/openid-configuration',
    authorizationEndpoint: 'https://issuer.example/oauth2/authorize',
    tokenEndpoint: 'https://issuer.example/oauth2/token',
    userInfoEndpoint: 'https://issuer.example/oauth2/userinfo',
    jwksUri: 'https://issuer.example/oauth2/jwks',
    endSessionEndpoint: 'https://issuer.example/oidc/logout',
    revocationEndpoint: 'https://issuer.example/oauth2/revoke',
    clientId: 'catalogo-test-client',
    scope: 'openid catalogo.chat',
    responseType: 'code',
    redirectUrl: 'http://localhost:4200/',
    postLogoutRedirectUri: 'http://localhost:4200/',
  };

  let oidc: jasmine.SpyObj<OidcSecurityService>;

  beforeEach(() => {
    window.sessionStorage.clear();
    oidc = jasmine.createSpyObj<OidcSecurityService>('OidcSecurityService', [
      'checkAuth',
      'authorize',
      'getAccessToken',
      'logoff',
      'logoffLocal',
    ]);
    TestBed.configureTestingModule({
      providers: [
        ChatAuthService,
        { provide: CHAT_AUTH_CONFIG, useValue: configuredAuth },
        { provide: CHAT_OIDC_SERVICE, useValue: oidc },
      ],
    });
  });

  it('acepta un callback Code + PKCE únicamente cuando recibe access token', async () => {
    oidc.checkAuth.and.returnValue(of({
      isAuthenticated: true,
      accessToken: 'user-access-token',
      idToken: 'id-token-not-sent',
      userData: null,
    }));
    oidc.getAccessToken.and.returnValue(of('user-access-token'));
    const service = TestBed.inject(ChatAuthService);

    await service.initialize();
    let accessToken = '';
    service.getAccessToken().subscribe((token) => accessToken = token);

    expect(service.snapshot.status).toBe('authenticated');
    expect(accessToken).toBe('user-access-token');
    expect(oidc.checkAuth).toHaveBeenCalledWith(
      window.location.href,
      'catalogo-chat',
    );
  });

  it('queda anónimo tras una recarga sin tokens en memoria', async () => {
    oidc.checkAuth.and.returnValue(of({
      isAuthenticated: false,
      accessToken: '',
      idToken: '',
      userData: null,
    }));
    const service = TestBed.inject(ChatAuthService);

    await service.initialize();

    expect(service.snapshot.status).toBe('anonymous');
  });

  it('expone un error controlado cuando WSO2 cancela o falla el callback', async () => {
    oidc.checkAuth.and.returnValue(throwError(() => new Error('callback failed')));
    const service = TestBed.inject(ChatAuthService);

    await service.initialize();

    expect(service.snapshot).toEqual({
      status: 'error',
      errorKey: 'CHAT.AUTH.CALLBACK_ERROR',
    });
    expect(oidc.logoffLocal).toHaveBeenCalledWith('catalogo-chat');
  });

  it('marca el regreso al chat e inicia autorización institucional', () => {
    const service = TestBed.inject(ChatAuthService);

    service.login();

    expect(service.snapshot.status).toBe('authenticating');
    expect(oidc.authorize).toHaveBeenCalledWith('catalogo-chat');
    expect(service.consumeResumeChat()).toBeTrue();
  });

  it('limpia la sesión local y usa el endpoint OIDC al cerrar sesión', () => {
    oidc.logoff.and.returnValue(of(null));
    const service = TestBed.inject(ChatAuthService);

    service.logout();

    expect(service.snapshot.status).toBe('anonymous');
    expect(oidc.logoff).toHaveBeenCalledWith('catalogo-chat');
  });
});
