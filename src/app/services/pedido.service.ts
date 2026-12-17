import { Injectable, OnDestroy, NgZone } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, Subject, catchError, of, tap } from 'rxjs';
import {
  CrearPedidoPayload,
  Pedido,
  PedidosPendientesResponse,
  AceptarPedidoResponse,
  CambiarEstadoPedidoResponse,
  Factura
} from '../models/pedido.model';
import { AuthService } from './auth.service';

@Injectable({
  providedIn: 'root'
})
export class PedidoService implements OnDestroy {

  private readonly apiUrl = '/backend/pedidos.php';

  // ─── SSE — Server-Sent Events ────────────────────────────
  private eventSource: EventSource | null = null;
  private _nuevoPedido$ = new Subject<Pedido[]>();

  /** Observable al que el AdminComponent se suscribe para recibir pedidos en tiempo real */
  readonly nuevoPedido$ = this._nuevoPedido$.asObservable();

  constructor(
    private http: HttpClient,
    private authService: AuthService,
    private ngZone: NgZone
  ) {}

  ngOnDestroy(): void {
    this.cerrarSSE();
  }

  // ─── SSE — Iniciar escucha de pedidos en tiempo real ─────

  /** Número máximo de reconexiones para evitar bucles infinitos */
  private sseRetryCount  = 0;
  private readonly MAX_SSE_RETRIES = 5;
  private sseRetryTimer: ReturnType<typeof setTimeout> | null = null;

  iniciarSSE(): void {
    const session = this.authService.getSession();
    if (!session || session.rol !== 'Administrador') return;
    if (this.eventSource) return; // Ya conectado

    if (this.sseRetryTimer) {
      clearTimeout(this.sseRetryTimer);
      this.sseRetryTimer = null;
    }

    // Si se superó el límite de reintentos, detener silenciosamente
    if (this.sseRetryCount >= this.MAX_SSE_RETRIES) {
      console.warn('[SSE] Límite de reintentos alcanzado. SSE deshabilitado hasta recargar la página.');
      return;
    }

    const tokenParam = session.token ? `&token=${encodeURIComponent(session.token)}` : '';
    const url = `${this.apiUrl}?stream=1&id_usuario=${session.id_usuario}${tokenParam}`;
    this.eventSource = new EventSource(url);

    this.eventSource.addEventListener('pedidos', (event: MessageEvent) => {
      try {
        const payload = JSON.parse(event.data);
        if (payload.pedidos && payload.pedidos.length > 0) {
          // Ejecutar dentro de NgZone para asegurar que Angular detecte los cambios del SSE
          this.ngZone.run(() => {
            this._nuevoPedido$.next(payload.pedidos);
          });
        }
      } catch { /* Ignorar parse errors */ }
    });

    // El stream PHP termina limpiamente con evento 'end' (luego de 60s)
    // → reconectar inmediatamente sin contar como error
    this.eventSource.addEventListener('end', () => {
      this.cerrarSSE();
      this.sseRetryCount = 0; // Reset: fin limpio del stream
      this.sseRetryTimer = setTimeout(() => this.iniciarSSE(), 1000);
    });

    this.eventSource.onopen = () => {
      this.sseRetryCount = 0; // Conexión exitosa → reset de reintentos
    };

    this.eventSource.onerror = () => {
      this.cerrarSSE();
      this.sseRetryCount++;

      if (this.sseRetryCount >= this.MAX_SSE_RETRIES) {
        console.warn(`[SSE] Error persistente tras ${this.sseRetryCount} intentos. Se detiene la reconexión.`);
        return;
      }

      // Backoff exponencial: 5s, 10s, 20s, 40s, 80s
      const delay = Math.min(5000 * Math.pow(2, this.sseRetryCount - 1), 60000);
      console.warn(`[SSE] Error de conexión. Reintento ${this.sseRetryCount}/${this.MAX_SSE_RETRIES} en ${delay / 1000}s`);
      this.sseRetryTimer = setTimeout(() => this.iniciarSSE(), delay);
    };
  }

