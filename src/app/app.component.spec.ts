import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';

import { ChatAuthService } from './auth/chat-auth.service';
import { AppComponent } from './app.component';

describe('AppComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideHttpClient(),
        provideRouter([]),
        provideTranslateService({ fallbackLang: 'es' }),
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

  it('crea el catálogo público', () => {
    const fixture = TestBed.createComponent(AppComponent);
    expect(fixture.componentInstance).toBeTruthy();
    expect(fixture.componentInstance.title).toBe('catalogo_mf');
  });

  it('monta el asistente sin reemplazar el catálogo', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('catalogo')).not.toBeNull();
    expect(compiled.querySelector('app-catalogo-chat')).not.toBeNull();
  });
});
