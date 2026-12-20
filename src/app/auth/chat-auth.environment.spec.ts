import { environment } from '../../environments/environment';
import { chatAuthFromEnvironment, isChatAuthConfigured } from './chat-auth.config';

describe('chat OIDC environment', () => {
  const rootToken = {
    AUTORIZATION_URL: 'https://auth.example.test/oauth2/authorize',
    CLIENTE_ID: 'catalogo-test',
    RESPONSE_TYPE: 'id_token token',
    SCOPE: 'openid',
    REDIRECT_URL: 'http://localhost:4200/',
    SIGN_OUT_URL: 'https://auth.example.test/oidc/logout',
    SIGN_OUT_REDIRECT_URL: 'http://localhost:4200/',
    AUTENTICACION_MID: '',
  };

  it('utiliza la configuración OIDC entregada por el root, nunca la del microcliente', () => {
    const config = chatAuthFromEnvironment({
      ...environment,
      TOKEN: rootToken,
    });
    expect(config.responseType).toBe('id_token token');
    expect(config.clientId).toBe(rootToken.CLIENTE_ID);
    expect(isChatAuthConfigured(config)).toBeTrue();
  });

  it('no autentica el build standalone sin root', () => {
    expect(isChatAuthConfigured(chatAuthFromEnvironment(environment))).toBeFalse();
  });

  it('no activa el chat con otro flujo ni sin Client ID', () => {
    const config = chatAuthFromEnvironment({
      ...environment,
      TOKEN: { ...rootToken, RESPONSE_TYPE: 'code', CLIENTE_ID: '' },
    });
    expect(isChatAuthConfigured(config)).toBeFalse();
    expect(isChatAuthConfigured({ ...config, clientId: 'otro-cliente' })).toBeFalse();
  });
});
