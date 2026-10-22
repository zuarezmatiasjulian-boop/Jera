import { Component, HostListener, OnInit } from '@angular/core';
import { RouterModule, ActivatedRoute } from '@angular/router';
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
    private route: ActivatedRoute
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
   * Navegación limpia al formulario de contacto al hacer clic en "¡Lo quiero!"
   * No altera en lo absoluto el arreglo promociones ni el DOM de las tarjetas.
   */
  irAContacto(promo: any, event: MouseEvent | Event): void {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }

    if (!promo) return;

    // 1. Si existe formulario, autocompleta el asunto/mensaje
    const promoNombre = promo.titulo || promo.nombre || promo.producto_nombre || promo.descripcion || 'Oferta';
    const descuentoTexto = promo.descuento ? ` (${promo.descuento}% OFF)` : '';
    this.contactoAsunto = `Consulta por promoción: ${promoNombre}${descuentoTexto}`;
    this.contactoMensaje = `¡Hola! Me interesa aprovechar la promoción "${promoNombre}"${descuentoTexto}. ¿Podrían brindarme más información sobre disponibilidad y formas de entrega?`;

    // 2. Hace scroll suave al formulario de contacto sin alterar el DOM
    const el = document.getElementById('contacto') || document.getElementById('contactanos');
    if (el) {
      const navbarOffset = 80;
      const offsetPosition = el.getBoundingClientRect().top + window.pageYOffset - navbarOffset;
      window.scrollTo({ top: Math.max(0, offsetPosition), behavior: 'smooth' });
      this.activeSection = 'contacto';
    }
  }

  seleccionarPromocion(promo: any, event: MouseEvent | Event): void {
    this.irAContacto(promo, event);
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

    const el = document.getElementById(sectionId);
    if (el) {
      const navbarOffset = 80;
      const elementPosition = el.getBoundingClientRect().top;
      const offsetPosition = elementPosition + window.pageYOffset - navbarOffset;

      window.scrollTo({
        top: Math.max(0, offsetPosition),
        behavior: 'smooth'
      });
      this.activeSection = sectionId;
    }
  }
}