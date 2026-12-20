import { ApplicationConfig } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideTranslateService } from '@ngx-translate/core';
import { provideTranslateHttpLoader } from '@ngx-translate/http-loader';
import {
  AbstractSecurityStorage,
  OidcSecurityService,
  provideAuth,
} from 'angular-auth-oidc-client';

import { CatalogoRuntimeConfig } from './config/catalogo-runtime.config';
import {
  buildCatalogoChatApiConfig,
  CATALOGO_CHAT_API_CONFIG,
} from './config/catalogo-chat-api.config';
import {
  buildChatOidcConfig,
  chatAuthFromEnvironment,
  CHAT_AUTH_CONFIG,
  CHAT_OIDC_SERVICE,
  isChatAuthConfigured,
} from './auth/chat-auth.config';
import { chatAuthInterceptor } from './auth/chat-auth.interceptor';
import { ChatAuthStorageService } from './auth/chat-auth-storage.service';

export function createAppConfig(runtime: CatalogoRuntimeConfig & { api_gestor_vectorial_conocimiento: string }): ApplicationConfig {
  const authConfig = chatAuthFromEnvironment(runtime);
  const chatAuthProviders = isChatAuthConfigured(authConfig) ? [
      provideAuth(buildChatOidcConfig(authConfig)),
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

  return { providers: [
    provideHttpClient(withInterceptors([chatAuthInterceptor])),
    {
      provide: CATALOGO_CHAT_API_CONFIG,
      useValue: buildCatalogoChatApiConfig(runtime),
    },
    { provide: CHAT_AUTH_CONFIG, useValue: authConfig },
    ...chatAuthProviders,
    provideTranslateService({
      lang: 'es',
      fallbackLang: 'es',
      loader: provideTranslateHttpLoader({
        prefix: runtime.assetBaseUrl
          ? new URL('assets/i18n/', runtime.assetBaseUrl).href
          : 'assets/i18n/',
        suffix: '.json'
      })
    })
  ] };
}
