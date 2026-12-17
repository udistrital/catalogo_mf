import { TestBed } from '@angular/core/testing';
import { AbstractSecurityStorage, OidcSecurityService } from 'angular-auth-oidc-client';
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
    responseType: 'id_token token',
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
        { provide: AbstractSecurityStorage, useValue: {
          read: () => JSON.stringify({ access_token_expires_at: Date.now() + 60000 }),
        } },
      ],
    });
  });

  it('acepta un callback implícito únicamente cuando recibe access token', async () => {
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

  it('aísla el historial mediante una huella de la identidad OIDC validada', async () => {
    const payload = btoa(JSON.stringify({
      iss: configuredAuth.authority, sub: 'user-1', aud: configuredAuth.clientId,
    })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    oidc.checkAuth.and.returnValue(of({
      isAuthenticated: true, accessToken: 'synthetic-access',
      idToken: `header.${payload}.signature`, userData: null,
    }));
    const service = TestBed.inject(ChatAuthService);
    await service.initialize();
    expect(service.conversationIdentity).toMatch(/^[a-f0-9]{64}$/);
    expect(service.conversationIdentity).not.toContain('user-1');
    oidc.logoff.and.returnValue(of(null));
    service.logout();
    expect(service.conversationIdentity).toBeNull();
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

  it('cierra automáticamente una sesión cuyo access token ya expiró', async () => {
    TestBed.overrideProvider(AbstractSecurityStorage, {
      useValue: { read: () => JSON.stringify({ access_token_expires_at: Date.now() - 1000 }) },
    });
    oidc.checkAuth.and.returnValue(of({
      isAuthenticated: true,
      accessToken: 'expired-synthetic-token',
      idToken: 'id-token',
      userData: null,
    }));
    const service = TestBed.inject(ChatAuthService);

    await service.initialize();

    expect(service.snapshot.status).toBe('expired');
    expect(oidc.logoffLocal).toHaveBeenCalledWith('catalogo-chat');
  });

  it('limpia los tokens del fragmento al terminar el callback implícito', async () => {
    const previousUrl = window.location.href;
    const redirectUrl = `${window.location.origin}/`;
    TestBed.overrideProvider(CHAT_AUTH_CONFIG, {
      useValue: { ...configuredAuth, redirectUrl },
    });
    oidc.checkAuth.and.returnValue(of({
      isAuthenticated: true,
      accessToken: 'user-access-token',
      idToken: 'user-id-token',
      userData: null,
    }));
    try {
      window.history.replaceState(null, '', '#access_token=user-access-token&id_token=user-id-token&state=test');
      const service = TestBed.inject(ChatAuthService);
      await service.initialize();
      expect(oidc.checkAuth).toHaveBeenCalled();
      expect(service.snapshot.status).toBe('authenticated');
      expect(window.location.hash).toBe('');
    } finally {
      window.history.replaceState(null, '', previousUrl);
    }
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

  it('bloquea un cliente sin ID sin pedir token de aplicación', async () => {
    TestBed.overrideProvider(CHAT_AUTH_CONFIG, {
      useValue: { ...configuredAuth, clientId: '' },
    });
    const fetchSpy = spyOn(window, 'fetch');
    const service = TestBed.inject(ChatAuthService);
    await service.initialize();
    service.login();
    expect(service.snapshot.status).toBe('misconfigured');
    expect(service.canLogin).toBeFalse();
    expect(oidc.authorize).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
