import { ChatAuthStorageService } from './chat-auth-storage.service';

describe('ChatAuthStorageService', () => {
  const configKey = 'catalogo-chat';
  const oidcKey = `catalogo_chat_oidc:${configKey}`;

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it('conserva el estado OIDC y access token tras un redirect o recarga', () => {
    const first = new ChatAuthStorageService();
    first.write(configKey, JSON.stringify({
      authNonce: 'nonce',
      authStateControl: 'state',
      authzData: 'synthetic-access-token',
      access_token_expires_at: Date.now() + 60000,
    }));
    const afterReload = new ChatAuthStorageService();
    expect(afterReload.read(configKey)).toContain('synthetic-access-token');
    expect(window.sessionStorage.getItem(oidcKey)).toContain('authStateControl');
    expect(window.localStorage.getItem(oidcKey)).toBeNull();
  });

  it('migra el estado antiguo sin dejar tokens duplicados en localStorage', () => {
    window.localStorage.setItem(oidcKey, JSON.stringify({ authzData: 'synthetic-access-token' }));
    const storage = new ChatAuthStorageService();
    expect(storage.read(configKey)).toContain('synthetic-access-token');
    expect(window.localStorage.getItem(oidcKey)).toBeNull();
    expect(window.sessionStorage.getItem(oidcKey)).toContain('synthetic-access-token');
  });

  it('borra solo el estado del chat y conserva otras aplicaciones al cerrar sesión', () => {
    window.localStorage.setItem('otra_aplicacion', 'no-tocar');
    const storage = new ChatAuthStorageService();
    storage.write(configKey, JSON.stringify({ authzData: 'synthetic-access-token' }));
    storage.clear();
    expect(storage.read(configKey)).toBeNull();
    expect(window.localStorage.getItem(oidcKey)).toBeNull();
    expect(window.sessionStorage.getItem(oidcKey)).toBeNull();
    expect(window.localStorage.getItem('otra_aplicacion')).toBe('no-tocar');
  });
});
