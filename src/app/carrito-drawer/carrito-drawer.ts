import { Component, OnInit, Inject, PLATFORM_ID } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';

import { CarritoService } from '../services/carrito.service';
import { PedidoService } from '../services/pedido.service';
import { AuthService } from '../services/auth.service';
import { CarritoItem } from '../models/carrito.model';
import { MetodoPago, CrearPedidoPayload } from '../models/pedido.model';

// ─── Datos reales de la cuenta para transferencias ───────────
const ALIAS_CUENTA = 'heladosjera.mp';

// Estado del checkout integrado en el drawer
type DrawerStep = 'carrito' | 'pago' | 'confirmado';

@Component({
  selector: 'app-carrito-drawer',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: './carrito-drawer.html',
  styleUrl: './carrito-drawer.css'
})
export class CarritoDrawerComponent implements OnInit {

  // ─── Estado del carrito ─────────────────────────────────
  itemActualizando = -1;
  itemEliminando   = -1;
  mensajeToast     = '';
  mensajeToastTipo: 'success' | 'error' = 'success';

  // ─── Estado del checkout ────────────────────────────────
  paso: DrawerStep    = 'carrito';
  metodoPago: MetodoPago = 'Efectivo';
  aliasPago           = '';
  enviandoPedido      = false;
  errorCheckout       = '';
  aliasCopiadoMsg     = '';  // feedback del botón "Copiar"

  // ─── Resultado del pedido ───────────────────────────────
  idPedidoConfirmado  = 0;
  totalConfirmado     = 0;

