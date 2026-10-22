export interface ItemCompraCliente {
  id_producto: number;
  nombre_producto: string;
  cantidad: number;
  precio_unitario: number;
  subtotal: number;
  descuento: number;
}

export interface CompraCliente {
  id_pedido: number;
  fecha: string;
  total: number;
  estado: string;
  metodo_pago: string;
  alias_pago?: string | null;
  items: ItemCompraCliente[];
}

export interface ClienteConCompras {
  id_usuario: number;
  nombre: string;
  apellido: string;
  nombre_completo: string;
  correo: string;
  telefono?: string;
  direccion?: string;
  ciudad?: string;
  total_compras: number;
  total_gastado: number;
  ultima_compra: string;
  compras: CompraCliente[];
  expandido?: boolean;
}

export interface ClientesComprasResponse {
  status: string;
  total_clientes: number;
  clientes: ClienteConCompras[];
  mensaje?: string;
}
