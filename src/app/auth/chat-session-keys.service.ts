import { Injectable } from '@angular/core';
import { AbstractSecurityStorage } from 'angular-auth-oidc-client';

import { CHAT_AUTH_CONFIG_ID } from './chat-auth.config';

/** OIKOS-compatible key names; OIDC keeps its validation state per tab. */
@Injectable({ providedIn: 'root' })
export class ChatSessionKeysService {
  private static readonly keys = ['access_token', 'expires_at', 'expires_in', 'id_token', 'state'] as const;
  private currentToken = '';

  constructor(private readonly oidcStorage: AbstractSecurityStorage) {}

  save(accessToken: string, idToken: string, callbackState = ''): void {
    try {
      const saved = JSON.parse(this.oidcStorage.read(CHAT_AUTH_CONFIG_ID) ?? '{}') as {
        access_token_expires_at?: number;
      };
      const expiresAt = Number(saved.access_token_expires_at);
      if (!accessToken || !idToken || !Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
        this.clear();
        return;
      }
      const state = callbackState || window.localStorage.getItem('state') || '';
      window.localStorage.removeItem('catalogo_chat_keys_owner');
      window.localStorage.setItem('access_token', accessToken);
      window.localStorage.setItem('id_token', idToken);
      window.localStorage.setItem('expires_at', new Date(expiresAt).toString());
      window.localStorage.setItem('expires_in', String(Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000))));
      window.localStorage.setItem('state', state);
      this.currentToken = accessToken;
    } catch {
      // If storage is blocked, the OIDC library remains the source of truth.
    }
  }

  clear(): void {
    try {
      // A different tab has its own sessionStorage. Do not erase its still-valid
      // global keys when this tab starts without an OIDC session.
      const oidc = JSON.parse(this.oidcStorage.read(CHAT_AUTH_CONFIG_ID) ?? '{}') as {
        authzData?: string;
        authnResult?: { access_token?: string };
      };
      const token = this.currentToken || oidc.authzData || oidc.authnResult?.access_token;
      const stored = window.localStorage.getItem('access_token');
      const expiresAt = Date.parse(window.localStorage.getItem('expires_at') ?? '');
      if (stored && (stored === token || (Number.isFinite(expiresAt) && expiresAt <= Date.now()))) {
        for (const key of ChatSessionKeysService.keys) window.localStorage.removeItem(key);
      }
      window.localStorage.removeItem('catalogo_chat_keys_owner');
    } catch {
      // Storage can be unavailable in private or restricted contexts.
    }
    this.currentToken = '';
  }
}
