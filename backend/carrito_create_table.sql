-- ============================================================
--  Script: Crear tabla 'carrito' para Helados Jera
--  Descripción: Tabla temporal para el carrito de compras.
--               Cada fila representa un producto seleccionado
--               por un cliente antes de confirmar el pedido.
--  Relaciones: usuarios (id_usuario), productos (id_producto)
--  UNIQUE KEY (id_usuario, id_producto): evita duplicados,
--              la lógica de negocio suma cantidades en su lugar.
-- ============================================================

USE heladeriajera;

CREATE TABLE IF NOT EXISTS `carrito` (
  `id_carrito`     INT(11)  NOT NULL AUTO_INCREMENT,
  `id_usuario`     INT(11)  NOT NULL,
  `id_producto`    INT(11)  NOT NULL,
  `cantidad`       INT(11)  NOT NULL DEFAULT 1,
  `fecha_agregado` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id_carrito`),
  UNIQUE KEY `uq_usuario_producto` (`id_usuario`, `id_producto`),
  KEY `idx_carrito_usuario`  (`id_usuario`),
  KEY `idx_carrito_producto` (`id_producto`),
  CONSTRAINT `carrito_ibfk_usuario`   FOREIGN KEY (`id_usuario`)  REFERENCES `usuarios`  (`id_usuario`)  ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `carrito_ibfk_producto`  FOREIGN KEY (`id_producto`) REFERENCES `productos` (`id_producto`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
