import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { AuthService, UserSession } from '../services/auth.service';
import { OfertaService } from '../services/oferta.service';
import { Oferta } from '../models/oferta.model';

export interface ProductOption {
  id: string;
  name: string;
}

const DEFAULT_PRODUCTS: ProductOption[] = [
  { id: 'def-1', name: 'Frutilla 🍓' },
  { id: 'def-2', name: 'Chocolate Premium 🍫' },
  { id: 'def-3', name: 'Mango & Maracuyá 🥭' },
  { id: 'def-4', name: 'Limón Sorbete 🍋' },
  { id: 'def-5', name: 'Arándano & Crema 🫐' },
  { id: 'def-6', name: 'Dulce de Leche 🥜' }
];

@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './admin.html',
  styleUrl: './admin.css'
})
export class AdminComponent implements OnInit {

  adminUser: UserSession | null = null;
  activeTab: string = 'resumen';

  // Ofertas state
  ofertas: Oferta[] = [];
  productosDisponibles: ProductOption[] = [];

  // Form state
  mostrarModalOferta: boolean = false;
  modoEdicion: boolean = false;

  id_oferta_edit: string | number | null = null;
  descripcion: string = '';
  descuento: number | null = null;
  fecha_inicio: string = '';
  fecha_final: string = '';
  id_producto_sel: string = '';

  errorMsg: string = '';
  successMsg: string = '';

  constructor(
    public authService: AuthService,
    public ofertaService: OfertaService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.adminUser = this.authService.getSession();
    this.cargarProductos();
    this.ofertaService.ofertas$.subscribe(data => {
      this.ofertas = data;
    });
  }

  cargarProductos(): void {
    let custom: any[] = [];
    if (typeof window !== 'undefined' && window.localStorage) {
      const stored = localStorage.getItem('custom_products');
      if (stored) {
        try { custom = JSON.parse(stored); } catch (e) {}
      }
    }
    const customOptions: ProductOption[] = custom.map(p => ({
      id: String(p.id),
      name: `${p.name} ${p.emoji || ''}`
    }));
    this.productosDisponibles = [...DEFAULT_PRODUCTS, ...customOptions];
  }

  setTab(tab: string): void {
    this.activeTab = tab;
  }

  logout(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }

  // Ofertas CRUD
  abrirModalNueva(): void {
    this.modoEdicion = false;
    this.id_oferta_edit = null;
    this.descripcion = '';
    this.descuento = null;
    const now = new Date();
    const future = new Date();
    future.setDate(now.getDate() + 30);
    this.fecha_inicio = now.toISOString().slice(0, 16);
    this.fecha_final = future.toISOString().slice(0, 16);
    this.id_producto_sel = '';
    this.errorMsg = '';
    this.mostrarModalOferta = true;
  }

  editarOferta(oferta: Oferta): void {
    this.modoEdicion = true;
    this.id_oferta_edit = oferta.id_oferta;
    this.descripcion = oferta.descripcion;
    this.descuento = oferta.descuento;
    this.fecha_inicio = oferta.fecha_inicio ? oferta.fecha_inicio.slice(0, 16) : '';
    this.fecha_final = oferta.fecha_final ? oferta.fecha_final.slice(0, 16) : '';
    this.id_producto_sel = oferta.id_producto ? String(oferta.id_producto) : '';
    this.errorMsg = '';
    this.mostrarModalOferta = true;
  }

  cerrarModal(): void {
    this.mostrarModalOferta = false;
  }

  guardarOferta(event: Event): void {
    event.preventDefault();
    this.errorMsg = '';

    if (!this.descripcion.trim()) {
      this.errorMsg = 'La descripción de la oferta es obligatoria.';
      return;
    }
    if (this.descuento === null || this.descuento <= 0 || this.descuento > 100) {
      this.errorMsg = 'El porcentaje de descuento debe ser mayor a 0% y máximo 100%.';
      return;
    }
    if (!this.fecha_final) {
      this.errorMsg = 'La fecha de finalización es obligatoria.';
      return;
    }

    const prodObj = this.productosDisponibles.find(p => String(p.id) === String(this.id_producto_sel));

    if (this.modoEdicion && this.id_oferta_edit !== null) {
      const ofertaEditada: Oferta = {
        id_oferta: this.id_oferta_edit,
        descripcion: this.descripcion.trim(),
        descuento: Number(this.descuento),
        fecha_inicio: this.fecha_inicio,
        fecha_final: this.fecha_final,
        id_producto: this.id_producto_sel ? this.id_producto_sel : null,
        producto_nombre: prodObj ? prodObj.name : undefined
      };
      this.ofertaService.actualizarOferta(ofertaEditada);
      this.successMsg = '¡Oferta actualizada correctamente!';
    } else {
      this.ofertaService.crearOferta({
        descripcion: this.descripcion.trim(),
        descuento: Number(this.descuento),
        fecha_inicio: this.fecha_inicio,
        fecha_final: this.fecha_final,
        id_producto: this.id_producto_sel ? this.id_producto_sel : null,
        producto_nombre: prodObj ? prodObj.name : undefined
      });
      this.successMsg = '¡Nueva oferta creada exitosamente!';
    }

    this.cerrarModal();
    setTimeout(() => { this.successMsg = ''; }, 3500);
  }

  eliminarOferta(id: number | string): void {
    if (confirm('¿Estás seguro de que deseas eliminar esta oferta?')) {
      this.ofertaService.eliminarOferta(id);
      this.successMsg = 'Oferta eliminada correctamente.';
      setTimeout(() => { this.successMsg = ''; }, 3000);
    }
  }

  isVigente(oferta: Oferta): boolean {
    return this.ofertaService.isVigente(oferta);
  }

  getProductoNombre(idProd: string | number | null | undefined): string {
    if (!idProd) return 'Oferta General';
    const prod = this.productosDisponibles.find(p => String(p.id) === String(idProd));
    return prod ? prod.name : `Producto #${idProd}`;
  }
}
