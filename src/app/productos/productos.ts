import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';

import { AuthService } from '../services/auth.service';
import { OfertaService } from '../services/oferta.service';
import { CarritoService } from '../services/carrito.service';
import { Oferta } from '../models/oferta.model';

export interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  stock: number;        // Stock disponible (real o estimado)
  emoji: string;
  category?: string;
  subcategory?: string;
  id_categoria?: number;
  isFeatured?: boolean;
  // Estado UI del carrito por producto
  cantidadSeleccionada?: number;
  agregandoAlCarrito?: boolean;
  mensajeCarrito?: string;
  mensajeCarritoTipo?: 'success' | 'error';
}

export interface SubcategoryGroup {
  name: string;
  icon: string;
  products: Product[];
}

export interface CategoryStructure {
  name: string;
  icon: string;
  subcategories: string[];
}

export const CATALOG_STRUCTURE: CategoryStructure[] = [
  {
    name: 'Cremas Heladas',
    icon: '🍦',
    subcategories: ['Chocolates', 'Dulces de Leche', 'Cremas']
  },
  {
    name: 'Sorbetes & Frutales',
    icon: '🍧',
    subcategories: ['Frutales']
  },
  {
    name: 'Paletas & Bombones',
    icon: '🍭',
    subcategories: ['Paletas', 'Bombones']
  },
  {
    name: 'Postres Helados',
    icon: '🍰',
    subcategories: ['Tortas Heladas', 'Copas Heladas']
  },
  {
    name: 'Especialidades',
    icon: '✨',
    subcategories: ['Especiales']
  }
];

// Stock estimado por defecto (se usa si no hay backend)
// Los productos de BD tendrán su stock real
const DEFAULT_STOCK = 50;

const DEFAULT_PRODUCTS: Product[] = [
  { id: 'def-2', name: 'Chocolate Premium', description: 'Cacao de origen belga, intenso y cremoso. El favorito de siempre.', price: 420, stock: DEFAULT_STOCK, emoji: '🍫', isFeatured: true, category: 'Cremas Heladas', subcategory: 'Chocolates' },
  { id: 'def-7', name: 'Chocolate con Almendras', description: 'Chocolate semiamargo con crocantes almendras tostadas.', price: 450, stock: DEFAULT_STOCK, emoji: '🍫', category: 'Cremas Heladas', subcategory: 'Chocolates' },
  { id: 'def-8', name: 'Super Chocolate Suizo', description: 'Chocolate amargo 70% con dulce de leche natural veteado.', price: 460, stock: DEFAULT_STOCK, emoji: '🍫', isFeatured: true, category: 'Cremas Heladas', subcategory: 'Chocolates' },

  { id: 'def-6', name: 'Dulce de Leche Clásico', description: 'El clásico argentino en su máxima expresión cremosa.', price: 380, stock: DEFAULT_STOCK, emoji: '🥜', category: 'Cremas Heladas', subcategory: 'Dulces de Leche' },
  { id: 'def-9', name: 'Dulce de Leche Granizado', description: 'Con virutas de chocolate semiamargo crujiente.', price: 400, stock: DEFAULT_STOCK, emoji: '🥜', category: 'Cremas Heladas', subcategory: 'Dulces de Leche' },

  { id: 'def-1', name: 'Frutilla Artesanal', description: 'Frutillas frescas de temporada con un toque de vainilla.', price: 350, stock: DEFAULT_STOCK, emoji: '🍓', category: 'Sorbetes & Frutales', subcategory: 'Frutales' },
  { id: 'def-3', name: 'Mango & Maracuyá', description: 'Tropical y refrescante, perfecto para los días de calor.', price: 390, stock: DEFAULT_STOCK, emoji: '🥭', category: 'Sorbetes & Frutales', subcategory: 'Frutales' },
  { id: 'def-4', name: 'Limón Sorbete', description: 'Cítrico y liviano, elaborado con limones exprimidos al momento.', price: 340, stock: DEFAULT_STOCK, emoji: '🍋', category: 'Sorbetes & Frutales', subcategory: 'Frutales' },

  { id: 'def-5', name: 'Arándano & Crema', description: 'Mezcla perfecta de frutos del bosque con crema suave.', price: 410, stock: DEFAULT_STOCK, emoji: '🫐', category: 'Cremas Heladas', subcategory: 'Cremas' }
];

