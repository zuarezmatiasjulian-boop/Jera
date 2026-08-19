import { Component, HostListener, OnInit } from '@angular/core';
import { RouterModule } from '@angular/router';
import { CommonModule } from '@angular/common';

import { AuthService } from '../services/auth.service';

export interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  emoji: string;
  isFeatured?: boolean;
}

const DEFAULT_PRODUCTS: Product[] = [
  { id: 'def-1', name: 'Frutilla', description: 'Frutillas frescas de temporada con un toque de vainilla artesanal.', price: 350, emoji: '🍓' },
  { id: 'def-2', name: 'Chocolate Premium', description: 'Cacao de origen belga, intenso y cremoso. El favorito de siempre.', price: 420, emoji: '🍫', isFeatured: true },
  { id: 'def-3', name: 'Mango & Maracuyá', description: 'Tropical y refrescante, perfecto para los días de calor.', price: 390, emoji: '🥭' },
  { id: 'def-4', name: 'Limón Sorbete', description: 'Cítrico y liviano, elaborado con limones exprimidos al momento.', price: 340, emoji: '🍋' },
  { id: 'def-5', name: 'Arándano & Crema', description: 'Mezcla perfecta de frutos del bosque con crema suave.', price: 410, emoji: '🫐' },
  { id: 'def-6', name: 'Dulce de Leche', description: 'El clásico argentino en su máxima expresión cremosa.', price: 380, emoji: '🥜' }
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

  constructor(public authService: AuthService) {}

  ngOnInit(): void {
    this.loadProducts();
    this.checkSession();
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