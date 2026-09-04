import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';

import { AuthService } from '../services/auth.service';
import { ProductoAdminService } from '../services/producto-admin.service';
import { ProductoAdmin } from '../models/producto-admin.model';

// ── Interfaz del producto en localStorage (sin cambios) ─────
export interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  emoji: string;
  category?: string;
  subcategory?: string;
  id_categoria?: number;
  isFeatured?: boolean;
}

@Component({
  selector: 'app-cargar-productos',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './cargar-productos.html',
  styleUrl: './cargar-productos.css'
})
export class CargarProductosComponent implements OnInit {

  // ── Auth ─────────────────────────────────────────────────
  userName: string = '';

  // ── Campos del formulario de carga ───────────────────────
  nombre: string = '';
  descripcion: string = '';
  precio: number | null = null;
  categoriaSeleccionada: string = 'Cremas Heladas';
  subcategoriaSeleccionada: string = 'Chocolates';
  emojiSeleccionado: string = '🍦';
  esDestacado: boolean = false;

  categoriasDisponibles: string[] = [
    'Cremas Heladas',
    'Sorbetes & Frutales',
    'Paletas & Bombones',
    'Postres Helados',
    'Especialidades'
  ];
  mostrarCustomCategoria: boolean = false;
  nuevaCategoriaText: string = '';

  subcategoriasDisponibles: string[] = [
    'Chocolates', 'Dulces de Leche', 'Frutales', 'Cremas', 'Especiales'
  ];
  mostrarCustomSubcategoria: boolean = false;
  nuevaSubcategoriaText: string = '';

  emojisSugeridos: string[] = ['🍦', '🍧', '🍨', '🍓', '🍫', '🥭', '🍋', '🫐', '🥜', '🍌', '🍒', '🍍', '🥥', '🍵', '🍪', '🍬'];
  mostrarCustomEmojiInput: boolean = false;
  emojiPersonalizado: string = '';

  // Productos guardados en localStorage (los del formulario de carga)
  productosUsuario: Product[] = [];

  // Mensajes del formulario
  errorMsg: string = '';
  successMsg: string = '';

  // ── Gestión de stock (productos de la BD) ────────────────
  productosDB: ProductoAdmin[] = [];
  cargandoDB: boolean = false;
  errorDB: string = '';

  // ── Totales de resumen ───────────────────────────────────
  get totalPublicados(): number {
    return this.productosDB.filter(p => p.publicado === 1).length;
  }
  get totalOcultos(): number {
    return this.productosDB.filter(p => p.publicado === 0).length;
  }

  constructor(
    public authService: AuthService,
    public productoAdminService: ProductoAdminService
  ) {}

  ngOnInit(): void {
    this.cargarProductosLocalStorage();
    this.cargarProductosDB();
    const session = this.authService.getSession();
    if (session) this.userName = session.nombre || '';
  }

  // ══════════════════════════════════════════════════════════
  //  SECCIÓN: FORMULARIO DE CARGA (sin cambios respecto a antes)
  // ══════════════════════════════════════════════════════════

  cargarProductosLocalStorage(): void {
    if (typeof window !== 'undefined' && window.localStorage) {
      const data = localStorage.getItem('custom_products');
      this.productosUsuario = data ? JSON.parse(data) : [];
    }
  }

  seleccionarEmoji(emoji: string): void {
    this.emojiSeleccionado = emoji;
    this.mostrarCustomEmojiInput = false;
  }

  activarEmojiPersonalizado(): void {
    this.mostrarCustomEmojiInput = true;
    if (this.emojiPersonalizado.trim()) {
      this.emojiSeleccionado = this.emojiPersonalizado.trim();
    }
  }

  onEmojiPersonalizadoChange(): void {
    if (this.emojiPersonalizado.trim()) {
      this.emojiSeleccionado = this.emojiPersonalizado.trim().substring(0, 4);
    }
  }

  onCategoriaSelectChange(): void {
    this.mostrarCustomCategoria = this.categoriaSeleccionada === 'NUEVA_CATEGORIA';
  }

