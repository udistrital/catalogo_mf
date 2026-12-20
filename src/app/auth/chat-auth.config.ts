import { InjectionToken } from '@angular/core';
import {
  LogLevel,
  OidcSecurityService,
  PassedInitialConfig,
} from 'angular-auth-oidc-client';
import { CatalogoRuntimeConfig } from '../config/catalogo-runtime.config';

export const CHAT_AUTH_CONFIG_ID = 'catalogo-chat';

export type ChatAuthResponseType = string;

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

// Endpoints observed in the institutional discovery document; no client registration is assumed.
const issuer = 'https://autenticacion.portaloas.udistrital.edu.co/oauth2/token';
export function chatAuthFromEnvironment(environment: CatalogoRuntimeConfig): ChatAuthConfig {
  const token = environment.TOKEN;
  return {
    required: true,
    authority: issuer,
    discoveryUrl: 'https://autenticacion.portaloas.udistrital.edu.co/oauth2/oidcdiscovery/.well-known/openid-configuration',
    authorizationEndpoint: token?.AUTORIZATION_URL ?? '',
    tokenEndpoint: issuer,
    userInfoEndpoint: 'https://autenticacion.portaloas.udistrital.edu.co/oauth2/userinfo',
    jwksUri: 'https://autenticacion.portaloas.udistrital.edu.co/oauth2/jwks',
    endSessionEndpoint: token?.SIGN_OUT_URL ?? '',
    revocationEndpoint: 'https://autenticacion.portaloas.udistrital.edu.co/oauth2/revoke',
    clientId: token?.CLIENTE_ID ?? '',
    scope: token?.SCOPE ?? '',
    // Polux uses the implicit OIDC response; only the chat initiates login here.
    responseType: token?.RESPONSE_TYPE ?? '',
    redirectUrl: token?.REDIRECT_URL ?? '',
    postLogoutRedirectUri: token?.SIGN_OUT_REDIRECT_URL ?? '',
  };
}

export function isChatAuthConfigured(config: ChatAuthConfig): boolean {
  if (!config.required || config.responseType !== 'id_token token') {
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
      // The library's default redirect comparison includes the OAuth fragment,
      // so an implicit callback never matches a fragment-free redirect URL.
      checkRedirectUrlWhenCheckingIfIsCallback: false,
      postLogoutRedirectUri: config.postLogoutRedirectUri,
      clientId: config.clientId,
      responseType: config.responseType,
      scope: config.scope,
      autoUserInfo: false,
      startCheckSession: false,
      silentRenew: false,
      useRefreshToken: false,
      disablePkce: false,
      logLevel: LogLevel.None,
      secureRoutes: [],
    },
  };
}
