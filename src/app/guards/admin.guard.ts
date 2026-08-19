import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const adminGuard: CanActivateFn = (route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (authService.isAdministrador()) {
    return true;
  }

  // Si el usuario no es Administrador (es Cliente o invitado), denegar acceso y redirigir
  console.warn('Acceso denegado: Se requieren permisos de Administrador.');
  if (authService.isLoggedIn()) {
    router.navigate(['/']); // Cliente redirigido a la home
  } else {
    router.navigate(['/login']); // No autenticado redirigido al login
  }
  return false;
};
