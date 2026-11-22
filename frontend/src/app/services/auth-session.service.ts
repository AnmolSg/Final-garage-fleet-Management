import { Injectable, signal } from '@angular/core';

const SESSION_KEY = 'fleet_admin_authenticated_v1';

@Injectable({ providedIn: 'root' })
export class AuthSessionService {
  readonly isAuthenticated = signal<boolean>(this.readInitialSession());
  readonly currentUser = signal<string>(this.isAuthenticated() ? 'admin' : '');

  private readInitialSession(): boolean {
    try {
      return typeof window !== 'undefined' && window.sessionStorage.getItem(SESSION_KEY) === 'true';
    } catch {
      return false;
    }
  }

  login(username: string, password: string): { success: boolean; error?: string } {
    const cleanUser = username.trim();
    if (cleanUser === 'admin' && password === 'admin@1234') {
      this.isAuthenticated.set(true);
      this.currentUser.set('admin');
      try {
        window.sessionStorage.setItem(SESSION_KEY, 'true');
      } catch {
        // Ignore storage restrictions
      }
      return { success: true };
    }

    return {
      success: false,
      error: 'Invalid username or password. Please enter admin / admin@1234.',
    };
  }

  logout(): void {
    this.isAuthenticated.set(false);
    this.currentUser.set('');
    try {
      window.sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // Ignore storage restrictions
    }
  }
}
