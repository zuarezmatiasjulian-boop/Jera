import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, of } from 'rxjs';
import { ProductoAdmin, ProductosAdminResponse } from '../models/producto-admin.model';
import { AuthService } from './auth.service';

@Injectable({
  providedIn: 'root'
})
export class ProductoAdminService {

  private readonly apiUrl = '/backend/productos.php';

  constructor(
    private http: HttpClient,
    private authService: AuthService
  ) {}

  /** Obtiene todos los productos desde la BD (para el administrador) */
  getProductos(): Observable<ProductosAdminResponse> {
    return this.http.get<ProductosAdminResponse>(this.apiUrl).pipe(
      catchError(err => {
        console.error('[ProductoAdminService] Error al cargar productos:', err);
        return of({ status: 'error', data: [] });
      })
    );
  }

  /** Obtiene únicamente los productos publicados y con stock desde la BD (para el cliente) */
  getProductosPublicados(): Observable<ProductosAdminResponse> {
    return this.http.get<ProductosAdminResponse>(`${this.apiUrl}?publicados=1`).pipe(
      catchError(err => {
        console.error('[ProductoAdminService] Error al cargar productos publicados:', err);
        return of({ status: 'error', data: [] });
      })
    );
  }

  /**
   * Actualiza el stock de un producto en la BD.
   * Solo Administradores. Valida en frontend antes de llamar al backend.
   */
  actualizarStock(id_producto: number, stock: number): Observable<any> {
    const session = this.authService.getSession();
    if (!session || session.rol !== 'Administrador') {
      return of({ status: 'error', mensaje: 'Solo los administradores pueden modificar el stock.' });
    }

    return this.http.put<any>(this.apiUrl, {
      id_producto,
      id_usuario: parseInt(session.id_usuario),
      stock
    }).pipe(
      catchError(err => {
        const msg = err?.error?.mensaje || 'Error al actualizar el stock.';
        return of({ status: 'error', mensaje: msg });
      })
    );
  }

  /**
   * Actualiza el estado "publicado" de un producto en la BD.
   * Solo Administradores.
   */
  actualizarPublicado(id_producto: number, publicado: number): Observable<any> {
    const session = this.authService.getSession();
    if (!session || session.rol !== 'Administrador') {
      return of({ status: 'error', mensaje: 'Solo los administradores pueden modificar el estado de publicación.' });
    }

    return this.http.put<any>(this.apiUrl, {
      id_producto,
      id_usuario: parseInt(session.id_usuario),
      publicado
    }).pipe(
      catchError(err => {
        const msg = err?.error?.mensaje || 'Error al actualizar el estado de publicación.';
        return of({ status: 'error', mensaje: msg });
      })
    );
  }

  /** Obtiene la lista de categorías desde la BD, opcionalmente filtrada por categoría padre */
  getCategorias(categoriaPadre?: string): Observable<{ status: string; data: { id_categoria: number; nombre: string; categoria_padre?: string }[] }> {
    let url = `${this.apiUrl}?categorias=1`;
    if (categoriaPadre) {
      url += `&categoria_padre=${encodeURIComponent(categoriaPadre)}`;
    }
    return this.http.get<any>(url).pipe(
      catchError(err => {
        console.error('[ProductoAdminService] Error al cargar categorías:', err);
        return of({ status: 'error', data: [] });
      })
    );
  }

  /**
   * Crea un nuevo producto en la BD.
   * Solo Administradores.
   */
  crearProducto(datos: {
    nombre: string;
    descripcion: string;
    precio: number;
    stock: number;
    id_categoria?: number | null;
    nueva_subcategoria?: string;
    categoria_padre?: string;
    publicado: number;
    es_destacado: number;   // 1 = destacado, 0 = normal
  }): Observable<any> {
    const session = this.authService.getSession();
    if (!session || session.rol !== 'Administrador') {
      return of({ status: 'error', mensaje: 'Solo los administradores pueden crear productos. Iniciá sesión como Administrador.' });
    }

    return this.http.post<any>(this.apiUrl, {
      ...datos,
      id_usuario: parseInt(session.id_usuario)
    }).pipe(
      catchError(err => {
        const msg = err?.error?.mensaje || 'Error al crear el producto.';
        return of({ status: 'error', mensaje: msg });
      })
    );
  }


  /**
   * Valida un valor de stock localmente antes de enviarlo al backend.
   * Retorna null si es válido, o un mensaje de error si no lo es.
   */
  validarStock(valor: any): string | null {
    if (valor === null || valor === undefined || valor === '') {
      return 'El stock no puede estar vacío.';
    }
    const num = Number(valor);
    if (isNaN(num)) {
      return 'El stock debe ser un número válido.';
    }
    if (!Number.isInteger(num)) {
      return 'El stock debe ser un número entero (sin decimales).';
    }
    if (num < 0) {
      return 'El stock no puede ser negativo.';
    }
    return null; // válido
  }
}
