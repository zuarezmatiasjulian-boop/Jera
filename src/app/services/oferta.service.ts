import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable } from 'rxjs';
import { Oferta } from '../models/oferta.model';
import { AuthService } from './auth.service';

const STORAGE_KEY = 'custom_ofertas';

const DEFAULT_OFERTAS: Oferta[] = [
  {
    id_oferta: 1,
    descripcion: 'Pack Mayorista x12 - 15% de descuento sobre precio de lista.',
    descuento: 15,
    fecha_inicio: '2026-01-01T00:00',
    fecha_final: '2026-12-31T23:59',
    id_producto: null
  },
  {
    id_oferta: 2,
    descripcion: 'Descuento especial en Chocolate Premium: 25% OFF',
    descuento: 25,
    fecha_inicio: '2026-01-01T00:00',
    fecha_final: '2026-12-31T23:59',
    id_producto: 'def-2',
    producto_nombre: 'Chocolate Premium'
  },
  {
    id_oferta: 3,
    descripcion: 'Combo Verano x24 - 20% OFF en pedidos mayoristas.',
    descuento: 20,
    fecha_inicio: '2026-01-01T00:00',
    fecha_final: '2026-12-31T23:59',
    id_producto: null
  }
];

@Injectable({
  providedIn: 'root'
})
export class OfertaService {
  private ofertasSubject = new BehaviorSubject<Oferta[]>([]);
  public ofertas$: Observable<Oferta[]> = this.ofertasSubject.asObservable();

  private apiUrl = '/backend/ofertas.php';

  constructor(
    private http: HttpClient,
    private authService: AuthService
  ) {
    this.cargarOfertas();
  }

  private isBrowser(): boolean {
    return typeof window !== 'undefined' && typeof localStorage !== 'undefined';
  }

  public cargarOfertas(): void {
    if (!this.isBrowser()) return;

    const localData = localStorage.getItem(STORAGE_KEY);
    if (localData) {
      try {
        const parsed: Oferta[] = JSON.parse(localData);
        this.ofertasSubject.next(parsed);
      } catch (e) {
        console.error('Error parseando ofertas locales', e);
        this.inicializarDefaults();
      }
    } else {
      this.inicializarDefaults();
    }

    // Intentar también sincronizar con backend PHP si está disponible
    this.http.get<{ status: string; data: Oferta[] }>(this.apiUrl).subscribe({
      next: (res) => {
        if (res && res.status === 'success' && Array.isArray(res.data) && res.data.length > 0) {
          this.guardarEnStorage(res.data);
        }
      },
      error: () => {
        // Si no hay conexión PHP backend, usa localStorage pacíficamente
      }
    });
  }

  private inicializarDefaults(): void {
    this.guardarEnStorage(DEFAULT_OFERTAS);
  }

  private guardarEnStorage(ofertas: Oferta[]): void {
    if (this.isBrowser()) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(ofertas));
    }
    this.ofertasSubject.next(ofertas);
  }

  public getOfertas(): Oferta[] {
    return this.ofertasSubject.getValue();
  }

  public isVigente(oferta: Oferta): boolean {
    if (!oferta.fecha_final) return true;
    const ahora = new Date();
    const inicio = oferta.fecha_inicio ? new Date(oferta.fecha_inicio) : null;
    const fin = new Date(oferta.fecha_final);

    if (inicio && ahora < inicio) return false;
    if (ahora > fin) return false;
    return true;
  }

  public getOfertasVigentes(): Oferta[] {
    return this.getOfertas().filter(o => this.isVigente(o));
  }

  public getOfertaPorProducto(idProducto: string | number): Oferta | undefined {
    const vigentes = this.getOfertasVigentes();
    return vigentes.find(o => String(o.id_producto) === String(idProducto));
  }

  public crearOferta(nueva: Omit<Oferta, 'id_oferta'>): Oferta {
    const ofertas = this.getOfertas();
    const nuevoId = 'of-' + Date.now();
    const ofertaCreada: Oferta = {
      ...nueva,
      id_oferta: nuevoId,
      descuento: Number(nueva.descuento)
    };

    const actualizadas = [ofertaCreada, ...ofertas];
    this.guardarEnStorage(actualizadas);

    // Intentar sync con backend PHP
    const idUsuario = this.authService.getSession()?.id_usuario;
    this.http.post(this.apiUrl, { ...ofertaCreada, ...(idUsuario ? { id_usuario: Number(idUsuario) } : {}) }).subscribe({ error: () => {} });

    return ofertaCreada;
  }

  public actualizarOferta(ofertaEditada: Oferta): void {
    const ofertas = this.getOfertas();
    const index = ofertas.findIndex(o => String(o.id_oferta) === String(ofertaEditada.id_oferta));
    if (index !== -1) {
      ofertas[index] = {
        ...ofertaEditada,
        descuento: Number(ofertaEditada.descuento)
      };
      this.guardarEnStorage([...ofertas]);

      // Intentar sync con backend PHP
      const idUsuario = this.authService.getSession()?.id_usuario;
      this.http.put(this.apiUrl, { ...ofertaEditada, ...(idUsuario ? { id_usuario: Number(idUsuario) } : {}) }).subscribe({ error: () => {} });
    }
  }

  public eliminarOferta(id_oferta: string | number): void {
    const ofertas = this.getOfertas().filter(o => String(o.id_oferta) !== String(id_oferta));
    this.guardarEnStorage(ofertas);

    // Intentar sync con backend PHP
    const idUsuario = this.authService.getSession()?.id_usuario;
    this.http.request('delete', this.apiUrl, {
      body: { id_oferta, ...(idUsuario ? { id_usuario: Number(idUsuario) } : {}) }
    }).subscribe({ error: () => {} });
  }
}
