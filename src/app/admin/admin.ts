import { Component, OnInit, OnDestroy, ChangeDetectorRef, NgZone } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { Subscription, finalize } from 'rxjs';

import { AuthService, UserSession } from '../services/auth.service';
import { OfertaService } from '../services/oferta.service';
import { Oferta } from '../models/oferta.model';
import { ProductoAdminService } from '../services/producto-admin.service';
import { PedidoService } from '../services/pedido.service';
import { Pedido, Factura } from '../models/pedido.model';
import { ComprobanteComponent } from '../comprobante/comprobante';
import { ResumenService } from '../services/resumen.service';
import { ResumenGeneralResponse, ResumenPedido } from '../models/resumen.model';
import { UsuarioAdminService } from '../services/usuario-admin.service';
import { ClienteConCompras } from '../models/usuarios-compras.model';

export interface ProductOption {
  id: string;
  name: string;
}

@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, ComprobanteComponent],
  templateUrl: './admin.html',
  styleUrl: './admin.css'
})
export class AdminComponent implements OnInit, OnDestroy {

  adminUser: UserSession | null = null;
  activeTab: string = 'resumen';

  // ─── Permisos y Usuarios (Modular) ──────────────────────
  subTabUsuarios: 'clientes_compras' = 'clientes_compras';
  clientesCompras: ClienteConCompras[] = [];
  cargandoClientesCompras: boolean = false;
  filtroBusquedaCliente: string = '';

  // ─── Resumen General y Reportes ────────────────────────
  totalFacturadoHoy: number = 0;
  totalFacturadoMes: number = 0;
  totalFacturadoMesFiltrado: number = 0;

  get totalHoy(): number {
    return this.totalFacturadoHoy;
  }
  set totalHoy(val: number) {
    this.totalFacturadoHoy = val;
  }

  pedidosResumen: ResumenPedido[] = [];
  cargandoResumen: boolean = false;
  descargandoReporteWord: boolean = false;

  mesSeleccionado: number = new Date().getMonth() + 1;
  anioSeleccionado: number = new Date().getFullYear();

  readonly meses = [
    { value: 1, label: 'Enero' },
    { value: 2, label: 'Febrero' },
    { value: 3, label: 'Marzo' },
    { value: 4, label: 'Abril' },
    { value: 5, label: 'Mayo' },
    { value: 6, label: 'Junio' },
    { value: 7, label: 'Julio' },
    { value: 8, label: 'Agosto' },
    { value: 9, label: 'Septiembre' },
    { value: 10, label: 'Octubre' },
    { value: 11, label: 'Noviembre' },
    { value: 12, label: 'Diciembre' }
  ];

  aniosDisponibles: number[] = [
    new Date().getFullYear() - 2,
    new Date().getFullYear() - 1,
    new Date().getFullYear(),
    new Date().getFullYear() + 1
  ];

  // ─── Ofertas ───────────────────────────────────────────
  ofertas: Oferta[] = [];
  productosDisponibles: ProductOption[] = [];
  mostrarModalOferta: boolean = false;
  modoEdicion: boolean = false;
  id_oferta_edit: string | number | null = null;
  descripcion: string = '';
  descuento: number | null = null;
  fecha_inicio: string = '';
  fecha_final: string = '';
  id_producto_sel: string = '';

  // ─── Pedidos (SSE & Historial) ─────────────────────────
  pedidos: Pedido[] = [];
  filtroEstadoPedido: 'todos' | 'Pendiente' | 'Aceptado' | 'Cancelado' = 'todos';
  cargandoPedidos   = false;
  cargando          = false;
  haySseConectado   = false;
  /** Indica que llegaron pedidos nuevos por SSE (pulso visual) */
  nuevoPedidoFlash  = false;
  cambiandoEstadoId = -1;

  // Mapa en memoria para guardar las facturas por ID de pedido
  facturasPorPedido: Map<number, Factura> = new Map();
  cargandoFacturaId = -1;

  // ─── Factura modal (al aceptar pedido o generar factura) ─
  mostrarModalFactura = false;
  facturaActual: Factura | null = null;
  aceptandoPedidoId   = -1;
  alertasStockBajo: Array<{ id_producto: number; nombre: string; stock: number }> = [];