  agregarNuevaCategoria(): void {
    const catText = this.nuevaCategoriaText.trim();
    if (!catText) return;
    if (!this.categoriasDisponibles.includes(catText)) {
      this.categoriasDisponibles.push(catText);
    }
    this.categoriaSeleccionada = catText;
    this.mostrarCustomCategoria = false;
    this.nuevaCategoriaText = '';
  }

  onSubcategoriaSelectChange(): void {
    this.mostrarCustomSubcategoria = this.subcategoriaSeleccionada === 'NUEVA_SUBCATEGORIA';
  }

  agregarNuevaSubcategoria(): void {
    const subText = this.nuevaSubcategoriaText.trim();
    if (!subText) return;
    if (!this.subcategoriasDisponibles.includes(subText)) {
      this.subcategoriasDisponibles.push(subText);
    }
    this.subcategoriaSeleccionada = subText;
    this.mostrarCustomSubcategoria = false;
    this.nuevaSubcategoriaText = '';
  }

  guardarProducto(event: Event): void {
    event.preventDefault();
    this.errorMsg = '';
    this.successMsg = '';

    if (!this.nombre.trim()) { this.errorMsg = 'El nombre del producto es obligatorio.'; return; }
    if (!this.descripcion.trim()) { this.errorMsg = 'La descripción es obligatoria.'; return; }
    if (this.precio === null || this.precio <= 0) { this.errorMsg = 'El precio debe ser mayor a 0.'; return; }
    if (this.mostrarCustomCategoria && this.nuevaCategoriaText.trim()) { this.agregarNuevaCategoria(); }
    if (this.mostrarCustomSubcategoria && this.nuevaSubcategoriaText.trim()) { this.agregarNuevaSubcategoria(); }
    if (!this.categoriaSeleccionada || this.categoriaSeleccionada === 'NUEVA_CATEGORIA') {
      this.errorMsg = 'Debes seleccionar o ingresar una categoría válida.'; return;
    }
    if (!this.subcategoriaSeleccionada || this.subcategoriaSeleccionada === 'NUEVA_SUBCATEGORIA') {
      this.errorMsg = 'Debes seleccionar o ingresar una subcategoría válida.'; return;
    }

    const nuevoProducto: Product = {
      id: 'custom-' + Date.now(),
      name: this.nombre.trim(),
      description: this.descripcion.trim(),
      price: this.precio,
      category: this.categoriaSeleccionada,
      subcategory: this.subcategoriaSeleccionada,
      emoji: this.emojiSeleccionado,
      isFeatured: this.esDestacado
    };

    this.productosUsuario.push(nuevoProducto);
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.setItem('custom_products', JSON.stringify(this.productosUsuario));
    }

