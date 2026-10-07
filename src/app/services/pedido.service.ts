import { Injectable, OnDestroy } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, Subject, catchError, of, tap } from 'rxjs';
import {
  CrearPedidoPayload,
  Pedido,
  PedidosPendientesResponse,
  AceptarPedidoResponse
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
    private authService: AuthService
  ) {}

  ngOnDestroy(): void {
    this.cerrarSSE();
  }

  // ─── SSE — Iniciar escucha de pedidos en tiempo real ─────

  iniciarSSE(): void {
    const session = this.authService.getSession();
    if (!session || session.rol !== 'Administrador') return;
    if (this.eventSource) return; // Ya conectado

    const url = `${this.apiUrl}?stream=1&id_usuario=${session.id_usuario}`;
    this.eventSource = new EventSource(url);

    this.eventSource.addEventListener('pedidos', (event: MessageEvent) => {
      try {
        const payload = JSON.parse(event.data);
        if (payload.pedidos && payload.pedidos.length > 0) {
          this._nuevoPedido$.next(payload.pedidos);
        }
      } catch { /* Ignorar parse errors */ }
    });

    this.eventSource.onerror = () => {
      // Reconectar automáticamente después de 5 segundos si la conexión cae
      this.cerrarSSE();
      setTimeout(() => this.iniciarSSE(), 5000);
    };
  }

  cerrarSSE(): void {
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

  // ─── Listar pedidos (Admin) ───────────────────────────────

  getPedidosPendientes(): Observable<PedidosPendientesResponse> {
    const session = this.authService.getSession();
    if (!session || session.rol !== 'Administrador') {
      return of({ status: 'error', data: [], total: 0 });
    }

    return this.http.get<PedidosPendientesResponse>(
      `${this.apiUrl}?id_usuario=${session.id_usuario}&estado=Pendiente`
    ).pipe(
      catchError(err => {
        console.error('[PedidoService] Error al obtener pedidos:', err);
        return of({ status: 'error', data: [], total: 0 });
      })
    );
  }
}