  // ─── Comprobante / Presupuesto X ─────────────────────────
  mostrarModalComprobante = false;
  pedidoIdComprobante     = 0;

  // ─── Mensajes generales ────────────────────────────────
  errorMsg   = '';
  successMsg = '';

  private sseSubscription?: Subscription;
  private pedidosSubscription?: Subscription;

  // Accesores y contadores
  get pedidosPendientes(): Pedido[] {
    return this.pedidos;
  }

  get totalPedidos(): number {
    return this.pedidos ? this.pedidos.length : 0;
  }

  get totalPendientes(): number {
    if (!this.pedidos) return 0;
    return this.pedidos.filter(p => p.estado === 'Pendiente').length;
  }

  get totalAceptados(): number {
    if (!this.pedidos) return 0;
    return this.pedidos.filter(p => p.estado === 'Aceptado' || p.estado === 'Confirmado').length;
  }

  get totalCancelados(): number {
    if (!this.pedidos) return 0;
    return this.pedidos.filter(p => p.estado === 'Cancelado').length;
  }

  get pedidosFiltrados(): Pedido[] {
    if (this.filtroEstadoPedido === 'todos') {
      return this.pedidos;
    }
    if (this.filtroEstadoPedido === 'Aceptado') {
      return this.pedidos.filter(p => p.estado === 'Aceptado' || p.estado === 'Confirmado');
    }
    return this.pedidos.filter(p => p.estado === this.filtroEstadoPedido);
  }

  constructor(
    public  authService:          AuthService,
    public  ofertaService:        OfertaService,
    public  productoAdminService: ProductoAdminService,
    private pedidoService:        PedidoService,
    private resumenService:       ResumenService,
    private usuarioAdminService:  UsuarioAdminService,
    private router:               Router,
    private cdr:                  ChangeDetectorRef,
    private ngZone:               NgZone
  ) {}

  ngOnInit(): void {
    this.adminUser = this.authService.getSession();
    this.cargarProductos();
    this.ofertaService.ofertas$.subscribe(data => {
      this.ofertas = data;
      this.cdr.detectChanges();
    });

    // Cargar métricas del resumen general inicial
    this.cargarResumen();

    // Cargar pedidos iniciales (pendientes + aceptados) por HTTP GET de respaldo
    // e iniciar la suscripción SSE en tiempo real de forma paralela
    this.cargarPedidos();
    this.conectarSSE();
  }

  ngOnDestroy(): void {
    this.pedidoService.cerrarSSE();
    this.sseSubscription?.unsubscribe();
    this.pedidosSubscription?.unsubscribe();
  }

  // ─── SSE — Conexión tiempo real ─────────────────────────

  private conectarSSE(): void {
    this.pedidoService.iniciarSSE();
    this.haySseConectado = true;

    // Suscribirse al Subject de pedidos en tiempo real
    this.sseSubscription?.unsubscribe();
    this.sseSubscription = this.pedidoService.nuevoPedido$.subscribe(pedidosSSE => {
      this.ngZone.run(() => {
        if (!pedidosSSE || pedidosSSE.length === 0) return;

        const mapaExistentes = new Map(this.pedidos.map((p, idx) => [p.id_pedido, idx]));
        const novedades: Pedido[] = [];

        for (const p of pedidosSSE) {
          if (!mapaExistentes.has(p.id_pedido)) {
            novedades.push(p);
          } else {
            // Si ya existe en la lista, sincronizar su estado de forma reactiva si cambió
            const idx = mapaExistentes.get(p.id_pedido)!;
            const actual = this.pedidos[idx];
            if (actual.estado !== p.estado || actual.total !== p.total) {
              this.pedidos[idx] = { ...actual, ...p };
            }
          }
        }

        if (novedades.length > 0) {
          // Incorporar pedidos nuevos al inicio de la lista
          this.pedidos = [...novedades, ...this.pedidos];

          // Pulso visual para alertar al admin
          this.nuevoPedidoFlash = true;
          setTimeout(() => {
            this.nuevoPedidoFlash = false;
            this.cdr.detectChanges();
          }, 3000);

          // Notificación de nuevo pedido
          const primerNuevo = novedades[0];
          const nomCliente = [primerNuevo.nombre_cliente, primerNuevo.apellido_cliente].filter(Boolean).join(' ') || 'Cliente';
          this.mostrarExito(
            `🔔 Nuevo pedido entrante: #${primerNuevo.id_pedido} — ${nomCliente}`
          );

          // Cambiar a la pestaña de pedidos automáticamente si no está activa
          if (this.activeTab !== 'pedidos') {
            this.activeTab = 'pedidos';
          }
        }

        // Si la carga inicial aún estaba pendiente cuando llegó el evento SSE, finalizar spinner
        if (this.cargandoPedidos || this.cargando) {
          this.cargandoPedidos = false;
          this.cargando        = false;
        }

        this.cdr.detectChanges();
      });
    });
  }

