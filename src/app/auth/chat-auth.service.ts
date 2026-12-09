import { inject, Injectable, OnDestroy } from '@angular/core';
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
  private readonly stateSubject = new BehaviorSubject<ChatAuthState>({
    status: 'initializing',
    errorKey: '',
  });
  private readonly sessionEventSubject = new Subject<ChatAuthSessionEvent>();
  private initialization?: Promise<void>;

  readonly state$ = this.stateSubject.asObservable();
  readonly sessionEvents$ = this.sessionEventSubject.asObservable();

  get snapshot(): ChatAuthState {
    return this.stateSubject.value;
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

    if (!this.authenticationRequired) {
      this.setState('authenticated');
      this.sessionEventSubject.next('authenticated');
      this.initialization = Promise.resolve();
      return this.initialization;
    }

    if (!this.canLogin || !this.oidc) {
      this.setState('misconfigured', 'CHAT.AUTH.CONFIGURATION');
      this.initialization = Promise.resolve();
      return this.initialization;
    }

    this.setState('initializing');
    this.initialization = firstValueFrom(
      this.oidc.checkAuth(window.location.href, CHAT_AUTH_CONFIG_ID).pipe(take(1)),
    ).then((result) => {
      if (result.isAuthenticated && result.accessToken) {
        this.setState('authenticated');
        this.sessionEventSubject.next('authenticated');
        return;
      }

      if (result.errorMessage) {
        this.setState('error', 'CHAT.AUTH.CALLBACK_ERROR');
        return;
      }
      this.setState('anonymous');
    }).catch(() => {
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

    this.oidc?.logoffLocal(CHAT_AUTH_CONFIG_ID);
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
    this.stateSubject.complete();
    this.sessionEventSubject.complete();
  }

  private setState(status: ChatAuthStatus, errorKey = ''): void {
    this.stateSubject.next({ status, errorKey });
  }

  private removeResumeMarker(): void {
    try {
      window.sessionStorage.removeItem(ChatAuthService.resumeChatKey);
    } catch {
      // No hay estado persistente que limpiar.
    }
  }
}
