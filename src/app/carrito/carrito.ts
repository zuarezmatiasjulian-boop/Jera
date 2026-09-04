import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router } from '@angular/router';

import { AuthService } from '../services/auth.service';
import { CarritoService } from '../services/carrito.service';
import { CarritoItem } from '../models/carrito.model';

@Component({
  selector: 'app-carrito',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './carrito.html',
  styleUrl: './carrito.css'
})
export class CarritoComponent implements OnInit, OnDestroy {

  isLoggedIn  = false;
  isAdmin     = false;
  userName    = '';
  isCliente   = false;

  // Estado de carga y errores
  cargando         = false;
  mensajeError     = '';
  mensajeExito     = '';
  itemEliminando   = -1;  // id_carrito del item en proceso de eliminar
  itemActualizando = -1;  // id_carrito del item en proceso de actualización
  mostrarConfirmVaciar = false;

  constructor(
    public authService: AuthService,
    public carritoService: CarritoService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.checkSession();
    if (this.isCliente) {
      this.cargarCarrito();
    }
  }

  ngOnDestroy(): void {
    // Nada especial — el servicio persiste entre navegaciones
  }

  checkSession(): void {
    this.isLoggedIn = this.authService.isLoggedIn();
    this.isAdmin    = this.authService.isAdministrador();
    this.isCliente  = this.authService.isCliente();
    const session   = this.authService.getSession();
    if (session) {
      this.userName = session.nombre || session.username;
    }
  }

  cerrarSesion(): void {
    this.carritoService.limpiarEstadoLocal();
    this.authService.logout();
    this.router.navigate(['/']);
  }

  // ─── Carga ───────────────────────────────────────────────

  cargarCarrito(): void {
    this.cargando = true;
    this.mensajeError = '';
    this.carritoService.cargarCarrito().subscribe({
      next: (res) => {
        this.cargando = false;
        if (res.status !== 'success') {
          this.mensajeError = 'No se pudo cargar el carrito. Verificá tu conexión.';
        }
      },
      error: () => {
        this.cargando = false;
        this.mensajeError = 'Error de conexión con el servidor.';
      }
    });
  }

  // ─── Getters reactivos para la template ─────────────────

  get items(): CarritoItem[] {
    return this.carritoService.items();
  }

  get totalItems(): number {
    return this.carritoService.totalItems();
  }

  get totalGeneral(): number {
    return this.carritoService.totalGeneral();
  }

  get cantidadLineas(): number {
    return this.carritoService.cantidadLineas();
  }

  // ─── Modificar cantidad ─────────────────────────────────

  aumentarCantidad(item: CarritoItem): void {
    const nuevaCantidad = item.cantidad + 1;

    if (nuevaCantidad > item.stock) {
      this.mostrarError(`Stock máximo alcanzado. Solo hay ${item.stock} unidades disponibles de "${item.nombre}".`);
      return;
    }

    this.itemActualizando = item.id_carrito;
    this.carritoService.actualizarCantidad(item.id_carrito, nuevaCantidad).subscribe({
      next: (res) => {
        this.itemActualizando = -1;
        if (res.status !== 'success') {
          this.mostrarError(res.mensaje || 'No se pudo actualizar la cantidad.');
        }
      },
      error: () => {
        this.itemActualizando = -1;
        this.mostrarError('Error de conexión al actualizar la cantidad.');
      }
    });
  }

  disminuirCantidad(item: CarritoItem): void {
    if (item.cantidad <= 1) {
      this.mostrarError('La cantidad mínima es 1. Si deseás quitarlo, usá el botón Eliminar.');
      return;
    }

    const nuevaCantidad = item.cantidad - 1;
    this.itemActualizando = item.id_carrito;

    this.carritoService.actualizarCantidad(item.id_carrito, nuevaCantidad).subscribe({
      next: (res) => {
        this.itemActualizando = -1;
        if (res.status !== 'success') {
          this.mostrarError(res.mensaje || 'No se pudo actualizar la cantidad.');
        }
      },
      error: () => {
        this.itemActualizando = -1;
        this.mostrarError('Error de conexión al actualizar la cantidad.');
      }
    });
  }

  // ─── Eliminar item ───────────────────────────────────────

  eliminarItem(item: CarritoItem): void {
    this.itemEliminando = item.id_carrito;
    this.mensajeError = '';

    this.carritoService.eliminarItem(item.id_carrito).subscribe({
      next: (res) => {
        this.itemEliminando = -1;
        if (res.status === 'success') {
          this.mostrarExito(`"${item.nombre}" eliminado del carrito.`);
        } else {
          this.mostrarError(res.mensaje || 'No se pudo eliminar el producto.');
        }
      },
      error: () => {
        this.itemEliminando = -1;
        this.mostrarError('Error de conexión al eliminar el producto.');
      }
    });
  }

  // ─── Vaciar carrito ──────────────────────────────────────

  pedirConfirmVaciar(): void {
    this.mostrarConfirmVaciar = true;
  }

  cancelarVaciar(): void {
    this.mostrarConfirmVaciar = false;
  }

  confirmarVaciar(): void {
    this.mostrarConfirmVaciar = false;
    this.cargando = true;

    this.carritoService.vaciarCarrito().subscribe({
      next: (res) => {
        this.cargando = false;
        if (res.status === 'success') {
          this.mostrarExito('El carrito fue vaciado.');
        } else {
          this.mostrarError(res.mensaje || 'No se pudo vaciar el carrito.');
        }
      },
      error: () => {
        this.cargando = false;
        this.mostrarError('Error de conexión al vaciar el carrito.');
      }
    });
  }

  // ─── Helpers UI ─────────────────────────────────────────

  formatPrice(n: number): string {
    return Number(n).toLocaleString('es-AR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  private mostrarError(msg: string): void {
    this.mensajeError = msg;
    this.mensajeExito = '';
    setTimeout(() => { this.mensajeError = ''; }, 5000);
  }

  private mostrarExito(msg: string): void {
    this.mensajeExito = msg;
    this.mensajeError = '';
    setTimeout(() => { this.mensajeExito = ''; }, 3500);
  }

  continuarComprando(): void {
    this.router.navigate(['/productos']);
  }
}