  constructor(
    public  carritoService: CarritoService,
    private pedidoService:  PedidoService,
    private authService:    AuthService,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {}

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      this.carritoService.cargarCarrito().subscribe();
    }
  }

  // ─── Getters reactivos ──────────────────────────────────

  get isDrawerOpen(): boolean { return this.carritoService.isDrawerOpen(); }
  get items(): CarritoItem[]  { return this.carritoService.items(); }
  get totalItems(): number    { return this.carritoService.totalItems(); }
  get totalGeneral(): number  { return this.carritoService.totalGeneral(); }
  get aliasRequerido(): boolean { return this.metodoPago === 'Alias'; }

  // ─── Control del drawer ─────────────────────────────────

  close(): void {
    this.carritoService.closeDrawer();
    // Resetear el checkout al cerrar (excepto si ya confirmó)
    if (this.paso !== 'confirmado') {
      this.resetCheckout();
    }
  }

  // ─── Acciones del carrito ───────────────────────────────

  aumentarCantidad(item: CarritoItem): void {
    const nuevaCantidad = item.cantidad + 1;
    if (nuevaCantidad > item.stock) {
      this.mostrarToast(`Stock máximo alcanzado (${item.stock} un. de "${item.nombre}")`, 'error');
      return;
    }

    this.itemActualizando = item.id_carrito;
    this.carritoService.actualizarCantidad(item.id_carrito, nuevaCantidad).subscribe({
      next: (res) => {
        this.itemActualizando = -1;
        if (res.status !== 'success') {
          this.mostrarToast(res.mensaje || 'No se pudo actualizar la cantidad.', 'error');
        }
      },
      error: () => {
        this.itemActualizando = -1;
        this.mostrarToast('Error de conexión al actualizar la cantidad.', 'error');
      }
    });
  }

  disminuirCantidad(item: CarritoItem): void {
    if (item.cantidad <= 1) {
      this.mostrarToast('Mínimo 1 unidad. Usá el botón eliminar para quitar el producto.', 'error');
      return;
    }

    const nuevaCantidad = item.cantidad - 1;
    this.itemActualizando = item.id_carrito;
    this.carritoService.actualizarCantidad(item.id_carrito, nuevaCantidad).subscribe({
      next: (res) => {
        this.itemActualizando = -1;
        if (res.status !== 'success') {
          this.mostrarToast(res.mensaje || 'No se pudo actualizar la cantidad.', 'error');
        }
      },
      error: () => {
        this.itemActualizando = -1;
        this.mostrarToast('Error de conexión al actualizar la cantidad.', 'error');
      }
    });
  }

  eliminarItem(item: CarritoItem): void {
    this.itemEliminando = item.id_carrito;
    this.carritoService.eliminarItem(item.id_carrito).subscribe({
      next: (res) => {
        this.itemEliminando = -1;
        if (res.status === 'success') {
          this.mostrarToast(`"${item.nombre}" fue eliminado del carrito.`, 'success');
        } else {
          this.mostrarToast(res.mensaje || 'No se pudo eliminar el producto.', 'error');
        }
      },
      error: () => {
        this.itemEliminando = -1;
        this.mostrarToast('Error de conexión al eliminar el producto.', 'error');
      }
    });
  }

  // ─── Checkout flow ──────────────────────────────────────

  /** Paso 1 → 2: Mostrar selector de método de pago */
  irAPago(): void {
    if (this.items.length === 0) return;
    this.errorCheckout = '';
    this.paso = 'pago';
  }

  /** Volver al carrito desde el paso de pago */
  volverAlCarrito(): void {
    this.paso = 'carrito';
    this.errorCheckout = '';
  }

  /** Paso 2 → 3: Confirmar y enviar pedido al backend */
  async confirmarPedido(): Promise<void> {
    // Validar alias si el método es Alias
    if (this.metodoPago === 'Alias' && !this.aliasPago.trim()) {
      this.errorCheckout = 'El alias de pago es obligatorio cuando se paga por Alias.';
      return;
    }

    const session = this.authService.getSession();
    if (!session) {
      this.errorCheckout = 'Tu sesión expiró. Por favor, iniciá sesión nuevamente.';
      return;
    }

    this.enviandoPedido = true;
    this.errorCheckout  = '';

    const payload: CrearPedidoPayload = {
      id_usuario:  parseInt(session.id_usuario),
      metodo_pago: this.metodoPago,
      alias_pago:  this.metodoPago === 'Alias' ? this.aliasPago.trim() : null,
      // Solo IDs y cantidades — el backend calcula precios y descuentos
      items: this.items.map(i => ({
        id_producto: i.id_producto,
        cantidad:    i.cantidad
      }))
    };

    try {
      const res = await firstValueFrom(this.pedidoService.crearPedido(payload));

      if (res.status === 'success') {
        this.idPedidoConfirmado = res.id_pedido || 0;
        this.totalConfirmado    = res.total     || 0;
        // El carrito ya fue vaciado en el backend; reflejarlo localmente
        this.carritoService.limpiarEstadoLocal();
        // Notificación de éxito y avance al paso final
        this.mostrarToast('✅ Pedido realizado', 'success');
        this.paso = 'confirmado';
      } else {
        this.errorCheckout = res.mensaje || 'No se pudo procesar el pedido.';
      }
    } catch {
      this.errorCheckout = 'Error de conexión. Verificá tu internet e intentá de nuevo.';
    } finally {
      // Garantía absoluta: el spinner siempre se detiene
      this.enviandoPedido = false;
    }
  }

  /** Cerrar el panel y resetear todo al finalizar */
  cerrarYReiniciar(): void {
    this.carritoService.closeDrawer();
    setTimeout(() => this.resetCheckout(), 400); // Esperar animación de cierre
  }

  /** Alias de cuenta expuesto a la template para el renderizado condicional */
  get aliasCuenta(): string { return ALIAS_CUENTA; }

  /** Copia el alias de la cuenta al portapapeles con feedback visual */
  copiarAlias(): void {
    navigator.clipboard.writeText(ALIAS_CUENTA).then(() => {
      this.aliasCopiadoMsg = '✅ Copiado';
      setTimeout(() => { this.aliasCopiadoMsg = ''; }, 2000);
    }).catch(() => {
      // Fallback para entornos sin Clipboard API
      this.aliasCopiadoMsg = ALIAS_CUENTA;
      setTimeout(() => { this.aliasCopiadoMsg = ''; }, 3000);
    });
  }

  private resetCheckout(): void {
    this.paso               = 'carrito';
    this.metodoPago         = 'Efectivo';
    this.aliasPago          = '';
    this.errorCheckout      = '';
    this.enviandoPedido     = false;  // reset defensivo adicional
    this.idPedidoConfirmado = 0;
    this.totalConfirmado    = 0;
  }

  // ─── Helpers ────────────────────────────────────────────

  formatPrice(n: number): string {
    return Number(n).toLocaleString('es-AR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  private mostrarToast(msg: string, tipo: 'success' | 'error'): void {
    this.mensajeToast     = msg;
    this.mensajeToastTipo = tipo;
    setTimeout(() => { this.mensajeToast = ''; }, 4000);
  }
}
