-- ============================================================
--  Migración: Agregar campo 'publicado' a la tabla productos
--  Base de datos: heladeriajera
--
--  Ejecutar una sola vez desde phpMyAdmin o consola MySQL.
--  DEFAULT 1 = todos los productos existentes quedan publicados.
-- ============================================================

USE heladeriajera;

ALTER TABLE `productos`
  ADD COLUMN `publicado` TINYINT(1) NOT NULL DEFAULT 1 COMMENT '1 = publicado, 0 = oculto para clientes'
  AFTER `stock`;
