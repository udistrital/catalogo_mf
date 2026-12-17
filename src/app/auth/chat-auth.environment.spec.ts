import { environment } from '../../environments/environment';
import { chatAuthFromEnvironment, isChatAuthConfigured } from './chat-auth.config';

describe('chat OIDC environment', () => {
  it('utiliza el flujo implícito de Polux solo al iniciar el chat', () => {
    const config = chatAuthFromEnvironment({
      ...environment,
      TOKEN: { ...environment.TOKEN, RESPONSE_TYPE: 'id_token token' },
    });
    expect(config.responseType).toBe('id_token token');
    expect(config.clientId).toBe(environment.TOKEN.CLIENTE_ID);
    expect(isChatAuthConfigured(config)).toBeTrue();
  });

  it('no activa el chat con otro flujo ni sin Client ID', () => {
    const config = chatAuthFromEnvironment({
      ...environment,
      TOKEN: { ...environment.TOKEN, RESPONSE_TYPE: 'code', CLIENTE_ID: '' },
    });
    expect(isChatAuthConfigured(config)).toBeFalse();
    expect(isChatAuthConfigured({ ...config, clientId: 'otro-cliente' })).toBeFalse();
  });
});
