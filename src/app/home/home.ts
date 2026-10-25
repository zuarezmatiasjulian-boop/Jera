import { Component, HostListener, OnInit } from '@angular/core';
import { RouterModule, ActivatedRoute, Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { AuthService } from '../services/auth.service';
import { OfertaService } from '../services/oferta.service';
import { CarritoService } from '../services/carrito.service';
import { Oferta } from '../models/oferta.model';

import { NavbarComponent } from '../navbar/navbar';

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
  selector: 'app-home',
  standalone: true,
  imports: [RouterModule, CommonModule, FormsModule, NavbarComponent],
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
  promociones: Oferta[] = [];

  // Campos vinculados al formulario de contacto
  contactoNombre: string = '';
  contactoEmail: string = '';
  contactoAsunto: string = '';
  contactoMensaje: string = '';

  constructor(
    public authService: AuthService,
    public ofertaService: OfertaService,
    public carritoService: CarritoService,
    private route: ActivatedRoute,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.checkSession();
    this.ofertasVigentes = this.ofertaService.getOfertasVigentes();
    this.promociones = this.ofertasVigentes;
    this.subscribeOfertas();
    this.route.fragment.subscribe(fragment => {
      if (fragment) {
        setTimeout(() => this.scrollTo(fragment), 150);
      }
    });
  }

  get carritoTotalItems(): number {
    return this.carritoService.totalItems();
  }

  /**
   * Función trackBy para evitar destrucción y re-creación de elementos DOM en el *ngFor
   */
  trackByPromoId(index: number, promo: any): number {
    return promo?.id_oferta || promo?.id || index;
  }

  /**
   * Redirige al usuario a la página de Productos pasando el parámetro de categoría:
   * /productos?categoria=promociones
   */
  irAPromociones(promo?: any, event?: MouseEvent | Event): void {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    this.router.navigate(['/productos'], { queryParams: { categoria: 'promociones' } });
  }

  irAContacto(promo?: any, event?: MouseEvent | Event): void {
    this.irAPromociones(promo, event);
  }

  seleccionarPromocion(promo: any, event?: MouseEvent | Event): void {
    this.irAPromociones(promo, event);
  }

  abrirCarrito(event?: Event): void {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    this.carritoService.cargarCarrito().subscribe();
    this.carritoService.openDrawer();
  }

  subscribeOfertas(): void {
    this.ofertaService.ofertas$.subscribe(() => {
      this.ofertasVigentes = this.ofertaService.getOfertasVigentes();
      this.promociones = this.ofertasVigentes;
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

  // Detecta el scroll para cambiar estilos del nav y el link activo
  @HostListener('window:scroll', [])
  onWindowScroll(): void {
    this.navScrolled = window.scrollY > 60;
    if (window.scrollY < 80) {
      this.activeSection = 'inicio';
      return;
    }

    const sections = ['inicio', 'seccion-promociones', 'promociones', 'nosotros', 'contacto'];
    let current = 'inicio';

    for (const id of sections) {
      const el = document.getElementById(id);
      if (el) {
        const rect = el.getBoundingClientRect();
        if (rect.top <= 120) {
          current = (id === 'seccion-promociones') ? 'promociones' : id;
        }
      }
    }
    this.activeSection = current;
  }

  // Scroll suave al hacer click en el nav con offset para navbar
  scrollTo(sectionId: string, event?: Event): void {
    if (event) event.preventDefault();
    if (sectionId === 'inicio') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (window.location.hash) {
        history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      this.activeSection = 'inicio';
      return;
    }

    const targetId = (sectionId === 'promociones' || sectionId === 'seccion-promociones')
      ? (document.getElementById('seccion-promociones') ? 'seccion-promociones' : 'promociones')
      : sectionId;

    const el = document.getElementById(targetId) || document.getElementById(sectionId);
    if (el) {
      const navbarOffset = 80;
      const elementPosition = el.getBoundingClientRect().top;
      const offsetPosition = elementPosition + window.pageYOffset - navbarOffset;

      window.scrollTo({
        top: Math.max(0, offsetPosition),
        behavior: 'smooth'
      });
      this.activeSection = (sectionId === 'seccion-promociones') ? 'promociones' : sectionId;
    }
  }
}