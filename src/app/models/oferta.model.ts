export interface Oferta {
  id_oferta: number | string;
  descripcion: string;
  descuento: number; // Porcentaje de descuento (ej. 15.00 para 15% OFF)
  fecha_inicio: string; // ISO string / datetime (ej. "2026-08-01T00:00")
  fecha_final: string; // ISO string / datetime (ej. "2026-12-31T23:59")
  id_producto?: number | string | null; // ID del producto asociado o null para oferta general
  producto_nombre?: string; // Nombre del producto asociado (opcional, para visualización UI)
}
