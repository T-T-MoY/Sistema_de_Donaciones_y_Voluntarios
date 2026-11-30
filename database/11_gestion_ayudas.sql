BEGIN;

ALTER TABLE beneficiario
  ADD COLUMN IF NOT EXISTS latitud double precision CHECK (latitud BETWEEN -90 AND 90),
  ADD COLUMN IF NOT EXISTS longitud double precision CHECK (longitud BETWEEN -180 AND 180);

ALTER TABLE apoya_a
  ALTER COLUMN id_campana DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS id_actividad integer REFERENCES actividad,
  ADD COLUMN IF NOT EXISTS cantidad numeric(14,2) CHECK (cantidad > 0),
  ADD COLUMN IF NOT EXISTS unidad varchar(30),
  ADD COLUMN IF NOT EXISTS lugar_entrega varchar(180),
  ADD COLUMN IF NOT EXISTS latitud double precision CHECK (latitud BETWEEN -90 AND 90),
  ADD COLUMN IF NOT EXISTS longitud double precision CHECK (longitud BETWEEN -180 AND 180),
  ADD COLUMN IF NOT EXISTS id_asignacion integer REFERENCES asignacion_donacion,
  ADD COLUMN IF NOT EXISTS id_entrega integer UNIQUE REFERENCES entrega_donacion;

CREATE UNIQUE INDEX IF NOT EXISTS idx_apoyo_solicitud_actividad ON apoya_a(id_solicitud,id_actividad);

ALTER TABLE solicitud_ayuda_adjunto
  ADD COLUMN IF NOT EXISTS revision varchar(12) NOT NULL DEFAULT 'Pendiente'
    CHECK (revision IN ('Pendiente','Aceptado','Rechazado','Corregir')),
  ADD COLUMN IF NOT EXISTS revisado_por integer REFERENCES administrador,
  ADD COLUMN IF NOT EXISTS revisado_en timestamptz;

ALTER TABLE apoyo_evidencia DROP CONSTRAINT IF EXISTS apoyo_evidencia_mime_check;
ALTER TABLE apoyo_evidencia ADD CONSTRAINT apoyo_evidencia_mime_check
  CHECK (mime IN ('image/jpeg','image/png','image/webp','application/pdf'));
COMMIT;
