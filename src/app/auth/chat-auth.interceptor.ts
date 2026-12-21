import {
  HttpErrorResponse,
  HttpHandlerFn,
  HttpRequest,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';

import {
  CATALOGO_CHAT_API_CONFIG,
  isCatalogoChatApiRequest,
} from '../config/catalogo-chat-api.config';
import { CATALOGO_CHAT_API_PATH } from '../components/catalogo-chat/catalogo-chat.service';
import { ChatAuthService } from './chat-auth.service';

export function chatAuthInterceptor(
  request: HttpRequest<unknown>,
  next: HttpHandlerFn,
) {
  const apiConfig = inject(CATALOGO_CHAT_API_CONFIG);
  if (!isCatalogoChatApiRequest(request.url, apiConfig, CATALOGO_CHAT_API_PATH)) {
    return next(request);
  }

  const auth = inject(ChatAuthService);
  return auth.getAccessToken().pipe(
    switchMap((accessToken) => {
      const token = typeof accessToken === 'string' ? accessToken.trim() : '';
      if (!token || token === 'null' || token === 'undefined') {
        return throwError(() => new HttpErrorResponse({
          status: 401,
          statusText: 'Unauthorized',
          url: request.url,
        }));
      }

      return next(request.clone({
        setHeaders: { Authorization: `Bearer ${token}` },
      }));
    }),
    catchError((error: unknown) => {
      if (
        auth.authenticationRequired
        && error instanceof HttpErrorResponse
        && error.status === 401
      ) {
        auth.expireSession();
      }
      return throwError(() => error);
    }),
  );
}
