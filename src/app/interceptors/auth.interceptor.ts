import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { AuthService } from '../services/auth.service';

/**
 * Interceptor HTTP que adjunta el token JWT de autenticación
 * en los encabezados Authorization y X-Auth-Token de todas las peticiones
 * dirigidas al backend cuando el usuario ha iniciado sesión.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const token = authService.getToken();

  if (token && req.url.includes('/backend/')) {
    const cloned = req.clone({
      setHeaders: {
        Authorization: `Bearer ${token}`,
        'X-Auth-Token': token
      }
    });
    return next(cloned);
  }

  return next(req);
};
