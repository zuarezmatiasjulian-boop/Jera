// ============================================================
//  pedido.model.ts — Interfaces para el módulo de pedidos
//  Refleja la estructura de las tablas:
//  pedidos, detallepedido, facturas
// ============================================================

// ─── Estado del pedido ───────────────────────────────────────
export type EstadoPedido =
  | 'Pendiente'
  | 'Aceptado'
  | 'Confirmado'
  | 'Preparando'
  | 'Entregado'
  | 'Cancelado';

// ─── Método de pago ──────────────────────────────────────────
export type MetodoPago = 'Efectivo' | 'Alias';

// ─── Detalle de un ítem dentro del pedido ───────────────────
export interface DetallePedido {
  id_detalle_pedido: number;
  id_pedido:         number;
  id_producto:       number;
  cantidad:          number;
  precio_unitario:   number;
  descuento:         number;   // importe de descuento por unidad
  subtotal:          number;   // (precio_unitario - descuento) * cantidad
  // Datos del JOIN con productos (para mostrar en UI)
  nombre?:           string;
  descripcion?:      string;
  emoji?:            string;
}

// ─── Pedido ──────────────────────────────────────────────────
export interface Pedido {
  id_pedido:   number;
  id_usuario:  number;
  fecha:       string;
  total:       number;
  estado:      EstadoPedido;
  metodo_pago: MetodoPago;
  alias_pago:  string | null;
  // Enriquecido con datos del JOIN con usuarios (para admin)
  nombre_cliente?:    string;
  apellido_cliente?:  string;
  correo_cliente?:    string;
  telefono_cliente?:  string;
  direccion_cliente?: string;
  email?:             string;
  telefono?:          string;
  direccion?:         string;
  // Detalles anidados (cuando el backend los incluye)
  detalles?: DetallePedido[];
  items?:    any[];
}

// ─── Factura / Comprobante de venta ─────────────────────────
export interface ItemFactura {
  codigo:          number;    // id_producto
  descripcion:     string;    // nombre del producto
  cantidad:        number;
  precio_unitario: number;
  descuento:       number;    // importe descontado
  importe:         number;    // subtotal final del ítem
}

export interface ClienteFactura {
  nombre:    string;
  apellido:  string;
  correo:    string;
  cuil:      string;
  telefono:  string;
  direccion: string;
  ciudad:    string;
}

export interface Factura {
  num_comprobante:  number;
  num_formateado?:  string;   // ej. "00042" — enviado por el backend
  fecha:            string;
  cliente:          ClienteFactura;
  items:            ItemFactura[];
  subtotal:         number;
  descuento_total:  number;
  iva:              number;     // siempre 0 — precio con IVA incluido
  total:            number;
  metodo_pago:      MetodoPago;
  alias_pago:       string | null;
}

// ─── Payload del frontend al crear un pedido ────────────────
// El backend NO acepta precios ni totales — los calcula él mismo
export interface CrearPedidoPayload {
  id_usuario:  number;
  metodo_pago: MetodoPago;
  alias_pago:  string | null;
  // Solo IDs y cantidades — sin precios
  items: Array<{
    id_producto: number;
    cantidad:    number;
  }>;
}

// ─── Respuestas del backend ──────────────────────────────────
export interface PedidoResponse {
  status:   string;
  mensaje?: string;
  data?:    Pedido | Pedido[];
}

export interface AceptarPedidoResponse {
  status:   string;
  mensaje?: string;
  factura?: Factura;
}

export interface PedidosPendientesResponse {
  status: string;
  data:   Pedido[];
  total:  number;
}

export interface CambiarEstadoPedidoResponse {
  success?:           boolean;
  status?:            string;
  message?:           string;
  mensaje?:           string;
  id_pedido?:         number;
  estado?:            string;
  estado_anterior?:   string;
  factura?:           Factura;
  alertas_stock_bajo?: Array<{ id_producto: number; nombre: string; stock: number }>;
}
