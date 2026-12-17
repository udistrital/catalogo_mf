import { Injectable } from '@angular/core';
import { AbstractSecurityStorage } from 'angular-auth-oidc-client';

@Injectable()
export class ChatAuthStorageService extends AbstractSecurityStorage {
  private static readonly storagePrefix = 'catalogo_chat_oidc:';

  private readonly memory = new Map<string, string>();

  constructor() {
    super();
    // Migrate sessions created by the old version without keeping a second
    // copy of the credentials in localStorage.
    try {
      for (let index = window.localStorage.length - 1; index >= 0; index -= 1) {
        const key = window.localStorage.key(index);
        if (key?.startsWith(ChatAuthStorageService.storagePrefix)) {
          const value = window.localStorage.getItem(key);
          if (value !== null && window.sessionStorage.getItem(key) === null) {
            window.sessionStorage.setItem(key, value);
          }
          if (window.sessionStorage.getItem(key) !== null) window.localStorage.removeItem(key);
        }
      }
    } catch {
      // If storage is restricted, only the current in-memory session is available.
    }
  }

  override read(key: string): string | null {
    const memoryValue = this.memory.get(key);
    if (memoryValue !== undefined) {
      return memoryValue;
    }

    try {
      return window.sessionStorage.getItem(this.storageKey(key));
    } catch {
      return null;
    }
  }

  override write(key: string, value: string): void {
    this.memory.set(key, value);
    try {
      window.sessionStorage.setItem(this.storageKey(key), value);
    } catch {
      // El estado no sobrevivirá a una recarga si el navegador bloquea sessionStorage.
    }
  }

  override remove(key: string): void {
    this.memory.delete(key);
    try {
      window.sessionStorage.removeItem(this.storageKey(key));
      window.localStorage.removeItem(this.storageKey(key));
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
      for (let index = window.localStorage.length - 1; index >= 0; index -= 1) {
        const key = window.localStorage.key(index);
        if (key?.startsWith(ChatAuthStorageService.storagePrefix)) {
          window.localStorage.removeItem(key);
        }
      }
    } catch {
      // No hay almacenamiento persistente que limpiar.
    }
  }

  private storageKey(key: string): string {
    return `${ChatAuthStorageService.storagePrefix}${key}`;
  }
}
