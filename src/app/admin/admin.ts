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
  filtroEstadoPedido: 'todos' | 'Pendiente' | 'Aceptado' | 'Entregado' | 'Cancelado' = 'todos';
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

  // ─── Modal Detalle Comprobante de Venta ─────────────────
  mostrarModalComprobanteDetalle = false;
  pedidoSeleccionadoComprobante: any = null;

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

  get totalEntregados(): number {
    if (!this.pedidos) return 0;
    return this.pedidos.filter(p => p.estado === 'Entregado').length;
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

          // b) Guardar la factura en caché local
          if (res.factura) {
            this.facturasPorPedido.set(pedido.id_pedido, res.factura);
            this.facturaActual           = res.factura;
            this.pedidoIdComprobante     = pedido.id_pedido;
            this.alertasStockBajo        = (res as any).alertas_stock_bajo || [];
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
    let nuevoEstado = (selectElem.value || '').trim() as 'Pendiente' | 'Aceptado' | 'Entregado' | 'Cancelado';

    // Normalización de valor exacto según ENUM de MySQL
    if (nuevoEstado.toLowerCase() === 'aceptado') nuevoEstado = 'Aceptado';
    else if (nuevoEstado.toLowerCase() === 'entregado') nuevoEstado = 'Entregado';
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

  // ─── Flujo de Comprobantes de Venta (Modal & Impresión) ─

  /**
   * Abre el modal de vista previa detallada del comprobante de venta
   */
  abrirModalComprobanteDetalle(pedido: any): void {
    if (!pedido) return;
    this.pedidoSeleccionadoComprobante = pedido;
    this.mostrarModalComprobanteDetalle = true;

    // Si aún no tiene los items cargados, intentar cargarlos de la API o caché
    const items = (pedido.items && pedido.items.length > 0)
      ? pedido.items
      : (pedido.detalles && pedido.detalles.length > 0)
        ? pedido.detalles
        : this.facturasPorPedido.get(pedido.id_pedido)?.items;

    if (!items || items.length === 0) {
      this.pedidoService.getFacturaPedido(pedido.id_pedido).subscribe({
        next: (res) => {
          if (res && res.factura) {
            this.facturasPorPedido.set(pedido.id_pedido, res.factura);
            if (this.pedidoSeleccionadoComprobante && this.pedidoSeleccionadoComprobante.id_pedido === pedido.id_pedido) {
              this.pedidoSeleccionadoComprobante.items = res.factura.items;
              this.pedidoSeleccionadoComprobante.detalles = res.factura.items;
              if (res.factura.cliente) {
                this.pedidoSeleccionadoComprobante.direccion = this.pedidoSeleccionadoComprobante.direccion || res.factura.cliente.direccion;
                this.pedidoSeleccionadoComprobante.telefono = this.pedidoSeleccionadoComprobante.telefono || res.factura.cliente.telefono;
                this.pedidoSeleccionadoComprobante.email = this.pedidoSeleccionadoComprobante.email || res.factura.cliente.correo;
              }
              this.cdr.detectChanges();
            }
          }
        }
      });
    } else {
      pedido.items = items;
    }
    this.cdr.detectChanges();
  }

  cerrarModalComprobanteDetalle(): void {
    this.mostrarModalComprobanteDetalle = false;
    this.pedidoSeleccionadoComprobante = null;
    this.cdr.detectChanges();
  }

  // Alias para botones existentes en la tabla
  abrirComprobanteDirecto(pedido: any): void {
    this.abrirModalComprobanteDetalle(pedido);
  }

  /**
   * Genera una ventana limpia con diseño formal de Factura Comercial de Helados Jera y dispara la impresión
   */
  generarImpresionComprobante(pedido: any): void {
    if (!pedido) return;
    const ventana = window.open('', '_blank', 'width=850,height=900');
    if (!ventana) return;

    const items = this.getItemsComprobante(pedido);
    const subtotal = this.calcularSubtotalComprobante(pedido);
    const descuento = this.calcularDescuentoComprobante(pedido);
    const total = Number(pedido.total || 0);

    const detalleRows = items.map((i: any) => {
      const codigo = i.codigo || i.id_producto || '-';
      const desc = i.nombre || i.descripcion || `Producto #${codigo}`;
      const cant = Number(i.cantidad || 1);
      const precioUnit = Number(i.precio_unitario || i.precio || 0);
      const descVal = Number(i.descuento || 0);
      const importe = Number(i.importe || i.subtotal || (cant * precioUnit - descVal));

      return `
        <tr>
          <td style="padding: 10px 12px; border-bottom: 1px solid #e8e1d9; text-align: center; font-family: monospace; color: #5a3825; font-weight: 600;">#${codigo}</td>
          <td style="padding: 10px 12px; border-bottom: 1px solid #e8e1d9; font-weight: 600; color: #2d1810;">${desc}</td>
          <td style="padding: 10px 12px; border-bottom: 1px solid #e8e1d9; text-align: center; font-weight: 700;">${cant}</td>
          <td style="padding: 10px 12px; border-bottom: 1px solid #e8e1d9; text-align: right; font-family: monospace;">$${precioUnit.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
          <td style="padding: 10px 12px; border-bottom: 1px solid #e8e1d9; text-align: right; font-family: monospace; color: #b91c1c;">$${descVal.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
          <td style="padding: 10px 12px; border-bottom: 1px solid #e8e1d9; text-align: right; font-family: monospace; font-weight: 700; color: #1e293b;">$${importe.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
        </tr>
      `;
    }).join('');

    const clienteNombre = this.getNombreCompletoCliente(pedido);
    const email = pedido.email || pedido.correo_cliente || '-';
    const telefono = pedido.telefono || pedido.telefono_cliente || '-';
    const direccion = pedido.direccion || pedido.direccion_cliente || '-';
    const fecha = pedido.fecha ? this.formatFecha(pedido.fecha) : '-';
    const metodoPago = pedido.metodo_pago || 'Efectivo';
    const alias = pedido.alias_pago ? ` (Alias: ${pedido.alias_pago})` : '';

    const descuentoRow = descuento > 0 ? `
      <tr>
        <td colspan="5" style="padding: 6px 12px; text-align: right; font-size: 13px; color: #64748b;">Descuentos:</td>
        <td style="padding: 6px 12px; text-align: right; font-size: 13px; font-weight: 600; color: #b91c1c; font-family: monospace;">-$${descuento.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
      </tr>
    ` : '';

    ventana.document.write(`
      <!DOCTYPE html>
      <html lang="es">
      <head>
        <meta charset="UTF-8">
        <title>Comprobante de Venta N° ${pedido.id_pedido} — Helados Jera</title>
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Playfair+Display:wght@700&display=swap" rel="stylesheet">
        <style>
          * { box-sizing: border-box; margin: 0; padding: 0; }
          body {
            font-family: 'Inter', Arial, sans-serif;
            background: #fdfaf6;
            color: #2d1810;
            padding: 24px;
            font-size: 13px;
          }
          .invoice-card {
            max-width: 800px;
            margin: 0 auto;
            background: #ffffff;
            border-radius: 16px;
            border: 2px solid #e8e1d9;
            box-shadow: 0 10px 30px rgba(90, 56, 37, 0.08);
            overflow: hidden;
          }
          .header {
            background: linear-gradient(135deg, #3d2b1f 0%, #5a3825 100%);
            color: #ffffff;
            padding: 28px 32px;
            display: flex;
            justify-content: space-between;
            align-items: center;
          }
          .brand-col h1 {
            font-family: 'Playfair Display', Georgia, serif;
            font-size: 26px;
            font-weight: 700;
            letter-spacing: 2px;
            color: #f7eedd;
            margin-bottom: 4px;
          }
          .brand-col p {
            font-size: 12px;
            color: #d1b89d;
            letter-spacing: 1px;
            text-transform: uppercase;
          }
          .comp-badge-box {
            text-align: right;
          }
          .comp-badge-box .comp-type {
            font-size: 11px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 1.5px;
            background: rgba(247, 238, 221, 0.15);
            padding: 4px 12px;
            border-radius: 20px;
            display: inline-block;
            margin-bottom: 6px;
            color: #f7eedd;
            border: 1px solid rgba(247, 238, 221, 0.3);
          }
          .comp-badge-box .comp-number {
            font-size: 20px;
            font-weight: 800;
            letter-spacing: 1px;
            color: #ffffff;
          }
          .info-grid {
            padding: 24px 32px;
            background: #fdfbf9;
            border-bottom: 1px solid #eee7df;
            display: grid;
            grid-template-columns: 1.2fr 1fr;
            gap: 20px;
          }
          .info-block h3 {
            font-size: 11px;
            text-transform: uppercase;
            letter-spacing: 1px;
            color: #8c6d58;
            margin-bottom: 10px;
            border-bottom: 1px solid #e8e1d9;
            padding-bottom: 4px;
          }
          .info-row {
            display: flex;
            margin-bottom: 6px;
            font-size: 13px;
          }
          .info-label {
            width: 90px;
            font-weight: 600;
            color: #5a3825;
            font-size: 12px;
          }
          .info-val {
            flex: 1;
            color: #2d1810;
          }
          .table-container {
            padding: 24px 32px;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            border: 1px solid #e8e1d9;
            border-radius: 8px;
            overflow: hidden;
            box-shadow: 0 2px 8px rgba(90, 56, 37, 0.04);
          }
          th {
            background: #f5efe6;
            color: #5a3825;
            font-weight: 700;
            font-size: 11.5px;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            padding: 12px;
            border-bottom: 2px solid #dfd5c8;
          }
          .totales-box {
            padding: 0 32px 28px;
            display: flex;
            justify-content: flex-end;
          }
          .totales-table {
            width: 320px;
            border-collapse: collapse;
            box-shadow: none;
            border: none;
          }
          .totales-table td {
            border: none;
          }
          .total-highlight {
            border-top: 2px solid #5a3825 !important;
            padding-top: 10px !important;
          }
          .total-highlight td {
            font-size: 16px !important;
            font-weight: 800 !important;
            color: #5a3825 !important;
          }
          .footer-note {
            padding: 16px 32px;
            background: #faf6f0;
            border-top: 1px solid #e8e1d9;
            text-align: center;
            font-size: 11px;
            color: #8c6d58;
          }
          @media print {
            body { background: #ffffff !important; padding: 0 !important; }
            .invoice-card { border: none !important; box-shadow: none !important; border-radius: 0 !important; width: 100% !important; max-width: 100% !important; }
            @page { margin: 10mm; }
          }
        </style>
      </head>
      <body>
        <div class="invoice-card">
          <div class="header">
            <div class="brand-col">
              <h1>HELADOS JERA</h1>
              <p>Comprobante de Venta • Documento Comercial</p>
            </div>
            <div class="comp-badge-box">
              <span class="comp-type">Presupuesto / Comprobante</span>
              <div class="comp-number">N° ${String(pedido.id_pedido).padStart(8, '0')}</div>
            </div>
          </div>

          <div class="info-grid">
            <div class="info-block">
              <h3>👤 Datos del Cliente</h3>
              <div class="info-row"><span class="info-label">Cliente:</span><span class="info-val"><strong>${clienteNombre}</strong></span></div>
              <div class="info-row"><span class="info-label">Email:</span><span class="info-val">${email}</span></div>
              <div class="info-row"><span class="info-label">Teléfono:</span><span class="info-val">${telefono}</span></div>
              <div class="info-row"><span class="info-label">Dirección:</span><span class="info-val">${direccion}</span></div>
            </div>
            <div class="info-block">
              <h3>📦 Datos del Pedido</h3>
              <div class="info-row"><span class="info-label">Fecha:</span><span class="info-val">${fecha}</span></div>
              <div class="info-row"><span class="info-label">Método Pago:</span><span class="info-val">${metodoPago}${alias}</span></div>
              <div class="info-row"><span class="info-label">Estado:</span><span class="info-val" style="color:#166534; font-weight:700;">${pedido.estado || 'Aceptado'}</span></div>
              <div class="info-row"><span class="info-label">Condición IVA:</span><span class="info-val">Consumidor Final</span></div>
            </div>
          </div>

          <div class="table-container">
            <table>
              <thead>
                <tr>
                  <th style="width: 80px; text-align: center;">Código</th>
                  <th>Descripción</th>
                  <th style="width: 70px; text-align: center;">Cant.</th>
                  <th style="width: 110px; text-align: right;">P. Unit.</th>
                  <th style="width: 100px; text-align: right;">Desc.</th>
                  <th style="width: 120px; text-align: right;">Importe</th>
                </tr>
              </thead>
              <tbody>
                ${detalleRows}
              </tbody>
            </table>
          </div>

          <div class="totales-box">
            <table class="totales-table">
              <tbody>
                <tr>
                  <td style="padding: 6px 12px; text-align: right; font-size: 13px; color: #64748b;">Subtotal:</td>
                  <td style="padding: 6px 12px; text-align: right; font-size: 13px; font-weight: 600; color: #1e293b; font-family: monospace;">$${subtotal.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
                ${descuentoRow}
                <tr>
                  <td style="padding: 6px 12px; text-align: right; font-size: 13px; color: #64748b;">IVA:</td>
                  <td style="padding: 6px 12px; text-align: right; font-size: 13px; font-weight: 500; color: #64748b;">Incluido en precio</td>
                </tr>
                <tr class="total-highlight">
                  <td style="padding: 10px 12px; text-align: right;">TOTAL:</td>
                  <td style="padding: 10px 12px; text-align: right; font-family: monospace;">$${total.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="footer-note">
            Helados Jera — Elaboración Artesanal de Primera Calidad • ¡Gracias por su compra!
          </div>
        </div>

        <script>
          window.onload = function() {
            window.print();
            setTimeout(function() { window.close(); }, 600);
          };
        </script>
      </body>
      </html>
    `);

    ventana.document.close();
  }

  getItemsComprobante(pedido: any): any[] {
    if (!pedido) return [];
    if (pedido.items && pedido.items.length > 0) return pedido.items;
    if (pedido.detalles && pedido.detalles.length > 0) return pedido.detalles;
    const fac = this.facturasPorPedido.get(pedido.id_pedido);
    if (fac && fac.items && fac.items.length > 0) return fac.items;
    return [
      {
        codigo: pedido.id_pedido,
        id_producto: pedido.id_pedido,
        descripcion: `Pedido #${pedido.id_pedido}`,
        nombre: `Pedido #${pedido.id_pedido}`,
        cantidad: 1,
        precio_unitario: Number(pedido.total || 0),
        precio: Number(pedido.total || 0),
        descuento: 0,
        subtotal: Number(pedido.total || 0),
        importe: Number(pedido.total || 0)
      }
    ];
  }

  calcularSubtotalComprobante(pedido: any): number {
    const items = this.getItemsComprobante(pedido);
    if (!items || items.length === 0) return Number(pedido.total || 0);
    const sum = items.reduce((acc: number, it: any) => acc + (Number(it.precio_unitario || it.precio || 0) * Number(it.cantidad || 1)), 0);
    return sum > 0 ? sum : Number(pedido.total || 0);
  }

  calcularDescuentoComprobante(pedido: any): number {
    const items = this.getItemsComprobante(pedido);
    if (!items || items.length === 0) return 0;
    return items.reduce((acc: number, it: any) => acc + Number(it.descuento || 0), 0);
  }

  getNombreCompletoCliente(pedido: any): string {
    if (!pedido) return 'Consumidor Final';
    if (pedido.nombre_cliente) {
      return `${pedido.nombre_cliente} ${pedido.apellido_cliente || ''}`.trim();
    }
    return pedido.cliente || 'Consumidor Final';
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
