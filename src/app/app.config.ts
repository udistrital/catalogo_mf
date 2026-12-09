import { ApplicationConfig } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideTranslateService } from '@ngx-translate/core';
import { provideTranslateHttpLoader } from '@ngx-translate/http-loader';
import { provideRouter } from '@angular/router';
import { APP_BASE_HREF } from '@angular/common';
import {
  AbstractSecurityStorage,
  OidcSecurityService,
  provideAuth,
} from 'angular-auth-oidc-client';

import { environment } from '../environments/environment';
import {
  buildChatOidcConfig,
  CHAT_AUTH_CONFIG,
  CHAT_OIDC_SERVICE,
  isChatAuthConfigured,
} from './auth/chat-auth.config';
import { chatAuthInterceptor } from './auth/chat-auth.interceptor';
import { ChatAuthStorageService } from './auth/chat-auth-storage.service';
import { routes } from './app.routes';

const chatAuthProviders = isChatAuthConfigured(environment.chatAuth)
  ? [
      provideAuth(buildChatOidcConfig(environment.chatAuth)),
      {
        provide: AbstractSecurityStorage,
        useClass: ChatAuthStorageService,
      },
      {
        provide: CHAT_OIDC_SERVICE,
        useExisting: OidcSecurityService,
      },
    ]
  : [];

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes),
    { provide: APP_BASE_HREF, useValue: '/' },
    provideHttpClient(withInterceptors([chatAuthInterceptor])),
    { provide: CHAT_AUTH_CONFIG, useValue: environment.chatAuth },
    ...chatAuthProviders,
    provideTranslateService({
      lang: 'es',
      fallbackLang: 'es',
      loader: provideTranslateHttpLoader({
        prefix: 'assets/i18n/',
        suffix: '.json'
      })
    })
  ]
};
