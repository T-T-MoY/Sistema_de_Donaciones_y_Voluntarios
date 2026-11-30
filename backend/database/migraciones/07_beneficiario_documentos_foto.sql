-- Migración: Agregar campos de documentación complementaria y foto de perfil a beneficiario_ayuda_ficha
-- Esta migración agrega columnas para tracking de documentos personales (carnet, factura)
-- y foto de perfil del beneficiario.

ALTER TABLE beneficiario_ayuda_ficha
ADD COLUMN IF NOT EXISTS tipo_documento_complementario VARCHAR(50) NULL,
ADD COLUMN IF NOT EXISTS documento_complementario VARCHAR(100) NULL,
ADD COLUMN IF NOT EXISTS foto_perfil TEXT NULL;