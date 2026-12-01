import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';

import { CatalogoChatComponent } from './catalogo-chat.component';
import { CatalogoChatRequestError, CatalogoChatService } from './catalogo-chat.service';

const translations = {
  es: {
    CHAT: {
      LAUNCHER: { OPEN: 'Abrir asistente de sistemas OATI', LABEL: 'Asistente OATI' },
      HEADER: {
        TITLE: 'Asistente OATI',
        SUBTITLE: 'Te ayudamos a conocer nuestros sistemas',
      },
      ACTION: { NEW: 'Nueva conversación', CLOSE: 'Cerrar asistente' },
      WELCOME: {
        TITLE: '¿En qué podemos orientarte?',
        INTRO: 'Consulta información sobre aplicativos y servicios institucionales.',
        PRECISION_LEAD: 'Para obtener una respuesta más precisa,',
        PRECISION_HIGHLIGHT: 'escribe el nombre del sistema y explica qué necesitas',
        PRECISION_DETAIL: 'Indica la funcionalidad, el trámite o la dificultad.',
        PROBLEM_LEAD: 'Si reportas un problema, describe el mensaje de error,',
        PRIVACY_HIGHLIGHT: 'sin compartir datos personales',
      },
      MESSAGE: { YOU: 'Tú', ASSISTANT: 'Asistente OATI' },
      STATUS: { THINKING: 'Consultando información autorizada' },
      SOURCES: { TITLE: 'Fuentes consultadas' },
      COMPOSER: {
        LABEL: 'Escribe tu pregunta',
        PLACEHOLDER: 'Escribe tu consulta sobre un sistema o servicio...',
        SEND: 'Enviar mensaje',
        PRIVACY: 'Las respuestas dependen de la documentación disponible.',
      },
      ERROR: {
        RETRY: 'Reintentar',
        UNAVAILABLE: 'El asistente no está disponible temporalmente.',
      },
    },
  },
  en: {
    CHAT: {
      LAUNCHER: { OPEN: 'Open the OATI systems assistant', LABEL: 'OATI Assistant' },
      HEADER: { TITLE: 'OATI Assistant', SUBTITLE: 'Discover our systems' },
      ACTION: { NEW: 'New conversation', CLOSE: 'Close assistant' },
      WELCOME: {
        TITLE: 'How can we guide you?',
        INTRO: 'Ask about applications and institutional services.',
        PRECISION_LEAD: 'For a more accurate answer,',
        PRECISION_HIGHLIGHT: 'include the system name and explain what you need',
        PRECISION_DETAIL: 'Mention the feature, process, or difficulty.',
        PROBLEM_LEAD: 'If you report a problem, describe the error message,',
        PRIVACY_HIGHLIGHT: 'without sharing personal information',
      },
      MESSAGE: { YOU: 'You', ASSISTANT: 'OATI Assistant' },
      STATUS: { THINKING: 'Consulting authorized information' },
      SOURCES: { TITLE: 'Sources consulted' },
      COMPOSER: {
        LABEL: 'Write your question',
        PLACEHOLDER: 'Ask about a system or service...',
        SEND: 'Send message',
        PRIVACY: 'Answers depend on the available documentation.',
      },
      ERROR: { RETRY: 'Try again', UNAVAILABLE: 'Assistant unavailable.' },
    },
  },
};

