// Modelo para los items del carrito de compras
// Refleja el resultado del JOIN carrito + productos en el backend

export interface CarritoItem {
  id_carrito:     number;
  id_usuario:     number;
  id_producto:    number;
  cantidad:       number;
  fecha_agregado: string;
  // Datos del producto (JOIN)
  nombre:         string;
  descripcion?:   string;
  precio_unitario: number;
  stock:          number;
  subtotal:       number;
  // Opcional para UI
  emoji?:         string;
}

export interface CarritoResponse {
  status:         string;
  data:           CarritoItem[];
  total_items:    number;
  total_general:  number;
}

// Modelo para producto del backend (productos.php)
export interface ProductoDB {
  id_producto:  number;
  nombre:       string;
  descripcion:  string;
  precio?:      number | null;
  stock:        number;
  id_categoria: number;
  categoria:    string;
  categoria_padre?: string;
}
