import { ChatAuthStorageService } from './chat-auth-storage.service';

describe('ChatAuthStorageService', () => {
  const configKey = 'catalogo-chat';
  const sessionKey = `catalogo_chat_oidc_flow:${configKey}`;

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it('mantiene tokens en memoria y persiste solo el estado necesario para PKCE', () => {
    const storage = new ChatAuthStorageService();
    storage.write(configKey, JSON.stringify({
      authNonce: 'nonce-value',
      authStateControl: 'state-value',
      codeVerifier: 'pkce-verifier',
      storageCodeFlowInProgress: true,
      authzData: 'access-token',
      idToken: 'id-token',
      refreshToken: 'refresh-token',
    }));

    const persisted = window.sessionStorage.getItem(sessionKey) ?? '';
    expect(storage.read(configKey)).toContain('access-token');
    expect(persisted).toContain('pkce-verifier');
    expect(persisted).toContain('state-value');
    expect(persisted).not.toContain('access-token');
    expect(persisted).not.toContain('id-token');
    expect(persisted).not.toContain('refresh-token');
    expect(window.localStorage.length).toBe(0);
  });

  it('tras una recarga recupera el callback pero no recupera tokens', () => {
    const initialStorage = new ChatAuthStorageService();
    initialStorage.write(configKey, JSON.stringify({
      authNonce: 'nonce-value',
      authStateControl: 'state-value',
      codeVerifier: 'pkce-verifier',
      authzData: 'access-token',
    }));

    const storageAfterReload = new ChatAuthStorageService();
    const recovered = storageAfterReload.read(configKey) ?? '';

    expect(recovered).toContain('pkce-verifier');
    expect(recovered).not.toContain('access-token');
  });

  it('limpia tanto memoria como estado temporal del callback', () => {
    const storage = new ChatAuthStorageService();
    storage.write(configKey, JSON.stringify({ codeVerifier: 'pkce-verifier' }));

    storage.clear();

    expect(storage.read(configKey)).toBeNull();
    expect(window.sessionStorage.getItem(sessionKey)).toBeNull();
  });
});
