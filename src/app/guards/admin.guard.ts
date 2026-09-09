import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const adminGuard: CanActivateFn = (route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (authService.isAdministrador()) {
    return true;
  }

  // Si el usuario no es Administrador (es Cliente o invitado), redirigir limpiamente al login o inicio
  if (!authService.isLoggedIn()) {
    router.navigate(['/login']);
    return false;
  }

  router.navigate(['/']);
  return false;
};
