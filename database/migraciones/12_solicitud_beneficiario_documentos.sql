BEGIN;

CREATE TABLE IF NOT EXISTS beneficiario_solicitud_documento (
  id_documento SERIAL PRIMARY KEY,
  id_usuario INTEGER NOT NULL REFERENCES usuario(id_usuario) ON DELETE CASCADE,
  nombre VARCHAR(180) NOT NULL,
  mime VARCHAR(50) NOT NULL CHECK (mime IN ('application/pdf','image/jpeg','image/png','image/webp')),
  contenido BYTEA NOT NULL CHECK (octet_length(contenido) <= 10485760),
  revision VARCHAR(12) NOT NULL DEFAULT 'Pendiente'
    CHECK (revision IN ('Pendiente','Aceptado','Rechazado','Corregir')),
  revisado_por INTEGER REFERENCES administrador(id_usuario),
  revisado_en TIMESTAMPTZ,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_beneficiario_solicitud_documento_usuario
  ON beneficiario_solicitud_documento(id_usuario, creado_en);

COMMIT;
