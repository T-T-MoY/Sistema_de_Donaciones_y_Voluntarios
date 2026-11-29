-- Solicitudes de voluntarios para unirse a actividades.
-- Puede ejecutarse en bases existentes y repetirse sin alterar solicitudes.

BEGIN;

ALTER TABLE participa
    DROP CONSTRAINT IF EXISTS participa_estado_check,
    DROP CONSTRAINT IF EXISTS chk_participa_estado;

ALTER TABLE participa
    ADD CONSTRAINT chk_participa_estado
    CHECK (estado IN ('Pendiente', 'Inscrito', 'Confirmado', 'Rechazado', 'Asistio', 'No_Asistio', 'Cancelado'));

CREATE OR REPLACE FUNCTION fn_verificar_cupo_actividad() RETURNS trigger AS $$
DECLARE
    v_max INT;
    v_actual INT;
BEGIN
    IF NEW.estado NOT IN ('Inscrito', 'Confirmado', 'Asistio', 'No_Asistio') THEN
        RETURN NEW;
    END IF;

    SELECT max_voluntarios INTO v_max
      FROM actividad
     WHERE id_actividad = NEW.id_actividad
       FOR UPDATE;

    SELECT COUNT(*) INTO v_actual
      FROM participa
     WHERE id_actividad = NEW.id_actividad
       AND estado IN ('Inscrito', 'Confirmado', 'Asistio', 'No_Asistio')
       AND (TG_OP = 'INSERT' OR id_participacion <> NEW.id_participacion);

    IF v_actual >= v_max THEN
        RAISE EXCEPTION 'No hay cupos disponibles para esta actividad (cupo máximo: %)', v_max;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_verificar_cupo_actividad ON participa;
CREATE TRIGGER trg_verificar_cupo_actividad
BEFORE INSERT OR UPDATE OF id_actividad, estado ON participa
FOR EACH ROW EXECUTE FUNCTION fn_verificar_cupo_actividad();

COMMIT;
