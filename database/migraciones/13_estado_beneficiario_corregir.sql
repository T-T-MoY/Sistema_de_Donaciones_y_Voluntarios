BEGIN;

ALTER TABLE beneficiario
  DROP CONSTRAINT IF EXISTS beneficiario_estado_check;

ALTER TABLE beneficiario
  ADD CONSTRAINT beneficiario_estado_check
  CHECK (estado IN ('Pendiente','Verificado','Rechazado','Corregir'));

COMMIT;
