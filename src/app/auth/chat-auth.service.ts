import { inject, Injectable, OnDestroy } from '@angular/core';
import { AbstractSecurityStorage } from 'angular-auth-oidc-client';
import {
  BehaviorSubject,
  catchError,
  firstValueFrom,
  of,
  Subject,
  take,
} from 'rxjs';

import {
  CHAT_AUTH_CONFIG,
  CHAT_AUTH_CONFIG_ID,
  CHAT_OIDC_SERVICE,
  isChatAuthConfigured,
} from './chat-auth.config';
import { ChatSessionKeysService } from './chat-session-keys.service';
import { ChatConversationStore } from '../components/catalogo-chat/chat-conversation.store';

export type ChatAuthStatus =
  | 'initializing'
  | 'anonymous'
  | 'authenticating'
  | 'authenticated'
  | 'expired'
  | 'error'
  | 'misconfigured';

export interface ChatAuthState {
  status: ChatAuthStatus;
  errorKey: string;
}

export type ChatAuthSessionEvent = 'authenticated' | 'logout' | 'expired';

@Injectable({ providedIn: 'root' })
export class ChatAuthService implements OnDestroy {
  private static readonly resumeChatKey = 'catalogo_chat_resume_after_login';

  private readonly config = inject(CHAT_AUTH_CONFIG);
  private readonly oidc = inject(CHAT_OIDC_SERVICE, { optional: true });
  private readonly storage = inject(AbstractSecurityStorage, { optional: true });
  private readonly sessionKeys = inject(ChatSessionKeysService, { optional: true });
  private readonly conversations = inject(ChatConversationStore);
  private readonly stateSubject = new BehaviorSubject<ChatAuthState>({
    status: 'initializing',
    errorKey: '',
  });
  private readonly sessionEventSubject = new Subject<ChatAuthSessionEvent>();
  private initialization?: Promise<void>;
  private expiryTimer?: ReturnType<typeof setTimeout>;
  private identityFingerprint: string | null = null;
  private readonly checkExpiryOnFocus = () => {
    if (!document.hidden && this.snapshot.status === 'authenticated') this.scheduleExpiration();
  };

  readonly state$ = this.stateSubject.asObservable();
  readonly sessionEvents$ = this.sessionEventSubject.asObservable();

  get snapshot(): ChatAuthState {
    return this.stateSubject.value;
  }

  /** Only available after OIDC has validated the ID token, never from localStorage. */
  get conversationIdentity(): string | null {
    return this.identityFingerprint;
  }

  get canLogin(): boolean {
    return this.authenticationRequired
      && isChatAuthConfigured(this.config)
      && this.oidc !== null;
  }

  get authenticationRequired(): boolean {
    return this.config.required;
  }

  initialize(): Promise<void> {
    if (this.initialization) {
      return this.initialization;
    }

    if (!this.canLogin || !this.oidc) {
      this.setState('misconfigured', 'CHAT.AUTH.CONFIGURATION');
      this.initialization = Promise.resolve();
      return this.initialization;
    }

    this.setState('initializing');
    // Capture the callback for OIDC validation, then remove bearer tokens from
    // the address bar immediately instead of waiting for a JWKS/network request.
    const callbackUrl = window.location.href;
    const callback = new URL(callbackUrl);
    const expectedRedirect = new URL(this.config.redirectUrl);
    const implicitCallback = /(?:^|&)(?:access_token|id_token|error)=/.test(callback.hash.slice(1));
    this.clearCallbackParameters();
    if (implicitCallback && (callback.origin !== expectedRedirect.origin || callback.pathname !== expectedRedirect.pathname)) {
      this.sessionKeys?.clear();
      this.setState('error', 'CHAT.AUTH.CALLBACK_ERROR');
      this.initialization = Promise.resolve();
      return this.initialization;
    }
    this.initialization = firstValueFrom(
      this.oidc.checkAuth(callbackUrl, CHAT_AUTH_CONFIG_ID).pipe(take(1)),
    ).then(async (result) => {
      this.clearCallbackParameters();
      if (result.isAuthenticated && result.accessToken) {
        this.identityFingerprint = await this.fingerprintValidatedIdentity(result.idToken ?? '');
        this.setState('authenticated');
        this.scheduleExpiration();
        if (this.snapshot.status !== 'authenticated') return;
        this.sessionKeys?.save(result.accessToken, result.idToken ?? '',
          implicitCallback ? new URLSearchParams(callback.hash.slice(1)).get('state') ?? '' : '');
        document.addEventListener('visibilitychange', this.checkExpiryOnFocus);
        this.sessionEventSubject.next('authenticated');
        return;
      }

      if (result.errorMessage) {
        this.identityFingerprint = null;
        this.sessionKeys?.clear();
        this.oidc?.logoffLocal(CHAT_AUTH_CONFIG_ID);
        this.setState('error', 'CHAT.AUTH.CALLBACK_ERROR');
        return;
      }
      this.identityFingerprint = null;
      this.sessionKeys?.clear();
      this.oidc?.logoffLocal(CHAT_AUTH_CONFIG_ID);
      this.setState('anonymous');
    }).catch(() => {
      this.clearCallbackParameters();
      this.identityFingerprint = null;
      this.sessionKeys?.clear();
      this.oidc?.logoffLocal(CHAT_AUTH_CONFIG_ID);
      this.setState('error', 'CHAT.AUTH.CALLBACK_ERROR');
    });

    return this.initialization;
  }

