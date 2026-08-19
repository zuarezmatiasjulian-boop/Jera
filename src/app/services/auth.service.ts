import { Injectable } from '@angular/core';

export interface UserSession {
  id_usuario: string;
  nombre: string;
  apellido: string;
  correo: string;
  rol: 'Administrador' | 'Cliente';
  username: string;
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {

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
      username:   sessionStorage.getItem('username') || ''
    };
  }

  isLoggedIn(): boolean {
    return this.getSession() !== null;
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
  }
}
