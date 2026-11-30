-- Migración: Agregar firma de recepción a apoya_a
-- Esta migración agrega la columna firma_recepcion para registrar
-- el nombre de quien recibe la ayuda al confirmar la entrega.

ALTER TABLE apoya_a
ADD COLUMN IF NOT EXISTS firma_recepcion VARCHAR(150) NULL;