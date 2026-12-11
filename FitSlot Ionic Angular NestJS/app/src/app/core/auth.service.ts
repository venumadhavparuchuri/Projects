import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Preferences } from '@capacitor/preferences';
import { firstValueFrom } from 'rxjs';
import { API_URL } from './config';
import { AuthResponse, User } from './models';

const TOKEN_KEY = 'fitslot.token';
const USER_KEY = 'fitslot.user';

/**
 * Holds the signed-in user. The token is kept with Capacitor Preferences, which uses
 * native storage on iOS/Android and localStorage on the web.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly _token = signal<string | null>(null);
  private readonly _user = signal<User | null>(null);
  private restored?: Promise<void>;

  readonly token = this._token.asReadonly();
  readonly user = this._user.asReadonly();
  readonly isLoggedIn = computed(() => this._token() !== null);
  readonly isStaff = computed(() => this._user()?.role === 'admin');

  /** Loads the saved session once, before the first route is resolved. */
  restore(): Promise<void> {
    this.restored ??= (async () => {
      const [{ value: token }, { value: user }] = await Promise.all([
        Preferences.get({ key: TOKEN_KEY }),
        Preferences.get({ key: USER_KEY }),
      ]);
      if (token && user) {
        try {
          this._user.set(JSON.parse(user));
          this._token.set(token);
        } catch {
          await this.clear();
        }
      }
    })();
    return this.restored;
  }

  async login(email: string, password: string): Promise<User> {
    return this.store(
      await firstValueFrom(
        this.http.post<AuthResponse>(`${API_URL}/auth/login`, { email, password }),
      ),
    );
  }

  async register(name: string, email: string, password: string): Promise<User> {
    return this.store(
      await firstValueFrom(
        this.http.post<AuthResponse>(`${API_URL}/auth/register`, { name, email, password }),
      ),
    );
  }

  async logout(): Promise<void> {
    await this.clear();
    await this.router.navigateByUrl('/login', { replaceUrl: true });
  }

  private async store(res: AuthResponse): Promise<User> {
    await Promise.all([
      Preferences.set({ key: TOKEN_KEY, value: res.token }),
      Preferences.set({ key: USER_KEY, value: JSON.stringify(res.user) }),
    ]);
    this._token.set(res.token);
    this._user.set(res.user);
    return res.user;
  }

  private async clear() {
    await Promise.all([
      Preferences.remove({ key: TOKEN_KEY }),
      Preferences.remove({ key: USER_KEY }),
    ]);
    this._token.set(null);
    this._user.set(null);
  }
}
