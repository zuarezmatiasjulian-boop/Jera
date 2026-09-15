import { Injectable, signal, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, of, tap } from 'rxjs';
import { CarritoItem, CarritoResponse } from '../models/carrito.model';
import { AuthService } from './auth.service';

@Injectable({
  providedIn: 'root'
})
export class CarritoService {

  private readonly apiUrl = '/backend/carrito.php';

  // Signal reactivo con los items del carrito
  private _items = signal<CarritoItem[]>([]);
  // Signal reactivo para el estado del carrito lateral (offcanvas)
  private _isDrawerOpen = signal<boolean>(false);

  // Computed signals para totales (recalculan automáticamente al cambiar _items)
  readonly items         = this._items.asReadonly();
  readonly isDrawerOpen  = this._isDrawerOpen.asReadonly();
  readonly totalItems    = computed(() => this._items().reduce((acc, i) => acc + i.cantidad, 0));
  readonly totalGeneral  = computed(() =>
    this._items().reduce((acc, i) => acc + (i.precio_unitario * i.cantidad), 0)
  );
  readonly cantidadLineas = computed(() => this._items().length);

  openDrawer(): void {
    this._isDrawerOpen.set(true);
  }

  closeDrawer(): void {
    this._isDrawerOpen.set(false);
  }

  toggleDrawer(): void {
    this._isDrawerOpen.update(v => !v);
  }

  constructor(
    private http: HttpClient,
    private authService: AuthService
  ) {}

  /** Emojis estáticos por nombre de producto (fallback amigable para la UI) */
  getEmoji(nombre: string): string {
    const n = nombre.toLowerCase();
    if (n.includes('chocolate'))      return '🍫';
    if (n.includes('frutilla'))       return '🍓';
    if (n.includes('mango'))          return '🥭';
    if (n.includes('limón') || n.includes('limon')) return '🍋';
    if (n.includes('arándano') || n.includes('arandano')) return '🫐';
    if (n.includes('vainilla'))       return '🍦';
    if (n.includes('dulce de leche')) return '🥜';
    if (n.includes('palet'))          return '🍭';
    if (n.includes('bombon'))         return '🍬';
    if (n.includes('torta'))          return '🎂';
    if (n.includes('copa'))           return '🍧';
    return '🍨';
  }

  /** Carga el carrito del usuario autenticado desde el backend */
  cargarCarrito(): Observable<CarritoResponse> {
    const session = this.authService.getSession();
    if (!session || session.rol !== 'Cliente') {
      this._items.set([]);
      return of({ status: 'error', data: [], total_items: 0, total_general: 0 });
    }

    return this.http.get<CarritoResponse>(`${this.apiUrl}?id_usuario=${session.id_usuario}`).pipe(
      tap(res => {
        if (res && res.status === 'success') {
          // Enriquecer con emojis para la UI
          const enriched = (res.data || []).map(item => ({
            ...item,
            emoji: this.getEmoji(item.nombre)
          }));
          this._items.set(enriched);
        }
      }),
      catchError(err => {
        console.error('[CarritoService] Error al cargar carrito:', err);
        return of({ status: 'error', data: [], total_items: 0, total_general: 0 });
      })
    );
  }

  /**
   * Agrega un producto al carrito.
   * Si ya existe, el backend acumula la cantidad.
   * Retorna el observable de la respuesta para que el componente maneje errores.
   */
  agregarProducto(id_producto: number, cantidad: number): Observable<any> {
    const session = this.authService.getSession();
    if (!session || session.rol !== 'Cliente') {
      return of({ status: 'error', mensaje: 'Solo los clientes pueden usar el carrito.' });
    }

    return this.http.post<any>(this.apiUrl, {
      id_usuario:  parseInt(session.id_usuario),
      id_producto,
      cantidad
    }).pipe(
      tap(res => {
        if (res && res.status === 'success') {
          // Recargar para tener datos frescos del backend y abrir el carrito lateral
          this.cargarCarrito().subscribe();
          this.openDrawer();
        }
      }),
      catchError(err => {
        const msg = err?.error?.mensaje || 'Error al agregar el producto al carrito.';
        return of({ status: 'error', mensaje: msg });
      })
    );
  }

  /**
   * Actualiza la cantidad de un item existente en el carrito.
   * Retorna el observable para manejo de errores en el componente.
   */
  actualizarCantidad(id_carrito: number, cantidad: number): Observable<any> {
    const session = this.authService.getSession();
    if (!session) return of({ status: 'error', mensaje: 'No autenticado.' });

    return this.http.put<any>(this.apiUrl, {
      id_carrito,
      id_usuario: parseInt(session.id_usuario),
      cantidad
    }).pipe(
      tap(res => {
        if (res && res.status === 'success') {
          // Actualizar localmente sin re-fetch para respuesta instantánea
          this._items.update(items =>
            items.map(item =>
              item.id_carrito === id_carrito
                ? { ...item, cantidad, subtotal: item.precio_unitario * cantidad }
                : item
            )
          );
        }
      }),
      catchError(err => {
        const msg = err?.error?.mensaje || 'Error al actualizar la cantidad.';
        return of({ status: 'error', mensaje: msg });
      })
    );
  }

  /** Elimina un item del carrito */
  eliminarItem(id_carrito: number): Observable<any> {
    const session = this.authService.getSession();
    if (!session) return of({ status: 'error', mensaje: 'No autenticado.' });

    return this.http.request<any>('delete', this.apiUrl, {
      body: {
        id_carrito,
        id_usuario: parseInt(session.id_usuario)
      }
    }).pipe(
      tap(res => {
        if (res && res.status === 'success') {
          this._items.update(items => items.filter(i => i.id_carrito !== id_carrito));
        }
      }),
      catchError(err => {
        const msg = err?.error?.mensaje || 'Error al eliminar el producto.';
        return of({ status: 'error', mensaje: msg });
      })
    );
  }

  /** Vacía completamente el carrito del usuario */
  vaciarCarrito(): Observable<any> {
    const session = this.authService.getSession();
    if (!session) return of({ status: 'error', mensaje: 'No autenticado.' });

    return this.http.request<any>('delete', this.apiUrl, {
      body: {
        id_usuario: parseInt(session.id_usuario),
        vaciar: true
      }
    }).pipe(
      tap(res => {
        if (res && res.status === 'success') {
          this._items.set([]);
        }
      }),
      catchError(err => {
        const msg = err?.error?.mensaje || 'Error al vaciar el carrito.';
        return of({ status: 'error', mensaje: msg });
      })
    );
  }

  /** Limpia el estado local (sin llamada al backend) — usar al cerrar sesión */
  limpiarEstadoLocal(): void {
    this._items.set([]);
  }
}