  login(): void {
    if (!this.canLogin || !this.oidc) {
      this.setState('misconfigured', 'CHAT.AUTH.CONFIGURATION');
      return;
    }

    try {
      window.sessionStorage.setItem(ChatAuthService.resumeChatKey, 'true');
    } catch {
      this.setState('error', 'CHAT.AUTH.STORAGE_ERROR');
      return;
    }

    this.setState('authenticating');
    try {
      this.oidc.authorize(CHAT_AUTH_CONFIG_ID);
    } catch {
      this.removeResumeMarker();
      this.setState('error', 'CHAT.AUTH.LOGIN_ERROR');
    }
  }

  logout(): void {
    if (!this.authenticationRequired) {
      return;
    }

    this.removeResumeMarker();
    this.conversations.clear();
    this.identityFingerprint = null;
    this.sessionKeys?.clear();
    this.clearExpirationTimer();
    this.sessionEventSubject.next('logout');
    this.setState('anonymous');

    if (!this.oidc) {
      return;
    }

    this.oidc.logoff(CHAT_AUTH_CONFIG_ID).pipe(
      take(1),
      catchError(() => {
        this.oidc?.logoffLocal(CHAT_AUTH_CONFIG_ID);
        return of(null);
      }),
    ).subscribe();
  }

  expireSession(): void {
    if (!this.authenticationRequired) {
      return;
    }

    this.conversations.clear();
    this.identityFingerprint = null;
    this.sessionKeys?.clear();
    this.oidc?.logoffLocal(CHAT_AUTH_CONFIG_ID);
    this.clearExpirationTimer();
    this.removeResumeMarker();
    this.setState('expired', 'CHAT.AUTH.EXPIRED');
    this.sessionEventSubject.next('expired');
  }

  getAccessToken() {
    if (this.snapshot.status !== 'authenticated' || !this.oidc) {
      return of('');
    }
    return this.oidc.getAccessToken(CHAT_AUTH_CONFIG_ID).pipe(take(1));
  }

  private clearCallbackParameters(): void {
    const url = new URL(window.location.href);
    const callbackKeys = ['code', 'state', 'session_state', 'error', 'error_description'];
    const hasQueryCallback = callbackKeys.some((key) => url.searchParams.has(key));
    const hasImplicitCallback = /(?:^|&)(?:access_token|id_token|error)=/.test(url.hash.slice(1));
    if (!hasQueryCallback && !hasImplicitCallback) {
      return;
    }
    for (const key of callbackKeys) {
      url.searchParams.delete(key);
    }
    // Never leave bearer tokens in the address bar, browser history or a shared URL.
    window.history.replaceState(window.history.state, '', url.pathname + url.search + (hasImplicitCallback ? '' : url.hash));
  }

  consumeResumeChat(): boolean {
    try {
      const shouldResume = window.sessionStorage.getItem(
        ChatAuthService.resumeChatKey,
      ) === 'true';
      window.sessionStorage.removeItem(ChatAuthService.resumeChatKey);
      return shouldResume;
    } catch {
      return false;
    }
  }

  ngOnDestroy(): void {
    this.clearExpirationTimer();
    document.removeEventListener('visibilitychange', this.checkExpiryOnFocus);
    this.stateSubject.complete();
    this.sessionEventSubject.complete();
  }

  private setState(status: ChatAuthStatus, errorKey = ''): void {
    this.stateSubject.next({ status, errorKey });
    window.dispatchEvent(new CustomEvent('catalogo-chat-state', { detail: { status } }));
  }

  private scheduleExpiration(): void {
    this.clearExpirationTimer();
    if (!this.storage) return;
    let expiresAt: number;
    try {
      const saved = JSON.parse(this.storage.read(CHAT_AUTH_CONFIG_ID) ?? '{}') as { access_token_expires_at?: number };
      expiresAt = Number(saved.access_token_expires_at);
    } catch {
      expiresAt = 0;
    }
    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
      this.expireSession();
      return;
    }
    this.expiryTimer = setTimeout(() => this.scheduleExpiration(), Math.min(expiresAt - Date.now(), 2147483647));
  }

  private clearExpirationTimer(): void {
    if (this.expiryTimer) clearTimeout(this.expiryTimer);
    this.expiryTimer = undefined;
  }

  private removeResumeMarker(): void {
    try {
      window.sessionStorage.removeItem(ChatAuthService.resumeChatKey);
    } catch {
      // No hay estado persistente que limpiar.
    }
  }

  private async fingerprintValidatedIdentity(idToken: string): Promise<string | null> {
    try {
      const payload = idToken.split('.')[1];
      if (!payload) return null;
      const claims = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as {
        iss?: unknown; sub?: unknown; aud?: unknown;
      };
      if (typeof claims.iss !== 'string' || typeof claims.sub !== 'string'
        || !claims.iss || !claims.sub || !window.crypto?.subtle) return null;
      const audience = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
      if (!audience.includes(this.config.clientId)) return null;
      const input = new TextEncoder().encode(JSON.stringify([
        claims.iss, claims.sub, this.config.clientId, this.config.redirectUrl,
      ]));
      const digest = await window.crypto.subtle.digest('SHA-256', input);
      return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
    } catch {
      return null;
    }
  }
}
