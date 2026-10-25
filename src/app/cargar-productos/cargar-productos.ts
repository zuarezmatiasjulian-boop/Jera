import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { finalize } from 'rxjs';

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
  stockInicial: number = 0;
  publicadoInicial: boolean = true;
  emojiSeleccionado: string = '🍦';
  esDestacado: boolean = false;

  // ── Categorías desde la BD ───────────────────────────────
  categoriasDB: { id_categoria: number; nombre: string }[] = [];
  idCategoriaSeleccionada: number | null = null;
  cargandoCategorias: boolean = false;

  // ── Creación dinámica de Subcategorías ───────────────────
  creandoNuevaSubcategoria: boolean = false;
  nuevaSubcategoriaNombre: string = '';

  // Categoría principal (hardcodeada, solo para agrupar en el menú frontend)
  categoriaSeleccionada: string = 'Cremas Heladas';

  emojisSugeridos: string[] = ['🍦', '🍧', '🍨', '🍓', '🍫', '🥭', '🍋', '🫐', '🥜', '🍌', '🍒', '🍍', '🥥', '🍵', '🍪', '🍬'];
  mostrarCustomEmojiInput: boolean = false;
  emojiPersonalizado: string = '';

  // Productos guardados en localStorage (pendientes de sincronización)
  productosUsuario: Product[] = [];

  // Mensajes del formulario
  errorMsg: string = '';
  successMsg: string = '';
  guardandoProducto: boolean = false;

  // ── Gestión de stock (productos de la BD) ────────────────
  productosDB: ProductoAdmin[] = [];
  cargandoDB: boolean = false;
  errorDB: string = '';

  // ── Filtro dinámico de búsqueda en tiempo real ──────────
  terminoBusqueda: string = '';

  get productosFiltrados(): ProductoAdmin[] {
    const term = (this.terminoBusqueda || '').trim().toLowerCase();
    if (!term) {
      return this.productosDB;
    }
    return this.productosDB.filter(p => {
      const nombre = (p.nombre || '').toLowerCase();
      const categoria = (p.categoria || '').toLowerCase();
      const categoriaPadre = (p.categoria_padre || '').toLowerCase();
      return nombre.includes(term) || categoria.includes(term) || categoriaPadre.includes(term);
    });
  }

  // ── Totales de resumen ───────────────────────────────────
  get totalPublicados(): number {
    return this.productosDB.filter(p => p.publicado === 1).length;
  }
  get totalOcultos(): number {
    return this.productosDB.filter(p => p.publicado === 0).length;
  }

  constructor(
    public authService: AuthService,
    public productoAdminService: ProductoAdminService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.cargarProductosLocalStorage();
    this.cargarProductosDB();
    this.cargarCategorias();
    const session = this.authService.getSession();
    if (session) this.userName = session.nombre || '';
  }

  // ══════════════════════════════════════════════════════════
  //  SECCIÓN: CATEGORÍAS DESDE LA BD & CREACIÓN DINÁMICA
  // ══════════════════════════════════════════════════════════

  cargarCategorias(categoriaPadre?: string): void {
    this.cargandoCategorias = true;
    const padre = categoriaPadre || this.categoriaSeleccionada;
    this.productoAdminService.getCategorias(padre).subscribe({
      next: (res) => {
        this.cargandoCategorias = false;
        if (res.status === 'success' && res.data.length > 0) {
          this.categoriasDB = res.data;
          if (!this.creandoNuevaSubcategoria) {
            this.idCategoriaSeleccionada = res.data[0].id_categoria;
          }
        } else {
          this.categoriasDB = [];
          this.idCategoriaSeleccionada = null;
          // Fallback: Si no hay grupos en BD, permitir ingresar manualmente sin bloquear
          this.creandoNuevaSubcategoria = true;
        }
      },
      error: () => {
        this.cargandoCategorias = false;
        this.categoriasDB = [];
        this.idCategoriaSeleccionada = null;
        // Fallback en caso de fallo de conexión
        this.creandoNuevaSubcategoria = true;
      }
    });
  }

  onCategoriaChange(): void {
    this.creandoNuevaSubcategoria = false;
    this.nuevaSubcategoriaNombre = '';
    this.cargarCategorias(this.categoriaSeleccionada);
  }

  activarNuevaSubcategoria(): void {
    this.creandoNuevaSubcategoria = true;
    this.nuevaSubcategoriaNombre = '';
  }

  cancelarNuevaSubcategoria(): void {
    this.creandoNuevaSubcategoria = false;
    this.nuevaSubcategoriaNombre = '';
    if (this.categoriasDB.length > 0) {
      this.idCategoriaSeleccionada = this.categoriasDB[0].id_categoria;
    }
  }

  onSubcategoriaSelectChange(event: any): void {
    if (event && event.target && event.target.value === '__NUEVO__') {
      this.activarNuevaSubcategoria();
    }
  }

  get categoriaNombreSeleccionada(): string {
    if (this.creandoNuevaSubcategoria && this.nuevaSubcategoriaNombre.trim()) {
      return this.nuevaSubcategoriaNombre.trim();
    }
    const cat = this.categoriasDB.find(c => c.id_categoria === this.idCategoriaSeleccionada);
    return cat ? cat.nombre : 'General';
  }

  // ══════════════════════════════════════════════════════════
  //  SECCIÓN: FORMULARIO DE CARGA → PERSISTE EN LA BD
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

  get isFormularioValido(): boolean {
    if (!this.nombre || !this.nombre.trim()) return false;
    if (!this.descripcion || !this.descripcion.trim()) return false;
    if (this.precio === null || this.precio === undefined || this.precio <= 0) return false;
    if (this.stockInicial === null || this.stockInicial === undefined || this.stockInicial < 0) return false;
    if (this.creandoNuevaSubcategoria) {
      if (!this.nuevaSubcategoriaNombre || !this.nuevaSubcategoriaNombre.trim()) return false;
    } else {
      if (!this.idCategoriaSeleccionada) return false;
    }
    return true;
  }

  guardarProducto(event: Event): void {
    event.preventDefault();
    this.errorMsg = '';
    this.successMsg = '';

    // Validaciones de formulario estricta
    if (!this.isFormularioValido) {
      if (!this.nombre.trim()) {
        this.errorMsg = 'El nombre del producto es obligatorio.';
      } else if (!this.descripcion.trim()) {
        this.errorMsg = 'La descripción es obligatoria.';
      } else if (this.precio === null || this.precio <= 0) {
        this.errorMsg = 'El precio debe ser mayor a 0.';
      } else if (this.stockInicial === null || this.stockInicial < 0) {
        this.errorMsg = 'El stock inicial debe ser mayor o igual a 0.';
      } else if (this.creandoNuevaSubcategoria && !this.nuevaSubcategoriaNombre.trim()) {
        this.errorMsg = 'Ingresa el nombre de la nueva subcategoría.';
      } else if (!this.idCategoriaSeleccionada) {
        this.errorMsg = 'Debes seleccionar una subcategoría o crear una nueva.';
      }
      this.cdr.markForCheck();
      return;
    }

    this.guardandoProducto = true;
    this.cdr.markForCheck();

    const payload: any = {
      nombre:          this.nombre.trim(),
      descripcion:     this.descripcion.trim(),
      precio:          this.precio,
      stock:           Number(this.stockInicial),
      publicado:       this.publicadoInicial ? 1 : 0,
      es_destacado:    this.esDestacado ? 1 : 0,
      categoria_padre: this.categoriaSeleccionada
    };

    if (this.creandoNuevaSubcategoria && this.nuevaSubcategoriaNombre.trim()) {
      payload.nueva_subcategoria = this.nuevaSubcategoriaNombre.trim();
    } else {
      payload.id_categoria = this.idCategoriaSeleccionada;
    }

    this.productoAdminService.crearProducto(payload).subscribe({
      next: (res) => {
        this.guardandoProducto = false;
        if (res.status === 'success') {
          this.successMsg = `✅ ¡Producto "${this.nombre.trim()}" creado correctamente en la base de datos!`;

          // Inserción instantánea en memoria (0ms latencia)
          const subcatNombre = (this.creandoNuevaSubcategoria && this.nuevaSubcategoriaNombre.trim())
            ? this.nuevaSubcategoriaNombre.trim()
            : (this.categoriaNombreSeleccionada || 'General');

          const nuevoProdDB: ProductoAdmin = {
            id_producto: res.id_producto || Date.now(),
            nombre: payload.nombre,
            descripcion: payload.descripcion,
            precio: payload.precio,
            stock: payload.stock,
            publicado: payload.publicado,
            es_destacado: payload.es_destacado,
            id_categoria: res.id_categoria || payload.id_categoria || 0,
            categoria: subcatNombre,
            categoria_padre: payload.categoria_padre || this.categoriaSeleccionada,
            editandoStock: false,
            nuevoStock: payload.stock,
            guardandoStock: false,
            guardandoPublicado: false,
            mensajeOk: '',
            mensajeError: ''
          };

          this.productosDB = [nuevoProdDB, ...this.productosDB];
          this.resetFormulario();
          this.cargarCategorias(this.categoriaSeleccionada);
          this.cdr.markForCheck();

          setTimeout(() => { this.successMsg = ''; this.cdr.markForCheck(); }, 5000);
        } else {
          this.errorMsg = res.mensaje || 'Error al guardar el producto.';
          this.cdr.markForCheck();
        }
      },
      error: () => {
        this.guardandoProducto = false;
        this.errorMsg = 'Error de conexión. Verificá que XAMPP/MySQL esté activo.';
        this.cdr.markForCheck();
      }
    });
  }

  eliminarProducto(id: string): void {
    this.productosUsuario = this.productosUsuario.filter(p => p.id !== id);
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.setItem('custom_products', JSON.stringify(this.productosUsuario));
    }
    this.successMsg = 'Producto pendiente eliminado.';
    setTimeout(() => { this.successMsg = ''; }, 3000);
  }

  private resetFormulario(): void {
    this.nombre = '';
    this.descripcion = '';
    this.precio = null;
    this.stockInicial = 0;
    this.publicadoInicial = true;
    this.emojiSeleccionado = '🍦';
    this.esDestacado = false;
    this.emojiPersonalizado = '';
    this.mostrarCustomEmojiInput = false;
    this.creandoNuevaSubcategoria = false;
    this.nuevaSubcategoriaNombre = '';
  }


  // ══════════════════════════════════════════════════════════
  //  SECCIÓN: GESTIÓN DE PRODUCTOS EN BD (stock + publicado)
  // ══════════════════════════════════════════════════════════

  /** Carga los productos reales de la base de datos */
  cargarProductosDB(): void {
    this.cargandoDB = true;
    this.errorDB = '';
    this.cdr.markForCheck();

    this.productoAdminService.getProductos().pipe(
      finalize(() => {
        this.cargandoDB = false;
        this.cdr.markForCheck();
      })
    ).subscribe({
      next: (res) => {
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
        this.cdr.markForCheck();
      },
      error: () => {
        this.errorDB = 'Error de conexión. Verificá que XAMPP/MySQL esté activo.';
        this.cdr.markForCheck();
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
      this.cdr.markForCheck();
      return;
    }

    const nuevoStock = Number(p.nuevoStock!);
    p.errorStock     = '';
    p.guardandoStock = true;
    this.cdr.markForCheck();

    this.productoAdminService.actualizarStock(p.id_producto, nuevoStock).subscribe({
      next: (res) => {
        p.guardandoStock = false;
        if (res.status === 'success') {
          p.stock         = nuevoStock;
          p.editandoStock = false;
          // Actualización inmutable de referencia + notificar a Angular
          this.productosDB = [...this.productosDB];
          this.mostrarMensajeProducto(p, 'ok', '✅ Stock actualizado correctamente.');
        } else {
          p.editandoStock = false;
          this.mostrarMensajeProducto(p, 'error', res.mensaje || 'Error al guardar el stock.');
        }
        this.cdr.markForCheck();
      },
      error: () => {
        p.guardandoStock = false;
        p.editandoStock  = false;
        this.mostrarMensajeProducto(p, 'error', 'Error de conexión al guardar el stock.');
        this.cdr.markForCheck();
      }
    });
  }

  // ─── Publicado ────────────────────────────────────────────

  togglePublicado(p: ProductoAdmin): void {
    const nuevoValor   = p.publicado === 1 ? 0 : 1;
    p.guardandoPublicado = true;
    p.mensajeOk        = '';
    p.mensajeError     = '';
    this.cdr.markForCheck();

    this.productoAdminService.actualizarPublicado(p.id_producto, nuevoValor).subscribe({
      next: (res) => {
        p.guardandoPublicado = false;
        if (res.status === 'success') {
          p.publicado = nuevoValor;
          // Actualización inmutable de referencia + notificar a Angular
          this.productosDB = [...this.productosDB];
          const estado = nuevoValor === 1 ? 'publicado' : 'ocultado';
          this.mostrarMensajeProducto(p, 'ok', `✅ Producto ${estado}.`);
        } else {
          this.mostrarMensajeProducto(p, 'error', res.mensaje || 'Error al cambiar el estado.');
        }
        this.cdr.markForCheck();
      },
      error: () => {
        p.guardandoPublicado = false;
        this.mostrarMensajeProducto(p, 'error', 'Error de conexión al cambiar el estado.');
        this.cdr.markForCheck();
      }
    });
  }

  // ─── UI helpers ───────────────────────────────────────────

  formatPrice(n: number | null | undefined): string {
    if (n === null || n === undefined) return '0.00';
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
    this.cdr.markForCheck();
    setTimeout(() => {
      p.mensajeOk    = '';
      p.mensajeError = '';
      this.cdr.markForCheck();
    }, 4000);
  }
}