  // ─── Cargar pedidos iniciales ────────────────────────────

  cargarPedidos(): void {
    this.cargandoPedidos = true;
    this.cargando        = true;
    this.cdr.detectChanges();

    this.pedidosSubscription?.unsubscribe();
    this.pedidosSubscription = this.pedidoService.getPedidos('todos')
      .pipe(
        finalize(() => {
          this.cargandoPedidos = false;
          this.cargando        = false;
          this.cdr.detectChanges();
        })
      )
      .subscribe({
        next: (res) => {
          this.cargandoPedidos = false;
          this.cargando        = false;
          if (res && res.status === 'success' && Array.isArray(res.data)) {
            this.pedidos = res.data;
          } else if (res && Array.isArray((res as any).pedidos)) {
            this.pedidos = (res as any).pedidos;
          } else if (res && Array.isArray(res.data)) {
            this.pedidos = res.data;
          } else {
            this.pedidos = [];
          }
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.cargandoPedidos = false;
          this.cargando        = false;
          console.error('[AdminComponent] Error al cargar pedidos:', err);
          this.mostrarError('No se pudieron cargar los pedidos.');
          this.cdr.detectChanges();
        }
      });
  }

  // Alias para retrocompatibilidad
  cargarPedidosPendientes(): void {
    this.cargarPedidos();
  }

  // ─── Aceptar pedido ─────────────────────────────────────

