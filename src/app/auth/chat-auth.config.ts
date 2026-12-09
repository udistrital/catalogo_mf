import { InjectionToken } from '@angular/core';
import {
  LogLevel,
  OidcSecurityService,
  PassedInitialConfig,
} from 'angular-auth-oidc-client';

export const CHAT_AUTH_CONFIG_ID = 'catalogo-chat';

export type ChatAuthResponseType = 'code' | 'id_token token';

export interface ChatAuthConfig {
  required: boolean;
  authority: string;
  discoveryUrl: string;
  authorizationEndpoint: string;
  tokenEndpoint: string;
  userInfoEndpoint: string;
  jwksUri: string;
  endSessionEndpoint: string;
  revocationEndpoint: string;
  clientId: string;
  scope: string;
  responseType: ChatAuthResponseType;
  redirectUrl: string;
  postLogoutRedirectUri: string;
}

export const CHAT_AUTH_CONFIG = new InjectionToken<ChatAuthConfig>(
  'CHAT_AUTH_CONFIG',
);
export const CHAT_OIDC_SERVICE = new InjectionToken<OidcSecurityService>(
  'CHAT_OIDC_SERVICE',
);

export function isChatAuthConfigured(config: ChatAuthConfig): boolean {
  if (!config.required) {
    return false;
  }

  const requiredValues = [
    config.authority,
    config.discoveryUrl,
    config.authorizationEndpoint,
    config.tokenEndpoint,
    config.jwksUri,
    config.endSessionEndpoint,
    config.clientId,
    config.scope,
    config.redirectUrl,
    config.postLogoutRedirectUri,
  ];

  return requiredValues.every((value) => value.trim().length > 0)
    && config.scope.split(/\s+/).includes('openid');
}

export function buildChatOidcConfig(
  config: ChatAuthConfig,
): PassedInitialConfig {
  return {
    config: {
      configId: CHAT_AUTH_CONFIG_ID,
      authority: config.authority,
      authWellknownEndpointUrl: config.discoveryUrl,
      authWellknownEndpoints: {
        issuer: config.authority,
        authorizationEndpoint: config.authorizationEndpoint,
        tokenEndpoint: config.tokenEndpoint,
        userInfoEndpoint: config.userInfoEndpoint,
        jwksUri: config.jwksUri,
        endSessionEndpoint: config.endSessionEndpoint,
        revocationEndpoint: config.revocationEndpoint,
      },
      redirectUrl: config.redirectUrl,
      postLogoutRedirectUri: config.postLogoutRedirectUri,
      clientId: config.clientId,
      responseType: config.responseType,
      scope: config.scope,
      autoUserInfo: false,
      startCheckSession: false,
      silentRenew: false,
      useRefreshToken: false,
      disablePkce: config.responseType !== 'code',
      logLevel: LogLevel.None,
      secureRoutes: [],
    },
  };
}
