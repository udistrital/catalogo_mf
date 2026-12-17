import { Injectable } from '@angular/core';
import { CatalogoChatSource } from './catalogo-chat.service';

export interface StoredChatMessage {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  sources: CatalogoChatSource[];
}

export interface StoredChatConversation {
  sessionId: string;
  messages: StoredChatMessage[];
}

@Injectable({ providedIn: 'root' })
export class ChatConversationStore {
  static readonly key = 'catalogo_chat_conversation:v1';
  private static readonly legacySessionKey = 'catalogo_chat_session_id';
  private static readonly ttlMs = 8 * 60 * 60 * 1000;
  private static readonly maxMessages = 80;
  private static readonly maxBytes = 256 * 1024;
  private static readonly encoder = new TextEncoder();

  read(identity: string | null): StoredChatConversation | null {
    if (!identity) {
      this.clear();
      return null;
    }
    try {
      const raw = sessionStorage.getItem(ChatConversationStore.key);
      if (!raw) return null;
      if (ChatConversationStore.encoder.encode(raw).length > ChatConversationStore.maxBytes) throw new Error();
      const value = JSON.parse(raw) as Record<string, unknown>;
      const updated = value['updatedAt'];
      if (value['version'] !== 1 || value['identity'] !== identity
        || typeof updated !== 'number' || updated > Date.now() + 60000
        || Date.now() - updated > ChatConversationStore.ttlMs
        || !this.isUuidV4(value['sessionId']) || !Array.isArray(value['messages'])
        || value['messages'].length > ChatConversationStore.maxMessages) throw new Error();
      let previousId = 0;
      const messages: StoredChatMessage[] = value['messages'].map((item: unknown) => {
        if (!item || typeof item !== 'object') throw new Error();
        const message = item as Partial<StoredChatMessage>;
        if (!Number.isSafeInteger(message.id) || (message.id ?? 0) <= previousId
          || (message.role !== 'user' && message.role !== 'assistant')
          || typeof message.text !== 'string' || !message.text.trim()
          || message.text.length > 12000 || !Array.isArray(message.sources)
          || message.sources.length > 20) throw new Error();
        previousId = message.id!;
        const sources = message.sources.map((source) => {
          if (!this.validSource(source)) throw new Error();
          return { titulo: source.titulo, url: source.url };
        });
        return { id: message.id!, role: message.role, text: message.text, sources };
      });
      return { sessionId: value['sessionId'] as string, messages };
    } catch {
      this.clear();
      return null;
    }
  }

  write(identity: string | null, conversation: StoredChatConversation): boolean {
    if (!identity || !this.isUuidV4(conversation.sessionId)) return false;
    try {
      // Drop oldest messages when the bounded current conversation grows too large.
      const messages = conversation.messages.slice(-ChatConversationStore.maxMessages);
      let raw = '';
      do {
        raw = JSON.stringify({ version: 1, identity, updatedAt: Date.now(),
          sessionId: conversation.sessionId, messages });
        if (ChatConversationStore.encoder.encode(raw).length <= ChatConversationStore.maxBytes) break;
        messages.shift();
      } while (messages.length);
      if (ChatConversationStore.encoder.encode(raw).length > ChatConversationStore.maxBytes) {
        this.clear();
        return false;
      }
      sessionStorage.setItem(ChatConversationStore.key, raw);
      sessionStorage.removeItem(ChatConversationStore.legacySessionKey);
      return true;
    } catch {
      this.clear();
      return false;
    }
  }

  clear(): void {
    try {
      sessionStorage.removeItem(ChatConversationStore.key);
      sessionStorage.removeItem(ChatConversationStore.legacySessionKey);
    } catch {
      // No persistent history is available when browser storage is blocked.
    }
  }

  private isUuidV4(value: unknown): value is string {
    return typeof value === 'string'
      && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
  }

  private validSource(source: unknown): source is CatalogoChatSource {
    if (!source || typeof source !== 'object') return false;
    const item = source as Partial<CatalogoChatSource>;
    if (typeof item.titulo !== 'string' || !item.titulo.trim() || item.titulo.length > 200
      || typeof item.url !== 'string' || item.url.length > 2048) return false;
    try {
      const url = new URL(item.url);
      return url.protocol === 'https:' && !url.username && !url.password
        && (!url.port || url.port === '443')
        && ['udistrital.edu.co', 'portaloas.udistrital.edu.co'].some(
          (host) => url.hostname === host || url.hostname.endsWith(`.${host}`));
    } catch {
      return false;
    }
  }
}