  aceptarPedido(pedido: Pedido): void {
    if (this.aceptandoPedidoId !== -1) return; // Ya hay uno en proceso
    this.aceptandoPedidoId = pedido.id_pedido;
    this.errorMsg = '';

    this.pedidoService.aceptarPedido(pedido.id_pedido).subscribe({
      next: (res) => {
        this.aceptandoPedidoId = -1;
        if (res.status === 'success') {
          // a) Actualización inmediata en el estado local del componente:
          // El pedido permanece visible en la tabla con estado 'Aceptado'
          const idx = this.pedidos.findIndex(p => p.id_pedido === pedido.id_pedido);
          if (idx !== -1) {
            this.pedidos[idx] = {
              ...this.pedidos[idx],
              estado: 'Aceptado'
            };
            this.pedidos = [...this.pedidos];
          }

          // b) Guardar la factura en caché local y abrir modal
          if (res.factura) {
            this.facturasPorPedido.set(pedido.id_pedido, res.factura);
            this.facturaActual           = res.factura;
            this.pedidoIdComprobante     = pedido.id_pedido;
            this.alertasStockBajo        = (res as any).alertas_stock_bajo || [];
            this.mostrarModalFactura     = true;
          }
          this.mostrarExito(`✅ Pedido #${pedido.id_pedido} aceptado exitosamente.`);
          if (this.pedidosResumen.length > 0 || this.totalFacturadoHoy > 0) {
            this.cargarResumen();
          }

        } else {
          this.mostrarError(res.mensaje || 'No se pudo aceptar el pedido.');
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.aceptandoPedidoId = -1;
        this.mostrarError('Error de conexión al aceptar el pedido.');
        this.cdr.detectChanges();
      }
    });
  }

  // ─── Selector Desplegable de Estado de Pedido ───────────

  onCambiarEstadoPedido(pedido: Pedido, event: Event): void {
    const selectElem = event.target as HTMLSelectElement;
    let nuevoEstado = (selectElem.value || '').trim() as 'Pendiente' | 'Aceptado' | 'Cancelado';

    // Normalización de valor exacto según ENUM de MySQL
    if (nuevoEstado.toLowerCase() === 'aceptado') nuevoEstado = 'Aceptado';
    else if (nuevoEstado.toLowerCase() === 'cancelado') nuevoEstado = 'Cancelado';
    else if (nuevoEstado.toLowerCase() === 'pendiente') nuevoEstado = 'Pendiente';

    const estadoPrevio = pedido.estado;

    if (nuevoEstado === estadoPrevio) return;

    if (nuevoEstado === 'Cancelado') {
      const confirmado = window.confirm(
        `¿Deseas cancelar el pedido #${pedido.id_pedido}? Se repondrá el stock de los productos asociados.`
      );
      if (!confirmado) {
        selectElem.value = estadoPrevio === 'Confirmado' ? 'Aceptado' : estadoPrevio;
        return;
      }
    }

    this.cambiandoEstadoId = pedido.id_pedido;
    this.errorMsg = '';

    this.pedidoService.cambiarEstadoPedido(pedido.id_pedido, nuevoEstado).subscribe({
      next: (res) => {
        console.log('Respuesta cambiar estado:', res);
        this.cambiandoEstadoId = -1;

        // Actualización explícita del estado del pedido en la lista local antes de llamar a cargarResumen()
        pedido.estado = nuevoEstado;

        const idx = this.pedidos.findIndex(p => p.id_pedido === pedido.id_pedido);
        if (idx !== -1) {
          this.pedidos[idx] = {
            ...this.pedidos[idx],
            estado: nuevoEstado
          };
          this.pedidos = [...this.pedidos];
        }

        if (res.factura) {
          this.facturasPorPedido.set(pedido.id_pedido, res.factura);
          this.facturaActual       = res.factura;
          this.pedidoIdComprobante = pedido.id_pedido;
          this.alertasStockBajo    = res.alertas_stock_bajo || [];
        }

        this.cargarResumen();
        this.mostrarExito(res.message || res.mensaje || `Pedido #${pedido.id_pedido} actualizado a ${nuevoEstado}.`);
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error al cambiar estado del pedido:', err);
        this.cambiandoEstadoId = -1;

        // La reversión al estado anterior ÚNICAMENTE se ejecuta dentro del bloque error del subscribe
        pedido.estado = estadoPrevio;
        selectElem.value = estadoPrevio === 'Confirmado' ? 'Aceptado' : estadoPrevio;

        const msg = err?.error?.message || err?.error?.mensaje || 'Error al actualizar el estado del pedido.';
        this.mostrarError(msg);
        this.cdr.detectChanges();
      }
    });
  }

  // ─── Generar Factura de pedido aceptado ──────────────────

  /**
   * Abre o genera la factura completa para un pedido aceptado directamente desde su fila
   */
  generarFacturaDePedido(pedido: Pedido): void {
    // 1. Si ya tenemos la factura en memoria
    if (this.facturasPorPedido.has(pedido.id_pedido)) {
      this.facturaActual           = this.facturasPorPedido.get(pedido.id_pedido)!;
      this.pedidoIdComprobante     = pedido.id_pedido;
      this.mostrarModalFactura     = true;
      this.cdr.detectChanges();
      return;
    }

    // 2. Si no, consultar la API para obtener el comprobante completo
    this.cargandoFacturaId = pedido.id_pedido;
    this.cdr.detectChanges();
    this.pedidoService.getFacturaPedido(pedido.id_pedido).subscribe({
      next: (res) => {
        this.cargandoFacturaId = -1;
        if (res.status === 'success' && res.factura) {
          this.facturasPorPedido.set(pedido.id_pedido, res.factura);
          this.facturaActual           = res.factura;
          this.pedidoIdComprobante     = pedido.id_pedido;
          this.mostrarModalFactura     = true;
        } else {
          // Fallback con los datos disponibles del pedido
          const facturaFallback = this.construirFacturaFallback(pedido);
          this.facturasPorPedido.set(pedido.id_pedido, facturaFallback);
          this.facturaActual           = facturaFallback;
          this.pedidoIdComprobante     = pedido.id_pedido;
          this.mostrarModalFactura     = true;
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.cargandoFacturaId = -1;
        const facturaFallback = this.construirFacturaFallback(pedido);
        this.facturasPorPedido.set(pedido.id_pedido, facturaFallback);
        this.facturaActual           = facturaFallback;
        this.pedidoIdComprobante     = pedido.id_pedido;
        this.mostrarModalFactura     = true;
        this.cdr.detectChanges();
      }
    });
  }

  private construirFacturaFallback(pedido: Pedido): Factura {
    return {
      num_comprobante:  pedido.id_pedido,
      num_formateado:   String(pedido.id_pedido).padStart(8, '0'),
      fecha:            pedido.fecha || new Date().toISOString(),
      metodo_pago:      pedido.metodo_pago || 'Efectivo',
      alias_pago:       pedido.alias_pago || null,
      cliente: {
        nombre:    pedido.nombre_cliente || 'Cliente',
        apellido:  pedido.apellido_cliente || '',
        correo:    pedido.correo_cliente || '',
        cuil:      '',
        telefono:  '',
        direccion: '',
        ciudad:    ''
      },
      items: pedido.detalles && pedido.detalles.length > 0
        ? pedido.detalles.map(d => ({
            codigo:          d.id_producto,
            descripcion:     d.nombre || `Producto #${d.id_producto}`,
            cantidad:        d.cantidad,
            precio_unitario: d.precio_unitario,
            descuento:       d.descuento || 0,
            importe:         d.subtotal
          }))
        : [{
            codigo:          pedido.id_pedido,
            descripcion:     `Pedido #${pedido.id_pedido}`,
            cantidad:        1,
            precio_unitario: Number(pedido.total),
            descuento:       0,
            importe:         Number(pedido.total)
          }],
      subtotal:        Number(pedido.total),
      descuento_total: 0,
      iva:             0,
      total:           Number(pedido.total)
    };
  }

  cerrarModalFactura(): void {
    this.mostrarModalFactura = false;
    this.facturaActual       = null;
    this.alertasStockBajo    = [];
    this.cdr.detectChanges();
  }

  // ─── Comprobante ─────────────────────────────────────────

  /** Abre el modal del comprobante con los datos del pedido ya aceptado */
  generarComprobante(factura: Factura, idPedido: number): void {
    this.facturaActual          = factura;
    this.pedidoIdComprobante    = idPedido;
    this.mostrarModalComprobante = true;
    this.cdr.detectChanges();
  }

  cerrarModalComprobante(): void {
    this.mostrarModalComprobante = false;
    this.cdr.detectChanges();
  }

  // ─── Helpers de UI & Tabs ──────────────────────────────
  get nombreMesSeleccionado(): string {
    return this.meses.find(m => m.value === Number(this.mesSeleccionado))?.label || `Mes ${this.mesSeleccionado}`;
  }

  setTab(tab: string): void {
    this.activeTab = tab;
    if (tab === 'pedidos' && this.pedidos.length === 0) {
      this.cargarPedidos();
    }
    if (tab === 'resumen') {
      this.cargarResumen();
    }
    if (tab === 'usuarios' && this.clientesCompras.length === 0) {
      this.cargarClientesCompras();
    }
    this.cdr.detectChanges();
  }

  // ─── Resumen General & Reporte Mensual ───────────────────

  cargarResumen(): void {
    this.cargandoResumen = true;
    this.cdr.detectChanges();

    this.resumenService.getResumen(this.mesSeleccionado, this.anioSeleccionado).subscribe({
      next: (res) => {
        this.cargandoResumen = false;
        console.log('Resumen API Response:', res);
        if (res.status === 'success') {
          this.totalFacturadoHoy          = Number(res.total_hoy ?? 0);
          this.totalFacturadoMes          = Number(res.total_mes ?? 0);
          this.totalFacturadoMesFiltrado  = Number(res.total_mes_filtrado ?? 0);
          const estadosAceptados          = ['aceptado'];
          this.pedidosResumen             = (res.pedidos || []).filter(p => estadosAceptados.includes((p.estado || '').toLowerCase().trim()));
        } else {
          this.mostrarError(res.mensaje || 'Error al obtener datos del resumen.');
        }
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.cargandoResumen = false;
        console.error('[AdminComponent] Error al cargar resumen:', err);
        this.mostrarError('Error de conexión al cargar las métricas de resumen.');
        this.cdr.detectChanges();
      }
    });
  }

  onFiltroMesAnioChange(): void {
    this.cargarResumen();
  }

  async descargarReporteWord(): Promise<void> {
    if (this.descargandoReporteWord) return;
    this.descargandoReporteWord = true;
    this.cdr.detectChanges();

    const nombreMes = this.nombreMesSeleccionado;
    const dataReporte: ResumenGeneralResponse = {
      status: 'success',
      total_hoy: this.totalFacturadoHoy,
      total_mes: this.totalFacturadoMes,
      total_mes_filtrado: this.totalFacturadoMesFiltrado,
      cantidad_pedidos: this.pedidosResumen.length,
      mes: Number(this.mesSeleccionado),
      anio: Number(this.anioSeleccionado),
      pedidos: this.pedidosResumen
    };

    try {
      await this.resumenService.descargarReporteWord(dataReporte, nombreMes);
      this.mostrarExito(`📄 Reporte mensual de ${nombreMes} ${this.anioSeleccionado} descargado en formato Word (.docx).`);
    } catch (err) {
      console.error('[AdminComponent] Error al generar documento Word:', err);
      this.mostrarError('No se pudo generar el documento Word del reporte.');
    } finally {
      this.descargandoReporteWord = false;
      this.cdr.detectChanges();
    }
  }

  // ─── Permisos y Usuarios — Clientes con Compras ──────────

  setSubTabUsuarios(subTab: 'clientes_compras' = 'clientes_compras'): void {
    this.subTabUsuarios = subTab;
    if (this.clientesCompras.length === 0) {
      this.cargarClientesCompras();
    }
    this.cdr.detectChanges();
  }

  cargarClientesCompras(): void {
    this.cargandoClientesCompras = true;
    this.cdr.detectChanges();

    this.usuarioAdminService.getClientesCompras().subscribe({
      next: (res) => {
        this.cargandoClientesCompras = false;
        if (res.status === 'success') {
          this.clientesCompras = (res.clientes || []).map(c => ({
            ...c,
            expandido: false
          }));
        } else {
          this.mostrarError(res.mensaje || 'Error al obtener clientes con compras.');
        }
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.cargandoClientesCompras = false;
        console.error('[AdminComponent] Error al cargar clientes con compras:', err);
        this.mostrarError('Error de conexión al cargar clientes y compras.');
        this.cdr.detectChanges();
      }
    });
  }

  toggleAcordeonCliente(cliente: ClienteConCompras): void {
    cliente.expandido = !cliente.expandido;
    this.cdr.detectChanges();
  }

  get clientesFiltrados(): ClienteConCompras[] {
    if (!this.filtroBusquedaCliente.trim()) {
      return this.clientesCompras;
    }
    const term = this.filtroBusquedaCliente.toLowerCase().trim();
    return this.clientesCompras.filter(c =>
      (c.nombre_completo && c.nombre_completo.toLowerCase().includes(term)) ||
      (c.correo && c.correo.toLowerCase().includes(term)) ||
      (c.telefono && c.telefono.toLowerCase().includes(term))
    );
  }

  get granTotalGastadoClientes(): number {
    return this.clientesCompras.reduce((acc, c) => acc + (c.total_gastado || 0), 0);
  }

  logout(): void {
    this.pedidoService.cerrarSSE();
    this.authService.logout();
    this.router.navigate(['/login']);
  }

  formatPrice(n: number | string): string {
    return Number(n).toLocaleString('es-AR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  formatFecha(fecha: string): string {
    return new Date(fecha).toLocaleString('es-AR', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
  }

  private mostrarError(msg: string): void {
    this.errorMsg   = msg;
    this.successMsg = '';
    setTimeout(() => { this.errorMsg = ''; }, 6000);
  }

  private mostrarExito(msg: string): void {
    this.successMsg = msg;
    this.errorMsg   = '';
    setTimeout(() => { this.successMsg = ''; }, 5000);
  }

  // ─── Productos ──────────────────────────────────────────

  cargarProductos(): void {
    this.productoAdminService.getProductos().subscribe({
      next: (res) => {
        if (res && res.status === 'success' && Array.isArray(res.data)) {
          this.productosDisponibles = res.data.map(p => ({
            id: String(p.id_producto),
            name: `${p.nombre}`
          }));
        }
      },
      error: (err) => { console.error('Error al cargar productos en Admin:', err); }
    });
  }

  // ─── Ofertas CRUD ───────────────────────────────────────

  abrirModalNueva(): void {
    this.modoEdicion   = false;
    this.id_oferta_edit = null;
    this.descripcion   = '';
    this.descuento     = null;
    const now    = new Date();
    const future = new Date();
    future.setDate(now.getDate() + 30);
    this.fecha_inicio = now.toISOString().slice(0, 16);
    this.fecha_final  = future.toISOString().slice(0, 16);
    this.id_producto_sel    = '';
    this.errorMsg           = '';
    this.mostrarModalOferta = true;
  }

  editarOferta(oferta: Oferta): void {
    this.modoEdicion     = true;
    this.id_oferta_edit  = oferta.id_oferta;
    this.descripcion     = oferta.descripcion;
    this.descuento       = oferta.descuento;
    this.fecha_inicio    = oferta.fecha_inicio ? oferta.fecha_inicio.slice(0, 16) : '';
    this.fecha_final     = oferta.fecha_final  ? oferta.fecha_final.slice(0, 16)  : '';
    this.id_producto_sel = oferta.id_producto  ? String(oferta.id_producto) : '';
    this.errorMsg        = '';
    this.mostrarModalOferta = true;
  }

  cerrarModal(): void { this.mostrarModalOferta = false; }

  guardarOferta(event: Event): void {
    event.preventDefault();
    this.errorMsg = '';

    if (!this.descripcion.trim()) {
      this.errorMsg = 'La descripción de la oferta es obligatoria.'; return;
    }
    if (this.descuento === null || this.descuento <= 0 || this.descuento > 100) {
      this.errorMsg = 'El porcentaje de descuento debe ser mayor a 0% y máximo 100%.'; return;
    }
    if (!this.fecha_final) {
      this.errorMsg = 'La fecha de finalización es obligatoria.'; return;
    }

    const prodObj = this.productosDisponibles.find(p => String(p.id) === String(this.id_producto_sel));

    if (this.modoEdicion && this.id_oferta_edit !== null) {
      const ofertaEditada: Oferta = {
        id_oferta:       this.id_oferta_edit,
        descripcion:     this.descripcion.trim(),
        descuento:       Number(this.descuento),
        fecha_inicio:    this.fecha_inicio,
        fecha_final:     this.fecha_final,
        id_producto:     this.id_producto_sel ? this.id_producto_sel : null,
        producto_nombre: prodObj ? prodObj.name : undefined
      };
      this.ofertaService.actualizarOferta(ofertaEditada);
      this.mostrarExito('¡Oferta actualizada correctamente!');
    } else {
      this.ofertaService.crearOferta({
        descripcion:     this.descripcion.trim(),
        descuento:       Number(this.descuento),
        fecha_inicio:    this.fecha_inicio,
        fecha_final:     this.fecha_final,
        id_producto:     this.id_producto_sel ? this.id_producto_sel : null,
        producto_nombre: prodObj ? prodObj.name : undefined
      });
      this.mostrarExito('¡Nueva oferta creada exitosamente!');
    }
    this.cerrarModal();
  }

  eliminarOferta(id: number | string): void {
    if (confirm('¿Estás seguro de que deseas eliminar esta oferta?')) {
      this.ofertaService.eliminarOferta(id);
      this.mostrarExito('Oferta eliminada correctamente.');
    }
  }

  isVigente(oferta: Oferta): boolean { return this.ofertaService.isVigente(oferta); }

  getProductoNombre(idProd: string | number | null | undefined): string {
    if (!idProd) return 'Oferta General';
    const prod = this.productosDisponibles.find(p => String(p.id) === String(idProd));
    return prod ? prod.name : `Producto #${idProd}`;
  }
}
