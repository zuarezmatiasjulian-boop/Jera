-- ============================================================
--  Migration: Módulo de Pedidos y Facturación — Helados Jera
--  Fecha: 2026-09-28
--  Descripción:
--    1. Actualiza `pedidos` agregando método de pago y estado Aceptado.
--    2. Actualiza `facturas` para soportar comprobantes con número
--       secuencial legible, subtotal y descuento total.
--  IMPORTANTE: Ejecutar en orden, una sola vez.
-- ============================================================

USE heladeriajera;

-- ─── 1. Actualizar tabla `pedidos` ───────────────────────────
-- Ampliar el ENUM de estado para incluir 'Aceptado'
-- Agregar columnas de método de pago y alias opcional

ALTER TABLE `pedidos`
  MODIFY COLUMN `estado`
    ENUM('Pendiente','Aceptado','Preparando','Entregado','Cancelado')
    NOT NULL DEFAULT 'Pendiente',
  ADD COLUMN `metodo_pago`
    ENUM('Efectivo','Alias')
    NOT NULL DEFAULT 'Efectivo'
    AFTER `estado`,
  ADD COLUMN `alias_pago`
    VARCHAR(100) NULL DEFAULT NULL
    COMMENT 'Obligatorio cuando metodo_pago = Alias'
    AFTER `metodo_pago`;

-- ─── 2. Actualizar tabla `facturas` ──────────────────────────
-- Agregar número de comprobante secuencial (visible al cliente),
-- subtotal y descuento total para el cálculo correcto del comprobante.

ALTER TABLE `facturas`
  ADD COLUMN `num_comprobante`
    INT(11) UNSIGNED NOT NULL AUTO_INCREMENT UNIQUE
    COMMENT 'Número de comprobante legible. Ej: 00042'
    FIRST,
  ADD COLUMN `subtotal`
    DECIMAL(10,2) NOT NULL DEFAULT 0.00
    COMMENT 'Suma de importes antes de descuentos'
    AFTER `fecha`,
  ADD COLUMN `descuento_total`
    DECIMAL(10,2) NOT NULL DEFAULT 0.00
    COMMENT 'Suma de todos los descuentos aplicados'
    AFTER `subtotal`;

-- ─── Verificación ────────────────────────────────────────────
SELECT 'Migration ejecutada correctamente.' AS resultado;
DESCRIBE pedidos;
DESCRIBE facturas;