@Component({
  selector: 'app-productos',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: './productos.html',
  styleUrl: './productos.css'
})
export class ProductosComponent implements OnInit {

  products: Product[] = [];
  isLoggedIn: boolean = false;
  isAdmin: boolean = false;
  isCliente: boolean = false;
  userName: string = '';

  ofertasVigentes: Oferta[] = [];

  // Estructura de categorías para el menú desplegable
  catalogStructure = CATALOG_STRUCTURE;

  // Subcategorías & Filtro
  activeSubcategory: string = 'TODOS';
  subcategoriesList: string[] = ['TODOS'];

  constructor(
    public authService: AuthService,
    public ofertaService: OfertaService,
    public carritoService: CarritoService,
    private route: ActivatedRoute
  ) {}

  ngOnInit(): void {
    this.loadProducts();
    this.checkSession();
    this.subscribeOfertas();
    this.listenQueryParams();
    // Si es cliente, cargar el carrito para el badge del navbar
    if (this.isCliente) {
      this.carritoService.cargarCarrito().subscribe();
    }
  }

  listenQueryParams(): void {
    this.route.queryParams.subscribe(params => {
      if (params['sub']) {
        this.setSubcategory(params['sub']);
      } else if (params['cat']) {
        this.setSubcategory(params['cat']);
      }
    });
  }

  subscribeOfertas(): void {
    this.ofertaService.ofertas$.subscribe(() => {
      this.ofertasVigentes = this.ofertaService.getOfertasVigentes();
    });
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
    this.isLoggedIn = false;
    this.isAdmin    = false;
    this.isCliente  = false;
    this.userName   = '';
  }

  loadProducts(): void {
    let customProducts: Product[] = [];
    if (typeof window !== 'undefined' && window.localStorage) {
      const data = localStorage.getItem('custom_products');
      if (data) {
        try {
          const parsed = JSON.parse(data);
          // Asegurar que tengan el campo stock
          customProducts = parsed.map((p: any) => ({ ...p, stock: p.stock ?? DEFAULT_STOCK }));
        } catch (e) {
          console.error('Error reading custom products', e);
        }
      }
    }
    // Inicializar campos de UI del carrito
    const base = [...DEFAULT_PRODUCTS, ...customProducts].map(p => ({
      ...p,
      cantidadSeleccionada: 1,
      agregandoAlCarrito: false,
      mensajeCarrito: '',
      mensajeCarritoTipo: undefined as 'success' | 'error' | undefined
    }));
    this.products = base;
    this.generarSubcategoriasList();
  }

  generarSubcategoriasList(): void {
    const subSet = new Set<string>();
    this.products.forEach(p => {
      if (p.subcategory) {
        subSet.add(p.subcategory);
      } else if (p.category) {
        subSet.add(p.category);
      } else {
        subSet.add('Clásicos');
      }
    });
    this.subcategoriesList = ['TODOS', ...Array.from(subSet)];
  }

  setSubcategory(sub: string): void {
    this.activeSubcategory = sub;
  }

  getSubcategoryIcon(name: string): string {
    const lower = name.toLowerCase();
    if (lower.includes('choc')) return '🍫';
    if (lower.includes('dulce')) return '🥜';
    if (lower.includes('frut') || lower.includes('sorbet')) return '🍓';
    if (lower.includes('crem')) return '🥛';
    if (lower.includes('palet') || lower.includes('bomb')) return '🍭';
    return '🍦';
  }

  getFilteredSubcategoryGroups(): SubcategoryGroup[] {
    const groupsMap = new Map<string, Product[]>();

    this.products.forEach(p => {
      const subName = p.subcategory || p.category || 'Clásicos';
      const catName = p.category || '';

      // Filtrar si activeSubcategory coincide con subcategoría o categoría
      if (this.activeSubcategory !== 'TODOS' &&
          subName !== this.activeSubcategory &&
          catName !== this.activeSubcategory) {
        return;
      }
      if (!groupsMap.has(subName)) {
        groupsMap.set(subName, []);
      }
      groupsMap.get(subName)!.push(p);
    });

    const groups: SubcategoryGroup[] = [];
    groupsMap.forEach((prods, name) => {
      groups.push({
        name,
        icon: this.getSubcategoryIcon(name),
        products: prods
      });
    });

    return groups;
  }

