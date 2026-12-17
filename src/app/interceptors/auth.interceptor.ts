import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';

/**
 * Interceptor HTTP que adjunta el token JWT de autenticación
 * en los encabezados Authorization y X-Auth-Token de todas las peticiones
 * dirigidas al backend cuando el usuario ha iniciado sesión.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const token = authService.getToken();
  const isApiRequest = req.url.includes('/backend/') || req.url.includes('/api/');

  const requestToSend = (token && isApiRequest)
    ? req.clone({
        setHeaders: {
          Authorization: `Bearer ${token}`,
          'X-Auth-Token': token
        }
      })
    : req;

  return next(requestToSend).pipe(
    catchError((error: unknown) => {
      if (
        error instanceof HttpErrorResponse &&
        error.status === 401 &&
        token &&
        isApiRequest &&
        !req.url.includes('login.php')
      ) {
        console.warn('[AuthInterceptor] Sesión expirada o token rechazado (401). Limpiando sesión local.');
        authService.logout();
      }
      return throwError(() => error);
    })
  );
};
