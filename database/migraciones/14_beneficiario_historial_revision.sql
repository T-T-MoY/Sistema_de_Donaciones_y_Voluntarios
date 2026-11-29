BEGIN;

CREATE TABLE IF NOT EXISTS beneficiario_revision_historial (
  id_historial SERIAL PRIMARY KEY,
  id_usuario INTEGER NOT NULL REFERENCES beneficiario(id_usuario) ON DELETE CASCADE,
  estado_anterior VARCHAR(20),
  estado_nuevo VARCHAR(20) NOT NULL
    CHECK (estado_nuevo IN ('Pendiente','Verificado','Rechazado','Corregir')),
  revisor_id INTEGER REFERENCES administrador(id_usuario),
  motivo TEXT,
  fecha TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_beneficiario_revision_historial_usuario
  ON beneficiario_revision_historial(id_usuario,fecha);

COMMIT;
