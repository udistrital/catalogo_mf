import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';

import { environment } from '../environments/environment';
import { ChatAuthService } from './auth/chat-auth.service';
import { AppComponent } from './app.component';
import {
  buildCatalogoChatApiConfig,
  CATALOGO_CHAT_API_CONFIG,
} from './config/catalogo-chat-api.config';

describe('AppComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideHttpClient(),
        provideRouter([]),
        provideTranslateService({ fallbackLang: 'es' }),
        {
          provide: CATALOGO_CHAT_API_CONFIG,
          useValue: buildCatalogoChatApiConfig(environment),
        },
        {
          provide: ChatAuthService,
          useValue: {
            state$: of({ status: 'anonymous', errorKey: '' }),
            canLogin: false,
            authenticationRequired: true,
            initialize: () => Promise.resolve(),
            consumeResumeChat: () => false,
            login: () => undefined,
            logout: () => undefined,
          },
        },
      ],
    }).compileComponents();
  });

  it('crea el microcliente del asistente', () => {
    const fixture = TestBed.createComponent(AppComponent);
    expect(fixture.componentInstance).toBeTruthy();
    expect(fixture.componentInstance.title).toBe('catalogo_chat');
  });

  it('monta únicamente el asistente (el catálogo pertenece al root)', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('catalogo')).toBeNull();
    expect(compiled.querySelector('app-catalogo-chat')).not.toBeNull();
  });
});
