import { Injectable } from '@angular/core';
import { AbstractSecurityStorage } from 'angular-auth-oidc-client';

@Injectable()
export class ChatAuthStorageService extends AbstractSecurityStorage {
  private static readonly storagePrefix = 'catalogo_chat_oidc_flow:';
  private static readonly flowKeys = new Set([
    'authNonce',
    'authStateControl',
    'authWellKnownEndPoints',
    'codeVerifier',
    'storageCodeFlowInProgress',
    'storageCustomParamsAuthRequest',
  ]);

  private readonly memory = new Map<string, string>();

  override read(key: string): string | null {
    const memoryValue = this.memory.get(key);
    if (memoryValue !== undefined) {
      return memoryValue;
    }

    try {
      return window.sessionStorage.getItem(this.flowStorageKey(key));
    } catch {
      return null;
    }
  }

  override write(key: string, value: string): void {
    this.memory.set(key, value);
    const flowValue = this.onlyFlowState(value);

    try {
      if (flowValue) {
        window.sessionStorage.setItem(this.flowStorageKey(key), flowValue);
      } else {
        window.sessionStorage.removeItem(this.flowStorageKey(key));
      }
    } catch {
      // El flujo seguirá en memoria y fallará de forma segura tras un redirect.
    }
  }

  override remove(key: string): void {
    this.memory.delete(key);
    try {
      window.sessionStorage.removeItem(this.flowStorageKey(key));
    } catch {
      // No hay almacenamiento persistente que limpiar.
    }
  }

  override clear(): void {
    this.memory.clear();
    try {
      for (let index = window.sessionStorage.length - 1; index >= 0; index -= 1) {
        const key = window.sessionStorage.key(index);
        if (key?.startsWith(ChatAuthStorageService.storagePrefix)) {
          window.sessionStorage.removeItem(key);
        }
      }
    } catch {
      // No hay almacenamiento persistente que limpiar.
    }
  }

  private onlyFlowState(value: string): string | null {
    try {
      const parsed = JSON.parse(value) as Record<string, unknown>;
      const flowState = Object.fromEntries(
        Object.entries(parsed).filter(([key, entryValue]) =>
          ChatAuthStorageService.flowKeys.has(key)
          && entryValue !== null
          && entryValue !== ''
          && entryValue !== false),
      );
      return Object.keys(flowState).length > 0
        ? JSON.stringify(flowState)
        : null;
    } catch {
      return null;
    }
  }

  private flowStorageKey(key: string): string {
    return `${ChatAuthStorageService.storagePrefix}${key}`;
  }
}
