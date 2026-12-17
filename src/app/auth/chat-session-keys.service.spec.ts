import { AbstractSecurityStorage } from 'angular-auth-oidc-client';
import { ChatSessionKeysService } from './chat-session-keys.service';

describe('ChatSessionKeysService', () => {
  let expiresAt: number;
  let service: ChatSessionKeysService;

  beforeEach(() => {
    localStorage.clear();
    expiresAt = Date.now() + 60000;
    service = new ChatSessionKeysService({
      read: () => JSON.stringify({ access_token_expires_at: expiresAt }),
    } as unknown as AbstractSecurityStorage);
  });

  afterEach(() => localStorage.clear());

  it('expone las cinco claves esperadas solo tras validación OIDC', () => {
    service.save('synthetic-access', 'synthetic-id', 'verified-state');
    expect(localStorage.getItem('access_token')).toBe('synthetic-access');
    expect(localStorage.getItem('id_token')).toBe('synthetic-id');
    expect(localStorage.getItem('state')).toBe('verified-state');
    expect(Math.abs(new Date(localStorage.getItem('expires_at') ?? '').getTime() - expiresAt)).toBeLessThan(1000);
    expect(Number(localStorage.getItem('expires_in'))).toBeGreaterThan(0);
  });

  it('conserva el state validado tras recargar y actualiza el tiempo restante', () => {
    service.save('synthetic-access', 'synthetic-id', 'verified-state');
    service = new ChatSessionKeysService({
      read: () => JSON.stringify({ access_token_expires_at: expiresAt }),
    } as unknown as AbstractSecurityStorage);
    service.save('synthetic-access', 'synthetic-id');
    expect(localStorage.getItem('state')).toBe('verified-state');
  });

  it('elimina las claves al salir y retira la marca antigua', () => {
    localStorage.setItem('catalogo_chat_keys_owner', 'catalogo-chat');
    service.save('synthetic-access', 'synthetic-id', 'verified-state');
    expect(localStorage.getItem('catalogo_chat_keys_owner')).toBeNull();
    service.clear();
    expect(localStorage.getItem('access_token')).toBeNull();
    expect(localStorage.getItem('id_token')).toBeNull();
    expect(localStorage.getItem('expires_at')).toBeNull();
    expect(localStorage.getItem('expires_in')).toBeNull();
    expect(localStorage.getItem('state')).toBeNull();
    expect(localStorage.getItem('catalogo_chat_keys_owner')).toBeNull();
  });

  it('no borra el login vigente de otra pestaña al iniciar anónima', () => {
    localStorage.setItem('access_token', 'token-from-another-tab');
    localStorage.setItem('expires_at', new Date(expiresAt).toString());
    service.clear();
    expect(localStorage.getItem('access_token')).toBe('token-from-another-tab');
  });

  it('rechaza una sesión expirada antes de publicar tokens', () => {
    expiresAt = Date.now() - 1000;
    service.save('synthetic-access', 'synthetic-id');
    expect(localStorage.getItem('access_token')).toBeNull();
  });
});
