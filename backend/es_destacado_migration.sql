-- ============================================================
--  Migración: Agregar campo 'es_destacado' a la tabla productos
--  Base de datos: heladeriajera
--
--  Ejecutar una sola vez desde phpMyAdmin o consola MySQL.
--  DEFAULT 0 = todos los productos existentes quedan sin destacar.
-- ============================================================

USE heladeriajera;

ALTER TABLE `productos`
  ADD COLUMN `es_destacado` TINYINT(1) NOT NULL DEFAULT 0
  COMMENT '1 = sabor destacado/popular, 0 = normal'
  AFTER `publicado`;
