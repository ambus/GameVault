import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AppwriteException, Models } from 'appwrite';
import { AppwriteService } from '../appwrite/appwrite.service';
import { clearCaches } from '../appwrite/local-cache';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
}

const USER_STORAGE_KEY = 'gv_user';

/**
 * Logowanie e-mailem i hasłem do jedynego konta aplikacji.
 * Rejestracji nie ma (limit użytkowników w projekcie Appwrite = 1),
 * a uprawnienia do danych ma tylko to konto — zalogowany znaczy uprawniony.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly account = inject(AppwriteService).account;
  private readonly router = inject(Router);

  private readonly _user = signal<AuthUser | null>(null);
  private readonly _loading = signal(true);
  private readonly sessionRestored: Promise<void>;

  readonly user = this._user.asReadonly();
  readonly isAuthenticated = computed(() => !!this._user());
  readonly loading = this._loading.asReadonly();

  constructor() {
    this.sessionRestored = this.restoreSession();
  }

  /** Czeka na odtworzenie sesji; przy wolnej sieci po czasie przyjmuje ostatnio zalogowane konto. */
  async waitForAuthReady(timeoutMs = 5000): Promise<void> {
    if (!this._loading()) {
      return;
    }
    await Promise.race([
      this.sessionRestored,
      new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
    ]);
    if (this._loading()) {
      this._user.set(readStoredUser());
    }
  }

  async login(email: string, password: string): Promise<void> {
    try {
      await this.account.createEmailPasswordSession({ email, password });
    } catch (error) {
      // Zostało ważne logowanie z wcześniej — wystarczy go użyć
      if (!(error instanceof AppwriteException && error.type === 'user_session_already_exists')) {
        throw error;
      }
    }
    this.setUser(await this.account.get());
  }

  async logout(): Promise<void> {
    try {
      await this.account.deleteSession({ sessionId: 'current' });
    } catch (error) {
      console.warn('Nie udało się usunąć sesji na serwerze', error);
    }
    this.setUser(null);
    try {
      await this.router.navigate(['/login']);
    } finally {
      // Dopiero po wyjściu z formularza, bo zamykany formularz zapisuje jeszcze szkic
      clearCaches();
    }
  }

  private async restoreSession(): Promise<void> {
    try {
      this.setUser(await this.account.get());
    } catch (error) {
      if (error instanceof AppwriteException && error.code === 401) {
        this.setUser(null);
      } else {
        // Brak sieci lub serwera: aplikacja działa dalej na danych z urządzenia
        console.warn('Nie udało się sprawdzić sesji', error);
        this._user.set(readStoredUser());
      }
    } finally {
      this._loading.set(false);
    }
  }

  private setUser(user: Models.User | null): void {
    const authUser = user ? { id: user.$id, name: user.name, email: user.email } : null;
    this._user.set(authUser);
    try {
      if (authUser) {
        localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(authUser));
      } else {
        localStorage.removeItem(USER_STORAGE_KEY);
      }
    } catch {
      // localStorage niedostępny — sesja i tak jest po stronie Appwrite
    }
  }
}

function readStoredUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}
