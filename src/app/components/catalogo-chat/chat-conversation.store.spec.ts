import { ChatConversationStore } from './chat-conversation.store';

describe('ChatConversationStore', () => {
  let store: ChatConversationStore;
  const identity = 'validated-identity-fingerprint';
  const sessionId = '00000000-0000-4000-8000-000000000000';
  const conversation = () => ({ sessionId, messages: [
    { id: 1, role: 'user' as const, text: 'Primera consulta', sources: [] },
    { id: 2, role: 'assistant' as const, text: 'Respuesta',
      sources: [{ titulo: 'Universidad', url: 'https://www.udistrital.edu.co/info' }] },
  ] });

  beforeEach(() => {
    store = new ChatConversationStore();
    sessionStorage.clear();
  });
  afterEach(() => sessionStorage.clear());

  it('restaura emisor, orden, fuentes seguras y el mismo session_id', () => {
    expect(store.write(identity, conversation())).toBeTrue();
    expect(new ChatConversationStore().read(identity)).toEqual(conversation());
    expect(localStorage.getItem(ChatConversationStore.key)).toBeNull();
  });

  it('no entrega datos a otra identidad ni a una sesión sin identidad verificada', () => {
    store.write(identity, conversation());
    expect(store.read('another-account')).toBeNull();
    expect(store.read(identity)).toBeNull();
    store.write(identity, conversation());
    expect(store.read(null)).toBeNull();
  });

  it('rechaza estado corrupto, vencido, sobredimensionado y fuentes peligrosas', () => {
    for (const payload of [
      '{',
      JSON.stringify({ version: 1, identity, updatedAt: Date.now() - 9 * 60 * 60 * 1000,
        ...conversation() }),
      'a'.repeat(260 * 1024),
      JSON.stringify({ version: 1, identity, updatedAt: Date.now(), sessionId,
        messages: [{ id: 1, role: 'assistant', text: 'No seguro',
          sources: [{ titulo: 'Sitio', url: 'javascript:alert(1)' }] }] }),
    ]) {
      sessionStorage.setItem(ChatConversationStore.key, payload);
      expect(store.read(identity)).toBeNull();
      expect(sessionStorage.getItem(ChatConversationStore.key)).toBeNull();
    }
  });

  it('tolera cuota llena o almacenamiento bloqueado sin lanzar errores', () => {
    spyOn(sessionStorage, 'setItem').and.throwError('QuotaExceededError');
    expect(store.write(identity, conversation())).toBeFalse();
    expect(store.read(identity)).toBeNull();
  });

  it('descarta el session_id antiguo sin historial/identidad', () => {
    sessionStorage.setItem('catalogo_chat_session_id', sessionId);
    expect(store.read(null)).toBeNull();
    expect(sessionStorage.getItem('catalogo_chat_session_id')).toBeNull();
  });
});
