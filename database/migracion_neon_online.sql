-- =============================================================================
-- Migración idempotente para actualizar Neon Tech (online_version -> main)
-- Segura para ejecutar sobre una base de datos existente con datos.
-- =============================================================================

BEGIN;

-- 1. Campos de fecha y horario programado en donacion_recojo
ALTER TABLE donacion_recojo ADD COLUMN IF NOT EXISTS fecha_programada DATE;
ALTER TABLE donacion_recojo ADD COLUMN IF NOT EXISTS hora_inicio TIME;
ALTER TABLE donacion_recojo ADD COLUMN IF NOT EXISTS hora_fin TIME;

UPDATE donacion_recojo
SET fecha_programada = COALESCE(fecha_programada, CURRENT_DATE),
    hora_inicio      = COALESCE(hora_inicio, TIME '09:00'),
    hora_fin         = COALESCE(hora_fin, TIME '18:00')
WHERE fecha_programada IS NULL OR hora_inicio IS NULL OR hora_fin IS NULL;

ALTER TABLE donacion_recojo ALTER COLUMN fecha_programada SET NOT NULL;
ALTER TABLE donacion_recojo ALTER COLUMN hora_inicio SET NOT NULL;
ALTER TABLE donacion_recojo ALTER COLUMN hora_fin SET NOT NULL;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_recojo_horario') THEN
    ALTER TABLE donacion_recojo ADD CONSTRAINT chk_recojo_horario CHECK (hora_fin > hora_inicio);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_recojo_disponibilidad
  ON donacion_recojo(fecha_programada, hora_inicio, hora_fin, estado_recojo);

-- 2. Columnas de calificación, justificación y bloqueo (idempotente)
ALTER TABLE participa ADD COLUMN IF NOT EXISTS calificacion SMALLINT;
ALTER TABLE participa ADD COLUMN IF NOT EXISTS justificada BOOLEAN DEFAULT FALSE;
ALTER TABLE voluntario ADD COLUMN IF NOT EXISTS bloqueado BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE voluntario ADD COLUMN IF NOT EXISTS motivo_bloqueo TEXT;
ALTER TABLE voluntario ADD COLUMN IF NOT EXISTS tipo_bloqueo VARCHAR(20);

COMMIT;
