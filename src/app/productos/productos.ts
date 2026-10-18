import { Component, OnInit, Inject, PLATFORM_ID, ChangeDetectionStrategy, ChangeDetectorRef } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';

import { AuthService } from '../services/auth.service';
import { OfertaService } from '../services/oferta.service';
import { CarritoService } from '../services/carrito.service';
import { ProductoAdminService } from '../services/producto-admin.service';
import { Oferta } from '../models/oferta.model';

export interface Product {
  id: string;
  id_producto?: number;   // ID numérico real de la base de datos MySQL
  name: string;
  description: string;
  price: number | null;
  stock: number;        // Stock disponible real de la BD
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

@Component({
  selector: 'app-productos',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: './productos.html',
  styleUrl: './productos.css',
  // ── NG0100 Fix: OnPush evita ciclos de CD espurios ──────────
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ProductosComponent implements OnInit {

  products: Product[] = [];
  cargandoProductos: boolean = false;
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

  /**
   * Cache de grupos filtrados.
   * Se recalcula explícitamente en setSubcategory() y loadProducts()
   * para evitar que el template llame a un método que devuelve
   * nuevos arrays en cada ciclo de CD → causa NG0100.
   */
  filteredGroups: SubcategoryGroup[] = [];

  constructor(
    public authService: AuthService,
    public ofertaService: OfertaService,
    public carritoService: CarritoService,
    public productoAdminService: ProductoAdminService,
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {}

  ngOnInit(): void {
    this.checkSession();
    this.loadProducts();
    this.subscribeOfertas();
    this.listenQueryParams();
    // Si es cliente y en el navegador, cargar el carrito para el badge del navbar
    if (this.isCliente && isPlatformBrowser(this.platformId)) {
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
      this.cdr.markForCheck();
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
    // Al cerrar sesión, ocultar inmediatamente los precios en memoria
    this.products.forEach(p => p.price = null);
    this.recalcularGrupos();
    this.cdr.markForCheck();
  }

  getEmoji(nombre: string): string {
    const n = nombre.toLowerCase();
    if (n.includes('chocolate'))      return '🍫';
    if (n.includes('frutilla'))       return '🍓';
    if (n.includes('mango'))          return '🥭';
    if (n.includes('limón') || n.includes('limon')) return '🍋';
    if (n.includes('arándano') || n.includes('arandano')) return '🫐';
    if (n.includes('vainilla'))       return '🍦';
    if (n.includes('dulce de leche')) return '🥜';
    if (n.includes('palet'))          return '🍭';
    if (n.includes('bombon'))         return '🍬';
    if (n.includes('torta'))          return '🎂';
    if (n.includes('copa'))           return '🍧';
    return '🍨';
  }

  loadProducts(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    this.cargandoProductos = true;
    this.productoAdminService.getProductosPublicados().subscribe({
      next: (res) => {
        this.cargandoProductos = false;
        if (res && res.status === 'success' && Array.isArray(res.data)) {
          this.products = res.data
            .filter((p: any) => Number(p.publicado) === 1 && Number(p.stock) > 0)
            .map((p: any) => {
              const precioRaw = p.precio;
              // Si no está autenticado, forzar precio estrictamente null
              const price = (this.isLoggedIn && precioRaw !== null && precioRaw !== undefined && precioRaw !== '')
                ? Number(precioRaw)
                : null;

              return {
                id: String(p.id_producto),
                id_producto: Number(p.id_producto),
                name: p.nombre,
                description: p.descripcion,
                price: price,
                stock: Number(p.stock),
                emoji: this.getEmoji(p.nombre),
                category: p.categoria_padre || 'Cremas Heladas',
                subcategory: p.categoria || 'Clásicos',
                id_categoria: p.id_categoria ? Number(p.id_categoria) : undefined,
                isFeatured: Number(p.es_destacado) === 1 || p.es_destacado === true || p.es_destacado === '1',
                cantidadSeleccionada: 1,
                agregandoAlCarrito: false,
                mensajeCarrito: '',
                mensajeCarritoTipo: undefined as 'success' | 'error' | undefined
              };
            });

          // 🔍 Diagnóstico: verifica en Consola del navegador qué llega del backend
          console.log('[Catálogo] Productos con isFeatured:', this.products.map(p => ({
            id: p.id,
            nombre: p.name,
            isFeatured: p.isFeatured,
            raw_es_destacado: (res.data.find((r: any) => String(r.id_producto) === p.id) as any)?.es_destacado
          })));

        } else {
          console.warn('[Catálogo] Respuesta inesperada del backend:', res);
          this.products = [];
        }
        this.generarSubcategoriasList();
        this.recalcularGrupos();  // Actualizar cache tras cargar productos
        this.cdr.markForCheck();  // Notificar vista (OnPush)
      },
      error: (err) => {
        this.cargandoProductos = false;
        console.error('Error al cargar productos desde la base de datos:', err);
        this.products = [];
        this.generarSubcategoriasList();
        this.recalcularGrupos();
        this.cdr.markForCheck();
      }
    });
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
    this.recalcularGrupos();  // Recalcular cache al cambiar filtro
    this.cdr.markForCheck();
  }

  /**
   * Recalcula filteredGroups.
   * Llamado explícitamente en vez de ejecutarse en cada ciclo de CD.
   * Esto elimina el NG0100 que producía getFilteredSubcategoryGroups().
   */
  private recalcularGrupos(): void {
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

    this.filteredGroups = groups;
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

  getOfertaProducto(productoId: string): Oferta | undefined {
    return this.ofertasVigentes.find(o => String(o.id_producto) === String(productoId));
  }

  getPrecioDescuento(precioOriginal: number | null, oferta: Oferta): number | null {
    if (precioOriginal === null || precioOriginal === undefined) return null;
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
    if (cant > producto.stock) return;
    producto.cantidadSeleccionada = cant;
    this.cdr.markForCheck();
  }

  disminuirCantidadSeleccionada(producto: Product): void {
    const cant = (producto.cantidadSeleccionada ?? 1) - 1;
    if (cant < 1) return;
    producto.cantidadSeleccionada = cant;
    this.cdr.markForCheck();
  }

  /**
   * Agrega el producto al carrito usando el id_producto numérico de la BD.
   */
  agregarAlCarrito(producto: Product): void {
    if (!this.isLoggedIn) {
      this.mostrarMensajeProducto(producto, 'error', 'Iniciá sesión para agregar productos al carrito.');
      return;
    }
    if (!this.isCliente) {
      this.mostrarMensajeProducto(producto, 'error', 'Iniciá sesión como Cliente para agregar productos al carrito.');
      return;
    }
    if (producto.price === null || producto.price === undefined) {
      this.mostrarMensajeProducto(producto, 'error', 'Debes iniciar sesión para ver el precio y comprar.');
      return;
    }

    const id_producto = producto.id_producto ?? Number(producto.id);
    if (!id_producto || isNaN(id_producto)) {
      this.mostrarMensajeProducto(producto, 'error', 'ID de producto no válido.');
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
    this.cdr.markForCheck();

    this.carritoService.agregarProducto(id_producto, cantidad).subscribe({
      next: (res) => {
        producto.agregandoAlCarrito = false;
        if (res && res.status === 'success') {
          producto.cantidadSeleccionada = 1; // Resetear selector
          this.mostrarMensajeProducto(producto, 'success',
            res.accion === 'actualizado'
              ? `✅ Cantidad actualizada en el carrito.`
              : `✅ ¡Agregado al carrito!`);
        } else {
          this.mostrarMensajeProducto(producto, 'error', res?.mensaje || 'No se pudo agregar al carrito.');
        }
      },
      error: (err) => {
        producto.agregandoAlCarrito = false;
        console.error('[ProductosComponent] Error al agregar producto:', err);
        this.mostrarMensajeProducto(producto, 'error', 'Error de conexión. Verificá que el servidor esté activo.');
      }
    });
  }

  abrirCarrito(event?: Event): void {
    if (event) event.preventDefault();
    this.carritoService.cargarCarrito().subscribe();
    this.carritoService.openDrawer();
  }

  private mostrarMensajeProducto(
    producto: Product,
    tipo: 'success' | 'error',
    mensaje: string
  ): void {
    // setTimeout(0) difiere la mutación fuera del ciclo de CD actual → elimina NG0100
    setTimeout(() => {
      producto.mensajeCarrito     = mensaje;
      producto.mensajeCarritoTipo = tipo;
      this.cdr.markForCheck();

      setTimeout(() => {
        producto.mensajeCarrito     = '';
        producto.mensajeCarritoTipo = undefined;
        this.cdr.markForCheck();
      }, 4000);
    }, 0);
  }
}
