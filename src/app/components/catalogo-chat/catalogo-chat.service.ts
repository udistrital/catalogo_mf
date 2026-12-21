import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, throwError, timeout } from 'rxjs';

import {
  CATALOGO_CHAT_API_CONFIG,
  CatalogoChatApiConfig,
  CatalogoChatApiConfigurationError,
  resolveCatalogoChatApiUrl,
} from '../../config/catalogo-chat-api.config';

// WSO2 exposes POST /v1/catalogo/chat under the configured gestor base URL.
export const CATALOGO_CHAT_API_PATH = '/v1/catalogo/chat';

export interface CatalogoChatSource {
  titulo: string;
  url: string;
}

export interface CatalogoChatResponse {
  respuesta: string;
  session_id: string;
  fuentes: CatalogoChatSource[];
  request_id?: string;
}

export class CatalogoChatRequestError extends Error {
  constructor(
    readonly userMessage: string,
    readonly retryable: boolean,
    readonly status: number,
    readonly translationKey = '',
  ) {
    super(userMessage);
    this.name = 'CatalogoChatRequestError';
  }
}

@Injectable({ providedIn: 'root' })
export class CatalogoChatService {
  private static readonly timeoutMs = 95000;
  private static readonly sourceAllowedHosts = ['udistrital.edu.co', 'portaloas.udistrital.edu.co'];
  private readonly http = inject(HttpClient);
  private readonly apiConfig = inject(CATALOGO_CHAT_API_CONFIG);

  sendMessage(message: string, sessionId: string): Observable<CatalogoChatResponse> {
    let endpoint: string;
    try {
      endpoint = resolveCatalogoChatApiUrl(this.apiConfig, CATALOGO_CHAT_API_PATH);
    } catch (error) {
      return throwError(() => this.toRequestError(error));
    }

    return this.http.post<CatalogoChatResponse>(endpoint, {
      mensaje: message,
      session_id: sessionId,
    }).pipe(
      timeout(CatalogoChatService.timeoutMs),
      map((response) => this.normalizeResponse(response, sessionId)),
      catchError((error: unknown) => throwError(() => this.toRequestError(error))),
    );
  }

  private normalizeResponse(
    response: CatalogoChatResponse,
    expectedSessionId: string,
  ): CatalogoChatResponse {
    if (!response || typeof response.respuesta !== 'string' || !response.respuesta.trim()) {
      throw new CatalogoChatRequestError(
        'El asistente devolvió una respuesta inválida.',
        true,
        502,
        'CHAT.ERROR.INVALID_RESPONSE',
      );
    }
    if (response.session_id !== expectedSessionId) {
      throw new CatalogoChatRequestError(
        'No fue posible validar la sesión de la conversación.',
        true,
        502,
        'CHAT.ERROR.SESSION',
      );
    }

    return {
      respuesta: response.respuesta.trim(),
      session_id: response.session_id,
      fuentes: this.normalizeSources(response.fuentes),
      request_id: response.request_id,
    };
  }

  private normalizeSources(sources: CatalogoChatSource[]): CatalogoChatSource[] {
    if (!Array.isArray(sources)) {
      return [];
    }

    return sources.filter((source) => {
      if (
        !source
        || typeof source.titulo !== 'string'
        || !source.titulo.trim()
        || typeof source.url !== 'string'
      ) {
        return false;
      }
      try {
        const parsedUrl = new URL(source.url);
        const hostname = parsedUrl.hostname.toLowerCase().replace(/\.$/, '');
        return parsedUrl.protocol === 'https:'
          && !parsedUrl.username
          && !parsedUrl.password
          && (!parsedUrl.port || parsedUrl.port === '443')
          && CatalogoChatService.sourceAllowedHosts.some((allowedHost) =>
            hostname === allowedHost || hostname.endsWith(`.${allowedHost}`));
      } catch {
        return false;
      }
    }).map((source) => ({
      titulo: source.titulo.trim(),
      url: source.url,
    }));
  }

  private toRequestError(error: unknown): CatalogoChatRequestError {
    if (error instanceof CatalogoChatRequestError) {
      return error;
    }
    if (error instanceof CatalogoChatApiConfigurationError) {
      return new CatalogoChatRequestError(
        'El asistente aún no está conectado al API institucional de este entorno.',
        false,
        0,
        'CHAT.ERROR.CONFIGURATION',
      );
    }
    if (error instanceof Error && error.name === 'TimeoutError') {
      return new CatalogoChatRequestError(
        'El asistente tardó demasiado en responder. Puedes intentarlo nuevamente.',
        true,
        503,
        'CHAT.ERROR.TIMEOUT',
      );
    }
    if (error instanceof HttpErrorResponse) {
      if (error.status === 401) {
        return new CatalogoChatRequestError(
          'Tu sesión institucional expiró. Inicia sesión nuevamente.',
          false,
          401,
          'CHAT.ERROR.UNAUTHORIZED',
        );
      }
      if (error.status === 403) {
        if (this.isIntegrationForbidden(error, this.apiConfig)) {
          return new CatalogoChatRequestError(
            'No fue posible conectar el asistente con el API institucional.',
            true,
            403,
            'CHAT.ERROR.INTEGRATION',
          );
        }
        return new CatalogoChatRequestError(
          'Tu cuenta no tiene permiso para usar este asistente.',
          false,
          403,
          'CHAT.ERROR.FORBIDDEN',
        );
      }
      if (error.status === 429) {
        return new CatalogoChatRequestError(
          'Has realizado muchas consultas. Espera un momento antes de continuar.',
          true,
          429,
          'CHAT.ERROR.RATE_LIMIT',
        );
      }
      if (error.status === 400) {
        return new CatalogoChatRequestError(
          'No fue posible enviar el mensaje. Revisa su contenido.',
          false,
          400,
          'CHAT.ERROR.INVALID_REQUEST',
        );
      }
      if (error.status === 0) {
        return new CatalogoChatRequestError(
          'No hay conexión con el asistente. El catálogo sigue disponible.',
          true,
          0,
          'CHAT.ERROR.CONNECTION',
        );
      }
      return new CatalogoChatRequestError(
        'El asistente no está disponible temporalmente. El catálogo sigue funcionando.',
        true,
        error.status,
        'CHAT.ERROR.UNAVAILABLE',
      );
    }
    return new CatalogoChatRequestError(
      'El asistente no está disponible temporalmente. El catálogo sigue funcionando.',
      true,
      500,
      'CHAT.ERROR.UNAVAILABLE',
    );
  }

  private isIntegrationForbidden(
    error: HttpErrorResponse,
    apiConfig: CatalogoChatApiConfig,
  ): boolean {
    const contentType = error.headers.get('Content-Type')?.toLowerCase() ?? '';
    const server = error.headers.get('Server')?.toLowerCase() ?? '';
    let responseUsesClientOrigin = false;
    try {
      responseUsesClientOrigin = Boolean(error.url)
        && new URL(error.url as string).origin === new URL(apiConfig.clientOrigin).origin;
    } catch {
      responseUsesClientOrigin = false;
    }
    return contentType.includes('text/html')
      || server.includes('cloudfront')
      || responseUsesClientOrigin;
  }
}
