import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

/**
 * Guard que permite acceso exclusivamente a usuarios con rol 'Cliente'.
 * - Administrador → redirige a home '/'
 * - No autenticado → redirige a '/login'
 */
export const clienteGuard: CanActivateFn = (_route, _state) => {
  const authService = inject(AuthService);
  const router      = inject(Router);

  if (authService.isCliente()) {
    return true;
  }

  if (authService.isAdministrador()) {
    console.warn('Carrito: Acceso denegado para Administrador.');
    router.navigate(['/']);
    return false;
  }

  // No autenticado
  router.navigate(['/login']);
  return false;
};
