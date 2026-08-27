import { Component, HostListener, OnInit } from '@angular/core';
import { RouterModule } from '@angular/router';
import { CommonModule } from '@angular/common';

import { AuthService } from '../services/auth.service';
import { OfertaService } from '../services/oferta.service';
import { Oferta } from '../models/oferta.model';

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

export interface SubcategoryGroup {
  name: string;
  icon: string;
  products: Product[];
}

const DEFAULT_PRODUCTS: Product[] = [
  { id: 'def-2', name: 'Chocolate Premium', description: 'Cacao de origen belga, intenso y cremoso. El favorito de siempre.', price: 420, emoji: '🍫', isFeatured: true, category: 'Cremas Heladas', subcategory: 'Chocolates' },
  { id: 'def-7', name: 'Chocolate con Almendras', description: 'Chocolate semiamargo con crocantes almendras tostadas.', price: 450, emoji: '🍫', category: 'Cremas Heladas', subcategory: 'Chocolates' },
  { id: 'def-8', name: 'Super Chocolate Suizo', description: 'Chocolate amargo 70% con dulce de leche natural veteado.', price: 460, emoji: '🍫', isFeatured: true, category: 'Cremas Heladas', subcategory: 'Chocolates' },

  { id: 'def-6', name: 'Dulce de Leche Clásico', description: 'El clásico argentino en su máxima expresión cremosa.', price: 380, emoji: '🥜', category: 'Cremas Heladas', subcategory: 'Dulces de Leche' },
  { id: 'def-9', name: 'Dulce de Leche Granizado', description: 'Con virutas de chocolate semiamargo crujiente.', price: 400, emoji: '🥜', category: 'Cremas Heladas', subcategory: 'Dulces de Leche' },

  { id: 'def-1', name: 'Frutilla Artesanal', description: 'Frutillas frescas de temporada con un toque de vainilla.', price: 350, emoji: '🍓', category: 'Sorbetes & Frutales', subcategory: 'Frutales' },
  { id: 'def-3', name: 'Mango & Maracuyá', description: 'Tropical y refrescante, perfecto para los días de calor.', price: 390, emoji: '🥭', category: 'Sorbetes & Frutales', subcategory: 'Frutales' },
  { id: 'def-4', name: 'Limón Sorbete', description: 'Cítrico y liviano, elaborado con limones exprimidos al momento.', price: 340, emoji: '🍋', category: 'Sorbetes & Frutales', subcategory: 'Frutales' },

  { id: 'def-5', name: 'Arándano & Crema', description: 'Mezcla perfecta de frutos del bosque con crema suave.', price: 410, emoji: '🫐', category: 'Cremas Heladas', subcategory: 'Cremas' }
];

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [RouterModule, CommonModule],
  templateUrl: './home.html',
  styleUrl: './home.css'
})
export class HomeComponent implements OnInit {

  activeSection: string = 'inicio';
  navScrolled: boolean = false;
  products: Product[] = [];
  isLoggedIn: boolean = false;
  isAdmin: boolean = false;
  userName: string = '';

  ofertasVigentes: Oferta[] = [];

  // Subcategorías & Filtro
  activeSubcategory: string = 'TODOS';
  subcategoriesList: string[] = ['TODOS'];

  constructor(
    public authService: AuthService,
    public ofertaService: OfertaService
  ) {}

  ngOnInit(): void {
    this.loadProducts();
    this.checkSession();
    this.subscribeOfertas();
  }

  subscribeOfertas(): void {
    this.ofertaService.ofertas$.subscribe(() => {
      this.ofertasVigentes = this.ofertaService.getOfertasVigentes();
    });
  }

  checkSession(): void {
    this.isLoggedIn = this.authService.isLoggedIn();
    this.isAdmin = this.authService.isAdministrador();
    const session = this.authService.getSession();
    if (session) {
      this.userName = session.nombre || session.username;
    }
  }

  cerrarSesion(): void {
    this.authService.logout();
    this.isLoggedIn = false;
    this.isAdmin = false;
    this.userName = '';
  }

  loadProducts(): void {
    let customProducts: Product[] = [];
    if (typeof window !== 'undefined' && window.localStorage) {
      const data = localStorage.getItem('custom_products');
      if (data) {
        try {
          customProducts = JSON.parse(data);
        } catch (e) {
          console.error('Error reading custom products', e);
        }
      }
    }
    this.products = [...DEFAULT_PRODUCTS, ...customProducts];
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
      if (this.activeSubcategory !== 'TODOS' && subName !== this.activeSubcategory) {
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

  // Detecta el scroll para cambiar estilos del nav y el link activo
  @HostListener('window:scroll', [])
  onWindowScroll(): void {
    this.navScrolled = window.scrollY > 60;

    const sections = ['inicio', 'menu', 'promociones', 'nosotros', 'contacto'];
    let current = 'inicio';

    for (const id of sections) {
      const el = document.getElementById(id);
      if (el) {
        const rect = el.getBoundingClientRect();
        if (rect.top <= 120) {
          current = id;
        }
      }
    }
    this.activeSection = current;
  }

  // Scroll suave al hacer click en el nav
  scrollTo(sectionId: string, event?: Event): void {
    if (event) event.preventDefault();
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    this.activeSection = sectionId;
  }
}