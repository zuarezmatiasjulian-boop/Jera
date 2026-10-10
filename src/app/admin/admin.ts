import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { Subscription } from 'rxjs';

import { AuthService, UserSession } from '../services/auth.service';
import { OfertaService } from '../services/oferta.service';
import { Oferta } from '../models/oferta.model';
import { ProductoAdminService } from '../services/producto-admin.service';
import { PedidoService } from '../services/pedido.service';
import { Pedido, Factura } from '../models/pedido.model';
import { ComprobanteComponent } from '../comprobante/comprobante';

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

  // ─── Pedidos (SSE) ─────────────────────────────────────
  pedidosPendientes: Pedido[] = [];
  cargandoPedidos   = false;
  haySseConectado   = false;
  /** Indica que llegaron pedidos nuevos por SSE (pulso visual) */
  nuevoPedidoFlash  = false;

  // ─── Factura modal (al aceptar pedido) ─────────────────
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

  constructor(
    public  authService:         AuthService,
    public  ofertaService:       OfertaService,
    public  productoAdminService: ProductoAdminService,
    private pedidoService:       PedidoService,
    private router:              Router
  ) {}

  ngOnInit(): void {
    this.adminUser = this.authService.getSession();
    this.cargarProductos();
    this.ofertaService.ofertas$.subscribe(data => { this.ofertas = data; });

    // Cargar pedidos iniciales y conectar SSE
    this.cargarPedidosPendientes();
    this.conectarSSE();
  }

  ngOnDestroy(): void {
    this.pedidoService.cerrarSSE();
    this.sseSubscription?.unsubscribe();
  }

  // ─── SSE — Conexión tiempo real ─────────────────────────

  private conectarSSE(): void {
    this.pedidoService.iniciarSSE();
    this.haySseConectado = true;

    // Suscribirse al Subject de nuevos pedidos
    this.sseSubscription = this.pedidoService.nuevoPedido$.subscribe(pedidos => {
      // Agregar solo los que no existen ya en la lista (por id_pedido)
      const existentes = new Set(this.pedidosPendientes.map(p => p.id_pedido));
      const novedades  = pedidos.filter(p => !existentes.has(p.id_pedido));

      if (novedades.length > 0) {
        this.pedidosPendientes = [...novedades, ...this.pedidosPendientes];
        // Pulso visual para alertar al admin
        this.nuevoPedidoFlash = true;
        setTimeout(() => { this.nuevoPedidoFlash = false; }, 3000);

        // Mostrar mensaje de alerta
        this.mostrarExito(
          `🔔 Nuevo pedido entrante: #${novedades[0].id_pedido} — ${novedades[0].nombre_cliente} ${novedades[0].apellido_cliente}`
        );

        // Cambiar a la pestaña de pedidos automáticamente si no está activa
        if (this.activeTab !== 'pedidos') {
          this.activeTab = 'pedidos';
        }
      }
    });
  }

  // ─── Cargar pedidos iniciales ────────────────────────────

  cargarPedidosPendientes(): void {
    this.cargandoPedidos = true;
    this.pedidoService.getPedidosPendientes().subscribe({
      next: (res) => {
        this.cargandoPedidos = false;
        if (res.status === 'success') {
          this.pedidosPendientes = res.data;
        }
      },
      error: () => {
        this.cargandoPedidos = false;
        this.mostrarError('No se pudieron cargar los pedidos pendientes.');
      }
    });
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
          // Quitar el pedido de la lista de pendientes
          this.pedidosPendientes = this.pedidosPendientes.filter(
            p => p.id_pedido !== pedido.id_pedido
          );
          // Mostrar modal de factura
          if (res.factura) {
            this.facturaActual           = res.factura;
            this.pedidoIdComprobante     = pedido.id_pedido;
            this.alertasStockBajo        = (res as any).alertas_stock_bajo || [];
            this.mostrarModalFactura     = true;
          }
          this.mostrarExito(`✅ Pedido #${pedido.id_pedido} aceptado exitosamente.`);

        } else {
          this.mostrarError(res.mensaje || 'No se pudo aceptar el pedido.');
        }
      },
      error: () => {
        this.aceptandoPedidoId = -1;
        this.mostrarError('Error de conexión al aceptar el pedido.');
      }
    });
  }

  cerrarModalFactura(): void {
    this.mostrarModalFactura = false;
    this.facturaActual       = null;
    this.alertasStockBajo    = [];
  }

  // ─── Comprobante ─────────────────────────────────────────

  /** Abre el modal del comprobante con los datos del pedido ya aceptado */
  generarComprobante(factura: Factura, idPedido: number): void {
    this.facturaActual          = factura;
    this.pedidoIdComprobante    = idPedido;
    this.mostrarModalComprobante = true;
  }

  cerrarModalComprobante(): void {
    this.mostrarModalComprobante = false;
  }

  // ─── Helpers de UI ──────────────────────────────────────

  setTab(tab: string): void {
    this.activeTab = tab;
    if (tab === 'pedidos' && this.pedidosPendientes.length === 0) {
      this.cargarPedidosPendientes();
    }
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