    this.successMsg = '¡Producto cargado exitosamente!';
    this.resetFormulario();
    setTimeout(() => { this.successMsg = ''; }, 4000);
  }

  eliminarProducto(id: string): void {
    this.productosUsuario = this.productosUsuario.filter(p => p.id !== id);
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.setItem('custom_products', JSON.stringify(this.productosUsuario));
    }
    this.successMsg = 'Producto eliminado.';
    setTimeout(() => { this.successMsg = ''; }, 3000);
  }

  private resetFormulario(): void {
    this.nombre = '';
    this.descripcion = '';
    this.precio = null;
    this.categoriaSeleccionada = 'Cremas Heladas';
    this.subcategoriaSeleccionada = 'Chocolates';
    this.emojiSeleccionado = '🍦';
    this.esDestacado = false;
    this.emojiPersonalizado = '';
    this.mostrarCustomEmojiInput = false;
    this.mostrarCustomCategoria = false;
    this.nuevaCategoriaText = '';
    this.mostrarCustomSubcategoria = false;
    this.nuevaSubcategoriaText = '';
  }

  // ══════════════════════════════════════════════════════════
  //  SECCIÓN: GESTIÓN DE PRODUCTOS EN BD (stock + publicado)
  // ══════════════════════════════════════════════════════════

  /** Carga los productos reales de la base de datos */
  cargarProductosDB(): void {
    this.cargandoDB = true;
    this.errorDB = '';

    this.productoAdminService.getProductos().subscribe({
      next: (res) => {
        this.cargandoDB = false;
        if (res.status === 'success') {
          this.productosDB = (res.data || []).map(p => ({
            ...p,
            editandoStock: false,
            nuevoStock: p.stock,
            guardandoStock: false,
            guardandoPublicado: false,
            mensajeOk: '',
            mensajeError: ''
          }));
        } else {
          this.errorDB = 'No se pudo cargar los productos desde la base de datos.';
        }
      },
      error: () => {
        this.cargandoDB = false;
        this.errorDB = 'Error de conexión. Verificá que XAMPP/MySQL esté activo.';
      }
    });
  }

  // ─── Stock ────────────────────────────────────────────────

  activarEdicionStock(p: ProductoAdmin): void {
    p.editandoStock = true;
    p.nuevoStock    = p.stock;
    p.errorStock    = '';
    p.mensajeOk     = '';
    p.mensajeError  = '';
  }

  cancelarEdicionStock(p: ProductoAdmin): void {
    p.editandoStock = false;
    p.nuevoStock    = p.stock;
    p.errorStock    = '';
  }

  guardarStock(p: ProductoAdmin): void {
    // Validación local
    const error = this.productoAdminService.validarStock(p.nuevoStock);
    if (error) {
      p.errorStock = error;
      return;
    }

    const nuevoStock = Number(p.nuevoStock!);
    p.errorStock     = '';
    p.guardandoStock = true;

    this.productoAdminService.actualizarStock(p.id_producto, nuevoStock).subscribe({
      next: (res) => {
        p.guardandoStock = false;
        if (res.status === 'success') {
          p.stock         = nuevoStock;
          p.editandoStock = false;
          this.mostrarMensajeProducto(p, 'ok', '✅ Stock actualizado correctamente.');
        } else {
          p.editandoStock = false;
          this.mostrarMensajeProducto(p, 'error', res.mensaje || 'Error al guardar el stock.');
        }
      },
      error: () => {
        p.guardandoStock = false;
        p.editandoStock  = false;
        this.mostrarMensajeProducto(p, 'error', 'Error de conexión al guardar el stock.');
      }
    });
  }

  // ─── Publicado ────────────────────────────────────────────

  togglePublicado(p: ProductoAdmin): void {
    const nuevoValor   = p.publicado === 1 ? 0 : 1;
    p.guardandoPublicado = true;
    p.mensajeOk        = '';
    p.mensajeError     = '';

    this.productoAdminService.actualizarPublicado(p.id_producto, nuevoValor).subscribe({
      next: (res) => {
        p.guardandoPublicado = false;
        if (res.status === 'success') {
          p.publicado = nuevoValor;
          const estado = nuevoValor === 1 ? 'publicado' : 'ocultado';
          this.mostrarMensajeProducto(p, 'ok', `✅ Producto ${estado}.`);
        } else {
          this.mostrarMensajeProducto(p, 'error', res.mensaje || 'Error al cambiar el estado.');
        }
      },
      error: () => {
        p.guardandoPublicado = false;
        this.mostrarMensajeProducto(p, 'error', 'Error de conexión al cambiar el estado.');
      }
    });
  }

  // ─── UI helpers ───────────────────────────────────────────

  formatPrice(n: number): string {
    return Number(n).toLocaleString('es-AR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  getStockClase(stock: number): string {
    if (stock === 0) return 'stock-cero';
    if (stock <= 5)  return 'stock-bajo';
    if (stock <= 20) return 'stock-medio';
    return 'stock-ok';
  }

  private mostrarMensajeProducto(
    p: ProductoAdmin,
    tipo: 'ok' | 'error',
    msg: string
  ): void {
    if (tipo === 'ok') {
      p.mensajeOk    = msg;
      p.mensajeError = '';
    } else {
      p.mensajeError = msg;
      p.mensajeOk    = '';
    }
    setTimeout(() => {
      p.mensajeOk    = '';
      p.mensajeError = '';
    }, 4000);
  }
}
