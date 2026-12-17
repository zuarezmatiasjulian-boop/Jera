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

import { NavbarComponent } from '../navbar/navbar';

export interface SubcategoryGroup {
  name: string;
  icon: string;
  products: Product[];
}

@Component({
  selector: 'app-productos',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule, NavbarComponent],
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

  readonly TAB_PROMO: string = 'Promociones Mayoristas';

  // Subcategorías & Filtro
  activeSubcategory: string = 'TODOS';
  subcategoriesList: string[] = ['TODOS', 'Promociones Mayoristas'];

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
      const cat = params['categoria'] || params['cat'] || params['sub'];
      if (cat) {
        const catNorm = cat.toLowerCase().trim();
        if (catNorm === 'promociones' || catNorm === 'promocion' || catNorm.includes('promo')) {
          this.setSubcategory(this.TAB_PROMO);
        } else {
          this.setSubcategory(this.normalizarNombreCategoria(cat));
        }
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
                subcategory: this.normalizarNombreCategoria(p.categoria || 'Clásicos'),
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

  /**
   * Limpia emojis y normaliza nombres de categoría con capitalización prolija
   */
  normalizarNombreCategoria(cat: string): string {
    if (!cat) return 'Clásicos';
    const clean = cat.replace(/[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}]/gu, '').trim();
    const lower = clean.toLowerCase();
    if (lower === 'todos') return 'TODOS';
    if (lower === 'cremas heladas') return 'Cremas Heladas';
    if (lower.includes('promo') || lower.includes('mayorista')) return 'Promociones Mayoristas';
    if (lower.includes('choc')) return 'Chocolates';
    if (lower.includes('crem')) return 'Cremas';
    if (lower.includes('dulce')) return 'Dulces de Leche';
    if (lower.includes('frut') || lower.includes('sorbet')) return 'Frutal';
    if (lower.includes('palit')) return 'Palitos';
    return clean ? (clean.charAt(0).toUpperCase() + clean.slice(1)) : 'Clásicos';
  }

  generarSubcategoriasList(): void {
    const subSet = new Set<string>();
    this.products.forEach(p => {
      const sub = this.normalizarNombreCategoria(p.subcategory || p.category || '');
      if (sub && sub !== 'TODOS' && sub !== this.TAB_PROMO) {
        subSet.add(sub);
      }
    });

    const ordenPredefinido = ['Chocolates', 'Cremas', 'Dulces de Leche', 'Frutal', 'Palitos'];
    const categoriasOrdenadas: string[] = [];

    ordenPredefinido.forEach(cat => {
      if (subSet.has(cat)) {
        categoriasOrdenadas.push(cat);
        subSet.delete(cat);
      }
    });

    subSet.forEach(cat => categoriasOrdenadas.push(cat));

    this.subcategoriesList = ['TODOS', this.TAB_PROMO, ...categoriasOrdenadas];
  }

  setSubcategory(sub: string): void {
    this.activeSubcategory = sub;
    this.recalcularGrupos();  // Recalcular cache al cambiar filtro
    this.cdr.markForCheck();
  }

  /**
   * Determina si un producto califica como promoción o combo mayorista
   */
  esProductoPromocion(p: Product): boolean {
    const sub = (p.subcategory || '').toLowerCase();
    const cat = (p.category || '').toLowerCase();
    const nom = (p.name || '').toLowerCase();
    const desc = (p.description || '').toLowerCase();

    // 1. Coincidencia por categoría o nombre
    if (sub.includes('promo') || sub.includes('combo') || sub.includes('mayorista') || sub.includes('pack')) return true;
    if (cat.includes('promo') || cat.includes('combo') || cat.includes('mayorista') || cat.includes('pack')) return true;
    if (nom.includes('combo') || nom.includes('promo') || nom.includes('mayorista') || nom.includes('pack')) return true;
    if (desc.includes('combo') || desc.includes('mayorista')) return true;

    // 2. Si tiene una oferta de descuento vigente
    if (this.getOfertaProducto(p.id, p.name)) return true;

    // 3. Productos destacados para compras mayoristas
    if (p.isFeatured) return true;

    return false;
  }

  /**
   * Recalcula filteredGroups.
   * Llamado explícitamente en vez de ejecutarse en cada ciclo de CD.
   * Esto elimina el NG0100 que producía getFilteredSubcategoryGroups().
   */
  private recalcularGrupos(): void {
    const isPromoFilter = this.activeSubcategory === this.TAB_PROMO ||
                          this.activeSubcategory.toLowerCase().includes('promo') ||
                          this.activeSubcategory.toLowerCase().includes('mayorista');

    if (isPromoFilter) {
      let prodsPromo = this.products.filter(p => this.esProductoPromocion(p));
      if (prodsPromo.length === 0) {
        prodsPromo = this.products.slice(0, 6);
      }

      this.filteredGroups = [{
        name: 'Promociones Mayoristas',
        icon: '',
        products: prodsPromo
      }];
      return;
    }

    const groupsMap = new Map<string, Product[]>();
    const activeFilter = this.activeSubcategory === 'TODOS'
      ? 'TODOS'
      : this.normalizarNombreCategoria(this.activeSubcategory);

    this.products.forEach(p => {
      const subName = this.normalizarNombreCategoria(p.subcategory || p.category || 'Clásicos');
      const catName = this.normalizarNombreCategoria(p.category || '');

      // Filtrar si activeFilter coincide con la subcategoría (o con la categoría padre si se filtró por ella)
      if (activeFilter !== 'TODOS' &&
          subName !== activeFilter &&
          catName !== activeFilter) {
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
        icon: '',
        products: prods
      });
    });

    this.filteredGroups = groups;
  }

  getSubcategoryIcon(name: string): string {
    return '';
  }

  getSubcategoryLabel(name: string): string {
    return this.normalizarNombreCategoria(name);
  }

  getOfertaProducto(productoId: string, productoNombre?: string): Oferta | undefined {
    return this.ofertasVigentes.find(o =>
      (o.id_producto !== null && o.id_producto !== undefined && String(o.id_producto) === String(productoId)) ||
      (productoNombre && o.producto_nombre && o.producto_nombre.toLowerCase().trim() === productoNombre.toLowerCase().trim())
    );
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
