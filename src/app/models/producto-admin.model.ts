// Modelo para la gestión de productos por el Administrador

export interface ProductoAdmin {
  id_producto:   number;
  nombre:        string;
  descripcion:   string;
  precio:        number | null;
  stock:         number;
  publicado:     number;   // 1 = publicado, 0 = oculto para clientes
  es_destacado:  number;   // 1 = sabor destacado/popular, 0 = normal
  id_categoria:  number;
  categoria:     string;
  categoria_padre?: string;

  // ── Estado de UI (no se persiste) ──────────────────────
  editandoStock?:      boolean;   // true cuando el admin presiona "Editar stock"
  nuevoStock?:         number;    // valor en el input de edición
  errorStock?:         string;    // mensaje de error de validación local
  guardandoStock?:     boolean;   // true mientras el PUT está en curso
  guardandoPublicado?: boolean;   // true mientras el PUT de publicado está en curso
  mensajeOk?:          string;    // feedback éxito por producto
  mensajeError?:       string;    // feedback error por producto
}

// Respuesta del backend al listar productos
export interface ProductosAdminResponse {
  status: string;
  data:   ProductoAdmin[];
}
