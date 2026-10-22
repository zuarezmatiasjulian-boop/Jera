import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, of } from 'rxjs';
import { ClientesComprasResponse } from '../models/usuarios-compras.model';
import { AuthService } from './auth.service';

@Injectable({
  providedIn: 'root'
})
export class UsuarioAdminService {

  private readonly apiUrl = '/backend/usuarios-compras.php';

  constructor(
    private http: HttpClient,
    private authService: AuthService
  ) {}

  /**
   * Obtiene la lista de usuarios agrupados que tienen pedidos aprobados/aceptados
   * con sus totales acumulados y el detalle de cada compra e ítems.
   */
  getClientesCompras(): Observable<ClientesComprasResponse> {
    const session = this.authService.getSession();
    const idUsuario = session?.id_usuario || '4';

    return this.http.get<ClientesComprasResponse>(`${this.apiUrl}?id_usuario=${idUsuario}`).pipe(
      catchError(err => {
        console.error('[UsuarioAdminService] Error al obtener clientes con compras:', err);
        return of({
          status: 'error',
          total_clientes: 0,
          clientes: [],
          mensaje: 'No se pudo conectar con el servidor o consultar las compras de clientes.'
        } as ClientesComprasResponse);
      })
    );
  }
}
