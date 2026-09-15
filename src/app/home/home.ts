import { Component, HostListener, OnInit } from '@angular/core';
import { RouterModule } from '@angular/router';
import { CommonModule } from '@angular/common';

import { AuthService } from '../services/auth.service';
import { OfertaService } from '../services/oferta.service';
import { CarritoService } from '../services/carrito.service';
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
  selector: 'app-home',
  standalone: true,
  imports: [RouterModule, CommonModule],
  templateUrl: './home.html',
  styleUrl: './home.css'
})
export class HomeComponent implements OnInit {

  activeSection: string = 'inicio';
  navScrolled: boolean = false;
  isLoggedIn: boolean = false;
  isAdmin: boolean = false;
  isCliente: boolean = false;
  userName: string = '';

  ofertasVigentes: Oferta[] = [];

  // Estructura de categorías para el menú desplegable del Navbar
  catalogStructure = CATALOG_STRUCTURE;

  constructor(
    public authService: AuthService,
    public ofertaService: OfertaService,
    public carritoService: CarritoService
  ) {}

  ngOnInit(): void {
    this.checkSession();
    this.subscribeOfertas();
  }

  get carritoTotalItems(): number {
    return this.carritoService.totalItems();
  }

  abrirCarrito(event?: Event): void {
    if (event) event.preventDefault();
    this.carritoService.cargarCarrito().subscribe();
    this.carritoService.openDrawer();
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
    this.authService.logout();
    this.isLoggedIn = false;
    this.isAdmin = false;
    this.userName = '';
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

  // Detecta el scroll para cambiar estilos del nav y el link activo
  @HostListener('window:scroll', [])
  onWindowScroll(): void {
    this.navScrolled = window.scrollY > 60;

    const sections = ['inicio', 'promociones', 'nosotros', 'contacto'];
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