  getOfertaProducto(productoId: string): Oferta | undefined {
    return this.ofertasVigentes.find(o => String(o.id_producto) === String(productoId));
  }

  getPrecioDescuento(precioOriginal: number, oferta: Oferta): number {
    if (!oferta || !oferta.descuento) return precioOriginal;
    const finalPrice = precioOriginal * (1 - oferta.descuento / 100);
    return Math.round(finalPrice * 100) / 100;
  }

  // ─── Lógica del carrito ───────────────────────────────────

  /** Getter reactivo del total de items para el badge del navbar */
  get carritoTotalItems(): number {
    return this.carritoService.totalItems();
  }

  aumentarCantidadSeleccionada(producto: Product): void {
    const cant = (producto.cantidadSeleccionada ?? 1) + 1;
    if (cant > producto.stock) return; // No superar el stock
    producto.cantidadSeleccionada = cant;
  }

  disminuirCantidadSeleccionada(producto: Product): void {
    const cant = (producto.cantidadSeleccionada ?? 1) - 1;
    if (cant < 1) return; // Mínimo 1
    producto.cantidadSeleccionada = cant;
  }

  /**
   * Agrega el producto al carrito usando el CarritoService.
   * El ID del producto para el backend debe ser numérico.
   * Los productos del catálogo hardcodeado tienen ids tipo "def-2";
   * para esos, usamos un mapeo simple al índice.
   * Los productos de BD tienen IDs numéricos directamente.
   */
  agregarAlCarrito(producto: Product): void {
    if (!this.isCliente) return;

    // Extraer id numérico
    const idNumerico = this.extraerIdNumerico(producto.id);
    if (idNumerico === null) {
      this.mostrarMensajeProducto(producto, 'error',
        'Este producto aún no está disponible en el sistema. Contactá con el local.');
      return;
    }

    const cantidad = producto.cantidadSeleccionada ?? 1;
    if (cantidad < 1) return;
    if (cantidad > producto.stock) {
      this.mostrarMensajeProducto(producto, 'error',
        `Stock insuficiente. Solo hay ${producto.stock} unidades disponibles.`);
      return;
    }

    producto.agregandoAlCarrito = true;
    producto.mensajeCarrito = '';

    this.carritoService.agregarProducto(idNumerico, cantidad).subscribe({
      next: (res) => {
        producto.agregandoAlCarrito = false;
        if (res.status === 'success') {
          producto.cantidadSeleccionada = 1; // Resetear selector
          this.mostrarMensajeProducto(producto, 'success',
            res.accion === 'actualizado'
              ? `✅ Cantidad actualizada en el carrito.`
              : `✅ ¡Agregado al carrito!`);
        } else {
          this.mostrarMensajeProducto(producto, 'error', res.mensaje || 'No se pudo agregar al carrito.');
        }
      },
      error: () => {
        producto.agregandoAlCarrito = false;
        this.mostrarMensajeProducto(producto, 'error', 'Error de conexión. Verificá que el servidor esté activo.');
      }
    });
  }

  /**
   * Convierte el ID del producto al número esperado por el backend.
   * IDs numéricos directos → retorna el número.
   * IDs tipo "def-N" → retorna null (no existen en la BD aún).
   */
  private extraerIdNumerico(id: string): number | null {
    if (/^\d+$/.test(id)) {
      return parseInt(id, 10);
    }
    // Si tiene prefijo numérico como "123-algo", intentar parsear
    const match = id.match(/^(\d+)/);
    if (match) {
      return parseInt(match[1], 10);
    }
    // IDs tipo "def-N" no tienen correspondencia en BD
    return null;
  }

  private mostrarMensajeProducto(
    producto: Product,
    tipo: 'success' | 'error',
    mensaje: string
  ): void {
    producto.mensajeCarrito     = mensaje;
    producto.mensajeCarritoTipo = tipo;
    setTimeout(() => {
      producto.mensajeCarrito     = '';
      producto.mensajeCarritoTipo = undefined;
    }, 4000);
  }
}
