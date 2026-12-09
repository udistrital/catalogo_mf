import {
  HttpErrorResponse,
  HttpHandlerFn,
  HttpRequest,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';

import { environment } from '../../environments/environment';
import { ChatAuthService } from './chat-auth.service';

export function chatAuthInterceptor(
  request: HttpRequest<unknown>,
  next: HttpHandlerFn,
) {
  if (!isChatRequest(request.url)) {
    return next(request);
  }

  const auth = inject(ChatAuthService);
  if (!auth.authenticationRequired) {
    return next(request);
  }

  return auth.getAccessToken().pipe(
    switchMap((accessToken) => {
      if (!accessToken) {
        return throwError(() => new HttpErrorResponse({
          status: 401,
          statusText: 'Unauthorized',
          url: request.url,
        }));
      }

      return next(request.clone({
        setHeaders: { Authorization: `Bearer ${accessToken}` },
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

export function isChatRequest(requestUrl: string): boolean {
  try {
    const currentOrigin = window.location.origin;
    const request = new URL(requestUrl, currentOrigin);
    const chatEndpoint = new URL(environment.chatApiUrl, currentOrigin);
    return request.origin === chatEndpoint.origin
      && request.pathname === chatEndpoint.pathname;
  } catch {
    return false;
  }
}
