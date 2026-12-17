import { Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { Subscription } from 'rxjs';

import {
  ChatAuthService,
  ChatAuthState,
} from '../../auth/chat-auth.service';
import {
  CatalogoChatRequestError,
  CatalogoChatService,
  CatalogoChatSource,
} from './catalogo-chat.service';

interface ChatMessage {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  sources: CatalogoChatSource[];
}

@Component({
  selector: 'app-catalogo-chat',
  imports: [FormsModule, TranslatePipe],
  templateUrl: './catalogo-chat.component.html',
  styleUrl: './catalogo-chat.component.scss',
})
export class CatalogoChatComponent implements OnInit, OnDestroy {
  private static readonly sessionStorageKey = 'catalogo_chat_session_id';

  @ViewChild('messageInput') private messageInput?: ElementRef<HTMLTextAreaElement>;
  @ViewChild('messagesContainer') private messagesContainer?: ElementRef<HTMLDivElement>;
  @ViewChild('toggleButton') private toggleButton?: ElementRef<HTMLButtonElement>;
  @ViewChild('loginButton') private loginButton?: ElementRef<HTMLButtonElement>;
  @ViewChild('closeButton') private closeButton?: ElementRef<HTMLButtonElement>;

  readonly maxMessageLength = 1000;

  isOpen = true;
  isSending = false;
  sessionReady = true;
  message = '';
  messages: ChatMessage[] = [];
  errorNotice = '';
  errorNoticeKey = '';
  canRetry = false;
  authState: ChatAuthState = { status: 'initializing', errorKey: '' };

  private messageSequence = 0;
  private sessionId = '';
  private failedMessage = '';
  private shouldStickToBottom = true;
  private requestSubscription?: Subscription;
  private authSubscription?: Subscription;
  private previousAuthStatus = '';
  private readonly onHeaderLogin = () => this.auth.login();
  private readonly onHeaderLogout = () => this.auth.logout();

  constructor(
    private readonly chatService: CatalogoChatService,
    readonly auth: ChatAuthService,
  ) {}

  get isAuthenticated(): boolean {
    return this.authState.status === 'authenticated';
  }

  get isAuthBusy(): boolean {
    return ['initializing', 'authenticating'].includes(this.authState.status);
  }

  ngOnInit(): void {
    window.addEventListener('catalogo-chat-login', this.onHeaderLogin);
    window.addEventListener('catalogo-chat-logout', this.onHeaderLogout);
    this.authSubscription = this.auth.state$.subscribe((state) => {
      this.authState = state;
      if (
        state.status === 'authenticated'
        && this.previousAuthStatus !== 'authenticated'
      ) {
        this.startSession(true);
        if (this.auth.consumeResumeChat()) {
          this.isOpen = true;
        }
        window.setTimeout(() => this.focusInput());
      } else if (state.status !== 'authenticated') {
        this.clearConversation();
        if (
          ['anonymous', 'error', 'expired', 'misconfigured'].includes(state.status)
          && this.auth.consumeResumeChat()
        ) {
          this.isOpen = true;
          window.setTimeout(() => this.focusPrimaryAction());
        }
      }
      this.previousAuthStatus = state.status;
    });
    void this.auth.initialize().then(() => window.dispatchEvent(new Event('catalogo-chat-ready')));
  }

  ngOnDestroy(): void {
    window.removeEventListener('catalogo-chat-login', this.onHeaderLogin);
    window.removeEventListener('catalogo-chat-logout', this.onHeaderLogout);
    this.requestSubscription?.unsubscribe();
    this.authSubscription?.unsubscribe();
  }

  openChat(): void {
    this.isOpen = true;
    window.setTimeout(() => this.focusPrimaryAction());
  }

  closeChat(): void {
    window.dispatchEvent(new Event('catalogo-chat-home'));
  }

  onPanelKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.closeChat();
    }
  }

  onComposerKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      this.sendCurrentMessage();
    }
  }

  onMessageInput(): void {
    this.resizeMessageInput();
  }

  onMessagesScroll(): void {
    const container = this.messagesContainer?.nativeElement;
    if (!container) {
      return;
    }
    const distanceFromBottom = container.scrollHeight
      - container.scrollTop
      - container.clientHeight;
    this.shouldStickToBottom = distanceFromBottom < 80;
  }

  sendCurrentMessage(): void {
    this.sendMessage(this.message, true);
  }

  retryLastMessage(): void {
    if (this.failedMessage) {
      this.sendMessage(this.failedMessage, false);
    }
  }

  newConversation(): void {
    if (!this.isAuthenticated) {
      return;
    }
    this.requestSubscription?.unsubscribe();
    this.isSending = false;
    this.startSession(true);
    window.setTimeout(() => this.focusInput());
  }

  login(): void {
    this.auth.login();
  }

  logout(): void {
    this.auth.logout();
  }

  sourceDomain(url: string): string {
    try {
      return new URL(url).hostname.replace(/^www\./, '');
    } catch {
      return '';
    }
  }

  private sendMessage(rawMessage: string, addUserMessage: boolean): void {
    const cleanMessage = rawMessage.trim();
    if (
      !cleanMessage
      || cleanMessage.length > this.maxMessageLength
      || this.isSending
      || !this.sessionReady
      || !this.isAuthenticated
    ) {
      return;
    }

    if (addUserMessage) {
      this.addMessage('user', cleanMessage, []);
      this.message = '';
      this.shouldStickToBottom = true;
      window.setTimeout(() => this.resizeMessageInput());
    }
    this.isSending = true;
    this.errorNotice = '';
    this.errorNoticeKey = '';
    this.canRetry = false;
    const requestSessionId = this.sessionId;

    this.requestSubscription = this.chatService.sendMessage(
      cleanMessage,
      requestSessionId,
    ).subscribe({
      next: (response) => {
        if (this.sessionId !== requestSessionId) {
          return;
        }
        this.addMessage('assistant', response.respuesta, response.fuentes);
        this.isSending = false;
        this.failedMessage = '';
        this.scrollToLatestMessage();
        if (this.shouldStickToBottom) {
          this.focusInput();
        }
      },
      error: (error: CatalogoChatRequestError) => {
        if (this.sessionId !== requestSessionId) {
          return;
        }
        this.isSending = false;
        this.failedMessage = cleanMessage;
        this.errorNotice = error.userMessage || 'No fue posible consultar el asistente.';
        this.errorNoticeKey = error.translationKey;
        this.canRetry = error.retryable;
        this.scrollToLatestMessage();
      },
    });
    this.scrollToLatestMessage(true);
  }

  private startSession(forceNew: boolean): void {
    this.errorNotice = '';
    this.errorNoticeKey = '';
    this.canRetry = false;
    this.failedMessage = '';
    this.message = '';
    this.messages = [];
    this.shouldStickToBottom = true;

    try {
      const storedSession = forceNew
        ? null
        : window.sessionStorage.getItem(CatalogoChatComponent.sessionStorageKey);
      this.sessionId = storedSession && this.isUuidV4(storedSession)
        ? storedSession
        : this.generateSessionId();
      window.sessionStorage.setItem(CatalogoChatComponent.sessionStorageKey, this.sessionId);
      this.sessionReady = true;
    } catch {
      this.sessionId = '';
      this.sessionReady = false;
      this.errorNotice = 'Este navegador no permite crear una sesión segura para el chat.';
      this.errorNoticeKey = 'CHAT.ERROR.SESSION_STORAGE';
    }
  }

  private clearConversation(): void {
    this.requestSubscription?.unsubscribe();
    this.requestSubscription = undefined;
    this.isSending = false;
    this.sessionReady = false;
    this.sessionId = '';
    this.message = '';
    this.messages = [];
    this.errorNotice = '';
    this.errorNoticeKey = '';
    this.canRetry = false;
    this.failedMessage = '';
    try {
      window.sessionStorage.removeItem(CatalogoChatComponent.sessionStorageKey);
    } catch {
      // No hay estado de conversación persistente que limpiar.
    }
  }

  private generateSessionId(): string {
    if (!window.crypto?.getRandomValues) {
      throw new Error('Secure random generation is not available');
    }
    const bytes = new Uint8Array(16);
    window.crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] % 16) + 64;
    bytes[8] = (bytes[8] % 64) + 128;
    const hex = Array.from(bytes)
      .map((value) => value.toString(16).padStart(2, '0'))
      .join('');
    return [
      hex.slice(0, 8),
      hex.slice(8, 12),
      hex.slice(12, 16),
      hex.slice(16, 20),
      hex.slice(20),
    ].join('-');
  }

  private isUuidV4(value: string): boolean {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
  }

  private addMessage(
    role: 'user' | 'assistant',
    text: string,
    sources: CatalogoChatSource[],
  ): void {
    this.messageSequence += 1;
    this.messages.push({ id: this.messageSequence, role, text, sources });
  }

  private focusInput(): void {
    if (this.isOpen && this.isAuthenticated && !this.isSending) {
      this.messageInput?.nativeElement.focus();
    }
  }

  private focusPrimaryAction(): void {
    if (this.isAuthenticated) {
      this.focusInput();
      return;
    }
    this.closeButton?.nativeElement.focus();
  }

  private resizeMessageInput(): void {
    const input = this.messageInput?.nativeElement;
    if (!input) {
      return;
    }
    input.style.height = 'auto';
    input.style.height = `${Math.min(Math.max(input.scrollHeight, 46), 112)}px`;
  }

  private scrollToLatestMessage(force = false): void {
    window.setTimeout(() => {
      const container = this.messagesContainer?.nativeElement;
      if (container && (force || this.shouldStickToBottom)) {
        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        container.scrollTo({
          top: container.scrollHeight,
          behavior: reduceMotion ? 'auto' : 'smooth',
        });
      }
    });
  }
}
