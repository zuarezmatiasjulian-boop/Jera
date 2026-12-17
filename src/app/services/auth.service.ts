import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';

export interface UserSession {
  id_usuario: string;
  nombre: string;
  apellido: string;
  correo: string;
  rol: 'Administrador' | 'Cliente';
  username: string;
  token?: string;
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {

  private sessionSubject: BehaviorSubject<UserSession | null>;
  public session$: Observable<UserSession | null>;

  constructor() {
    this.sessionSubject = new BehaviorSubject<UserSession | null>(this.getSession());
    this.session$ = this.sessionSubject.asObservable();
  }

  private get isBrowser(): boolean {
    return typeof window !== 'undefined' && typeof sessionStorage !== 'undefined';
  }

  setSession(user: UserSession): void {
    if (!this.isBrowser) return;
    sessionStorage.setItem('id_usuario', user.id_usuario);
    sessionStorage.setItem('nombre',     user.nombre || '');
    sessionStorage.setItem('apellido',   user.apellido || '');
    sessionStorage.setItem('correo',     user.correo || '');
    sessionStorage.setItem('rol',        user.rol || 'Cliente');
    sessionStorage.setItem('username',   user.username || user.nombre || user.correo);
    if (user.token) {
      sessionStorage.setItem('token', user.token);
    } else {
      sessionStorage.removeItem('token');
    }
    this.sessionSubject.next(this.getSession());
  }

  getSession(): UserSession | null {
    if (!this.isBrowser) return null;
    const id = sessionStorage.getItem('id_usuario');
    if (!id) return null;

    return {
      id_usuario: id,
      nombre:     sessionStorage.getItem('nombre') || '',
      apellido:   sessionStorage.getItem('apellido') || '',
      correo:     sessionStorage.getItem('correo') || '',
      rol:        (sessionStorage.getItem('rol') as 'Administrador' | 'Cliente') || 'Cliente',
      username:   sessionStorage.getItem('username') || '',
      token:      sessionStorage.getItem('token') || undefined
    };
  }

  getToken(): string | null {
    if (!this.isBrowser) return null;
    return sessionStorage.getItem('token');
  }

  isLoggedIn(): boolean {
    const session = this.getSession();
    return session !== null && (!!session.token || !!session.id_usuario);
  }

  getRol(): 'Administrador' | 'Cliente' | null {
    const session = this.getSession();
    return session ? session.rol : null;
  }

  isAdministrador(): boolean {
    return this.getRol() === 'Administrador';
  }

  isCliente(): boolean {
    return this.getRol() === 'Cliente';
  }

  logout(): void {
    if (!this.isBrowser) return;
    sessionStorage.clear();
    this.sessionSubject.next(null);
  }
}
