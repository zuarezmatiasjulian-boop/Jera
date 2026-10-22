export interface ResumenPedidoDetalle {
  id_producto: number;
  nombre_producto: string;
  cantidad: number;
  precio_unitario: number;
  subtotal: number;
  descuento: number;
}

export interface ResumenPedido {
  id_pedido: number;
  id_usuario: number;
  fecha: string;
  total: number;
  estado: string;
  metodo_pago: string;
  alias_pago?: string | null;
  nombre_cliente?: string;
  apellido_cliente?: string;
  nombre_completo?: string;
  correo_cliente?: string;
  telefono_cliente?: string;
  direccion_cliente?: string;
  detalles?: ResumenPedidoDetalle[];
}

export interface ResumenGeneralResponse {
  status: string;
  total_hoy: number;
  total_mes: number;
  total_mes_filtrado?: number;
  cantidad_pedidos?: number;
  cantidad_validos?: number;
  mes: number;
  anio: number;
  pedidos: ResumenPedido[];
  mensaje?: string;
}