describe('CatalogoChatComponent', () => {
  let component: CatalogoChatComponent;
  let fixture: ComponentFixture<CatalogoChatComponent>;
  let chatService: jasmine.SpyObj<CatalogoChatService>;
  let translate: TranslateService;

  beforeEach(async () => {
    chatService = jasmine.createSpyObj<CatalogoChatService>('CatalogoChatService', ['sendMessage']);
    await TestBed.configureTestingModule({
      imports: [CatalogoChatComponent],
      providers: [
        provideTranslateService({ fallbackLang: 'es' }),
        { provide: CatalogoChatService, useValue: chatService },
      ],
    }).compileComponents();

    translate = TestBed.inject(TranslateService);
    translate.setTranslation('es', translations.es);
    translate.setTranslation('en', translations.en);
    translate.use('es');
    window.sessionStorage.removeItem('catalogo_chat_session_id');
    fixture = TestBed.createComponent(CatalogoChatComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('crea una sesión anónima segura', () => {
    expect(component).toBeTruthy();
    expect(window.sessionStorage.getItem('catalogo_chat_session_id')).toMatch(
      /^[0-9a-f-]{36}$/i,
    );
  });

  it('presenta orientación descriptiva sin preguntas sugeridas ni acciones rápidas', () => {
    component.openChat();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const welcome = element.querySelector('.welcome-state');

    expect(component.messages.length).toBe(0);
    expect(welcome).not.toBeNull();
    expect(welcome?.textContent).toContain('¿En qué podemos orientarte?');
    expect(welcome?.textContent).toContain('nombre del sistema');
    expect(welcome?.textContent).toContain('sin compartir datos personales');
    expect(welcome?.querySelectorAll('button').length).toBe(0);
    expect(element.querySelector('.suggestions')).toBeNull();
    expect(element.querySelector('.suggestion-chip')).toBeNull();
    expect(element.querySelectorAll('.message-row').length).toBe(0);
    expect(chatService.sendMessage).not.toHaveBeenCalled();
  });

  it('oculta la bienvenida al iniciar una conversación real', () => {
    const sessionId = window.sessionStorage.getItem('catalogo_chat_session_id')!;
    chatService.sendMessage.and.returnValue(of({
      respuesta: 'Respuesta institucional.',
      session_id: sessionId,
      fuentes: [],
    }));
    component.openChat();
    component.message = 'Necesito información sobre un sistema';

    component.sendCurrentMessage();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('.welcome-state')).toBeNull();
    expect(component.messages.map((item) => item.role)).toEqual(['user', 'assistant']);
  });

  it('conserva la sesión durante preguntas de seguimiento', () => {
    const sessionId = window.sessionStorage.getItem('catalogo_chat_session_id')!;
    chatService.sendMessage.and.returnValue(of({
      respuesta: 'Respuesta',
      session_id: sessionId,
      fuentes: [],
    }));

    component.message = 'Primera pregunta';
    component.sendCurrentMessage();
    component.message = 'Pregunta de seguimiento';
    component.sendCurrentMessage();

    expect(chatService.sendMessage).toHaveBeenCalledTimes(2);
    expect(chatService.sendMessage.calls.argsFor(0)[1]).toBe(
      chatService.sendMessage.calls.argsFor(1)[1],
    );
  });

  it('inicia una conversación aislada y restaura la bienvenida textual', () => {
    const firstSession = window.sessionStorage.getItem('catalogo_chat_session_id');
    chatService.sendMessage.and.returnValue(of({
      respuesta: 'Respuesta',
      session_id: firstSession!,
      fuentes: [],
    }));
    component.openChat();
    component.message = 'Consulta inicial';
    component.sendCurrentMessage();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('.welcome-state')).toBeNull();

    component.newConversation();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(window.sessionStorage.getItem('catalogo_chat_session_id')).not.toBe(firstSession);
    expect(component.messages.length).toBe(0);
    expect(component.errorNotice).toBe('');
    expect(element.querySelector('.welcome-state')).not.toBeNull();
    expect(element.querySelector('.suggestion-chip')).toBeNull();
  });

  it('permite reintentar sin duplicar el mensaje del usuario', () => {
    const sessionId = window.sessionStorage.getItem('catalogo_chat_session_id')!;
    chatService.sendMessage.and.returnValue(throwError(() =>
      new CatalogoChatRequestError(
        'Servicio no disponible',
        true,
        503,
        'CHAT.ERROR.UNAVAILABLE',
      ),
    ));
    component.message = 'Pregunta';
    component.sendCurrentMessage();

    chatService.sendMessage.and.returnValue(of({
      respuesta: 'Respuesta recuperada',
      session_id: sessionId,
      fuentes: [],
    }));
    component.retryLastMessage();

    expect(chatService.sendMessage).toHaveBeenCalledTimes(2);
    expect(component.messages.filter((item) => item.role === 'user').length).toBe(1);
    expect(component.messages.filter((item) => item.role === 'assistant').length).toBe(1);
    expect(component.errorNotice).toBe('');
  });

  it('muestra un error traducible y la acción de reintento', () => {
    chatService.sendMessage.and.returnValue(throwError(() =>
      new CatalogoChatRequestError(
        'Servicio no disponible',
        true,
        503,
        'CHAT.ERROR.UNAVAILABLE',
      ),
    ));
    component.openChat();
    component.message = 'Pregunta';
    component.sendCurrentMessage();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(component.errorNotice).toBe('Servicio no disponible');
    expect(component.canRetry).toBeTrue();
    expect(element.querySelector('.error-copy')?.textContent).toContain(
      'El asistente no está disponible temporalmente.',
    );
    expect(element.querySelector('.retry-button')?.textContent).toContain('Reintentar');
  });

  it('renderiza respuestas largas y fuentes seguras sin HTML interpretado', () => {
    const sessionId = window.sessionStorage.getItem('catalogo_chat_session_id')!;
    const longResponse = `Primera línea\n${'<script>alert(1)</script> '.repeat(30)}`;
    chatService.sendMessage.and.returnValue(of({
      respuesta: longResponse,
      session_id: sessionId,
      fuentes: [{
        titulo: 'Catálogo institucional',
        url: 'https://catalogo.udistrital.edu.co/sistemas',
      }],
    }));
    component.openChat();
    component.message = 'Pregunta extensa';
    component.sendCurrentMessage();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const source = element.querySelector('.source-list a') as HTMLAnchorElement;

    expect(element.querySelector('.assistant-message p')?.textContent).toContain('<script>');
    expect(element.querySelector('.assistant-message script')).toBeNull();
    expect(element.querySelector('.sources')).not.toBeNull();
    expect(source.target).toBe('_blank');
    expect(source.rel).toContain('noopener');
    expect(source.textContent).toContain('catalogo.udistrital.edu.co');
  });

  it('oculta la sección de fuentes cuando la respuesta no las incluye', () => {
    const sessionId = window.sessionStorage.getItem('catalogo_chat_session_id')!;
    chatService.sendMessage.and.returnValue(of({
      respuesta: 'Respuesta sin fuentes',
      session_id: sessionId,
      fuentes: [],
    }));
    component.openChat();
    component.message = 'Pregunta';
    component.sendCurrentMessage();
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('.sources')).toBeNull();
  });

  it('envía con Enter y no envía durante composición IME', () => {
    const sessionId = window.sessionStorage.getItem('catalogo_chat_session_id')!;
    chatService.sendMessage.and.returnValue(of({
      respuesta: 'Respuesta',
      session_id: sessionId,
      fuentes: [],
    }));
    component.message = 'Pregunta con teclado';

    component.onComposerKeydown(new KeyboardEvent('keydown', {
      key: 'Enter',
      isComposing: true,
    }));
    expect(chatService.sendMessage).not.toHaveBeenCalled();

    component.onComposerKeydown(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(chatService.sendMessage).toHaveBeenCalledTimes(1);
  });

  it('traduce la interfaz al inglés', () => {
    translate.use('en');
    component.openChat();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('.chat-header h2')?.textContent).toContain('OATI Assistant');
    expect(element.querySelector('.welcome-state')?.textContent).toContain('How can we guide you?');
    expect(element.querySelector('textarea')?.placeholder).toBe('Ask about a system or service...');
  });
});