  cerrarSSE(): void {
    if (this.sseRetryTimer) {
      clearTimeout(this.sseRetryTimer);
      this.sseRetryTimer = null;
    }
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
    }
  }

  // ─── Crear pedido (Cliente) ───────────────────────────────

  crearPedido(payload: CrearPedidoPayload): Observable<any> {
    return this.http.post<any>(this.apiUrl, payload).pipe(
      tap(res => {
        // Log de éxito para debugging
        console.log('[PedidoService] Pedido creado OK:', res);
      }),
      catchError(err => {
        // Log detallado del error HTTP para diagnóstico en DevTools
        console.error('[PedidoService] Error HTTP al crear pedido:', {
          status:  err?.status,
          url:     err?.url,
          message: err?.message,
          body:    err?.error
        });
        // Extraer el mensaje del backend (400/403/409/500) o usar genérico
        const msg = err?.error?.mensaje
          || err?.error?.message
          || `Error ${err?.status ?? ''}: No se pudo confirmar el pedido.`;
        return of({ status: 'error', mensaje: msg });
      })
    );
  }

  // ─── Aceptar pedido (Admin) ───────────────────────────────

  aceptarPedido(id_pedido: number): Observable<AceptarPedidoResponse> {
    const session = this.authService.getSession();
    const id_usuario = session ? parseInt(session.id_usuario) : 0;

    return this.http.post<AceptarPedidoResponse>(
      `${this.apiUrl}?action=aceptar&id=${id_pedido}`,
      { id_usuario }
    ).pipe(
      catchError(err => {
        const msg = err?.error?.mensaje || 'Error al aceptar el pedido.';
        return of({ status: 'error', mensaje: msg } as AceptarPedidoResponse);
      })
    );
  }

  // ─── Cambiar estado de pedido y stock (Admin) ─────────────

  cambiarEstadoPedido(id_pedido: number, estado: 'Pendiente' | 'Aceptado' | 'Entregado' | 'Cancelado'): Observable<CambiarEstadoPedidoResponse> {
    const session = this.authService.getSession();
    const id_usuario = session ? parseInt(session.id_usuario) : 0;

    return this.http.post<CambiarEstadoPedidoResponse>(
      '/backend/cambiar-estado-pedido.php',
      { id_pedido, estado, id_usuario }
    );
  }

  // ─── Factura de pedido (Admin) ───────────────────────────

  getFacturaPedido(id_pedido: number): Observable<{ status: string; factura?: Factura; mensaje?: string }> {
    return this.http.get<{ status: string; factura?: Factura; mensaje?: string }>(
      `${this.apiUrl}?action=factura&id=${id_pedido}`
    ).pipe(
      catchError(err => {
        console.error(`[PedidoService] Error al obtener factura del pedido #${id_pedido}:`, err);
        return of({ status: 'error', mensaje: 'No se pudo obtener la factura del pedido.' });
      })
    );
  }

  // ─── Listar pedidos (Admin) ───────────────────────────────

  getPedidos(estado?: string): Observable<PedidosPendientesResponse> {
    const session = this.authService.getSession();
    const idUsuario = session?.id_usuario || '4';
    const estadoParam = estado ? `&estado=${encodeURIComponent(estado)}` : '';

    return this.http.get<PedidosPendientesResponse>(
      `${this.apiUrl}?id_usuario=${idUsuario}${estadoParam}`
    ).pipe(
      catchError(err => {
        console.error('[PedidoService] Error al obtener pedidos:', err);
        return of({ status: 'success', data: [], total: 0 });
      })
    );
  }

  getPedidosPendientes(): Observable<PedidosPendientesResponse> {
    // Permite que la vista inicial recupere tanto pedidos pendientes como aceptados/confirmados
    return this.getPedidos('Pendiente,Aceptado,Confirmado');
  }
}
