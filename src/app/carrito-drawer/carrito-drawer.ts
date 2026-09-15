import { Component, OnInit, Inject, PLATFORM_ID } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { RouterModule } from '@angular/router';
import { CarritoService } from '../services/carrito.service';
import { CarritoItem } from '../models/carrito.model';

@Component({
  selector: 'app-carrito-drawer',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './carrito-drawer.html',
  styleUrl: './carrito-drawer.css'
})
export class CarritoDrawerComponent implements OnInit {

  itemActualizando = -1;
  itemEliminando = -1;
  mensajeToast = '';
  mensajeToastTipo: 'success' | 'error' = 'success';
  procesandoPedido = false;

  constructor(
    public carritoService: CarritoService,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {}

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      this.carritoService.cargarCarrito().subscribe();
    }
  }

  get isDrawerOpen(): boolean {
    return this.carritoService.isDrawerOpen();
  }

  get items(): CarritoItem[] {
    return this.carritoService.items();
  }

  get totalItems(): number {
    return this.carritoService.totalItems();
  }

  get totalGeneral(): number {
    return this.carritoService.totalGeneral();
  }

  close(): void {
    this.carritoService.closeDrawer();
  }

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
      this.mostrarToast('Mínimo 1 unidad. Si deseás removerlo, usá el botón eliminar.', 'error');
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

  iniciarCompra(): void {
    if (this.items.length === 0) return;
    this.procesandoPedido = true;
    setTimeout(() => {
      this.procesandoPedido = false;
      this.mostrarToast('🎉 ¡Gracias por tu compra! Tu pedido fue iniciado con éxito.', 'success');
    }, 1200);
  }

  formatPrice(n: number): string {
    return Number(n).toLocaleString('es-AR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  private mostrarToast(msg: string, tipo: 'success' | 'error'): void {
    this.mensajeToast = msg;
    this.mensajeToastTipo = tipo;
    setTimeout(() => {
      this.mensajeToast = '';
    }, 4000);
  }
}
