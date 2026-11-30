-- =============================================================================
-- SPRINT 6 (Grupo 15): NOTIFICACIONES INTERNAS, BAJA DE VOLUNTARIOS Y REPORTES
-- =============================================================================
-- Compatible con pgAdmin 4 (Query Tool) y con Docker (database/ se ejecuta al
-- crear el volumen por primera vez).
--
-- * Es IDEMPOTENTE: se puede ejecutar varias veces sin romper nada.
-- * Es ADITIVO: no borra tablas ni datos existentes.
-- * Requiere que ya existan las tablas del esquema base (01_schema.sql) y las
--   tablas base de correo (incluidas en 01_schema.sql; la migración 10 también las
--   crea/actualiza para bases antiguas y actualiza el módulo de entregas).
--
-- QUÉ CUBRE
--   1. Tabla notificacion_usuario (campanita dentro del sistema, por usuario).
--   2. Triggers que generan notificaciones automáticamente:
--        - Solicitud de actividad PENDIENTE        -> admin y coordinadores
--        - Solicitud de actividad ACEPTADA/RECHAZADA -> voluntario
--        - Solicitud de voluntariado PENDIENTE     -> admin y coordinadores
--        - Solicitud de voluntariado ACEPTADA/RECHAZADA -> voluntario
--        - Voluntario dado de BAJA                 -> voluntario + administradores
--        - Nueva campaña                           -> voluntarios aprobados + beneficiarios verificados
--        - Nueva actividad                         -> voluntarios
--        - Nueva solicitud de ayuda                -> admin y coordinadores
--        - Solicitud de ayuda aprobada/rechazada   -> beneficiario
--   3. Estado 'Baja' para voluntarios + tabla voluntario_baja (historial).
--   4. Funciones fn_dar_baja_voluntario / fn_reactivar_voluntario.
--   5. Funciones de reporte: voluntarios dados de baja y ranking de donantes
--      (incluye "voluntario que más donaciones hizo").
--
-- Los correos se encolan en sprint6_notificacion / sprint6_notificacion_destinatario,
-- que ya procesa el backend cada 30 segundos (no hay que cambiar nada para eso).
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. NOTIFICACIONES INTERNAS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notificacion_usuario (
    id_notificacion BIGSERIAL PRIMARY KEY,
    id_usuario      INT NOT NULL REFERENCES usuario(id_usuario) ON DELETE CASCADE,
    tipo            VARCHAR(40)  NOT NULL,
    titulo          VARCHAR(180) NOT NULL,
    mensaje         TEXT         NOT NULL,
    entidad         VARCHAR(40),
    id_entidad      INT,
    leida           BOOLEAN      NOT NULL DEFAULT FALSE,
    fecha_creacion  TIMESTAMP    NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz'),
    fecha_lectura   TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_notif_usuario_bandeja
    ON notificacion_usuario (id_usuario, leida, fecha_creacion DESC);
CREATE INDEX IF NOT EXISTS idx_notif_usuario_tipo_entidad
    ON notificacion_usuario (tipo, entidad, id_entidad);

-- -----------------------------------------------------------------------------
-- 2. ESTADO 'BAJA' PARA VOLUNTARIOS
-- -----------------------------------------------------------------------------
ALTER TABLE voluntario ADD COLUMN IF NOT EXISTS fecha_baja   TIMESTAMP;
ALTER TABLE voluntario ADD COLUMN IF NOT EXISTS motivo_baja  TEXT;
ALTER TABLE voluntario ADD COLUMN IF NOT EXISTS dado_baja_por INT
    REFERENCES usuario(id_usuario) ON DELETE SET NULL;

-- Reemplaza el CHECK de estado para aceptar 'Baja' (se busca por definición
-- porque el nombre autogenerado puede variar entre bases).
DO $$
DECLARE r RECORD;
BEGIN
    FOR r IN
        SELECT conname FROM pg_constraint
         WHERE conrelid = 'voluntario'::regclass AND contype = 'c'
           AND pg_get_constraintdef(oid) ILIKE '%Pendiente%'
           AND pg_get_constraintdef(oid) NOT ILIKE '%es_coordinador%'
    LOOP
        EXECUTE format('ALTER TABLE voluntario DROP CONSTRAINT %I', r.conname);
    END LOOP;
END $$;

ALTER TABLE voluntario DROP CONSTRAINT IF EXISTS chk_voluntario_estado;
ALTER TABLE voluntario ADD CONSTRAINT chk_voluntario_estado
    CHECK (estado IN ('Pendiente', 'Aprobado', 'Rechazado', 'Baja'));

-- historial_voluntario también debe aceptar 'Baja'
DO $$
DECLARE r RECORD;
BEGIN
    FOR r IN
        SELECT conname FROM pg_constraint
         WHERE conrelid = 'historial_voluntario'::regclass AND contype = 'c'
           AND pg_get_constraintdef(oid) ILIKE '%Pendiente%'
    LOOP
        EXECUTE format('ALTER TABLE historial_voluntario DROP CONSTRAINT %I', r.conname);
    END LOOP;
END $$;

ALTER TABLE historial_voluntario DROP CONSTRAINT IF EXISTS chk_historial_estado_nuevo;
ALTER TABLE historial_voluntario DROP CONSTRAINT IF EXISTS chk_historial_estado_anterior;
ALTER TABLE historial_voluntario ADD CONSTRAINT chk_historial_estado_nuevo
    CHECK (estado_nuevo IN ('Pendiente', 'Aprobado', 'Rechazado', 'Baja'));
ALTER TABLE historial_voluntario ADD CONSTRAINT chk_historial_estado_anterior
    CHECK (estado_anterior IS NULL OR estado_anterior IN ('Pendiente', 'Aprobado', 'Rechazado', 'Baja'));

-- Historial propio de bajas (alimenta el reporte de voluntarios dados de baja)
CREATE TABLE IF NOT EXISTS voluntario_baja (
    id_baja               SERIAL PRIMARY KEY,
    id_voluntario         INT NOT NULL REFERENCES usuario(id_usuario) ON DELETE CASCADE,
    dado_baja_por         INT REFERENCES usuario(id_usuario) ON DELETE SET NULL,
    motivo                TEXT NOT NULL CHECK (length(trim(motivo)) BETWEEN 5 AND 1000),
    fecha_baja            TIMESTAMP NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz'),
    era_coordinador       BOOLEAN NOT NULL DEFAULT FALSE,
    actividades_canceladas INT NOT NULL DEFAULT 0,
    horas_acumuladas      NUMERIC(8,2) NOT NULL DEFAULT 0,
    reactivado_en         TIMESTAMP,
    reactivado_por        INT REFERENCES usuario(id_usuario) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_voluntario_baja_fecha ON voluntario_baja (fecha_baja DESC);
CREATE INDEX IF NOT EXISTS idx_voluntario_baja_voluntario ON voluntario_baja (id_voluntario);

-- El historial de estados ahora también registra bajas
CREATE OR REPLACE FUNCTION registrar_historial_voluntario_estado()
RETURNS TRIGGER AS $$
BEGIN
    IF OLD.estado IS DISTINCT FROM NEW.estado THEN
        INSERT INTO historial_voluntario
            (id_voluntario, estado_anterior, estado_nuevo, cambiado_por, motivo)
        VALUES (
            NEW.id_usuario,
            OLD.estado,
            NEW.estado,
            CASE WHEN NEW.estado = 'Baja' THEN NEW.dado_baja_por ELSE NEW.revisado_por END,
            CASE WHEN NEW.estado = 'Rechazado' THEN NEW.motivo_rechazo
                 WHEN NEW.estado = 'Baja'      THEN NEW.motivo_baja
                 ELSE NULL END
        );
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Un voluntario dado de baja no puede inscribirse ni quedar inscrito
CREATE OR REPLACE FUNCTION fn_bloquear_inscripcion_voluntario_baja() RETURNS trigger AS $$
BEGIN
    IF EXISTS (SELECT 1 FROM voluntario v
                WHERE v.id_usuario = NEW.id_voluntario AND v.estado = 'Baja') THEN
        RAISE EXCEPTION 'El voluntario fue dado de baja y no puede participar en actividades.'
            USING ERRCODE = 'P0001';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_bloquear_inscripcion_voluntario_baja ON participa;
CREATE TRIGGER trg_bloquear_inscripcion_voluntario_baja
BEFORE INSERT OR UPDATE OF estado ON participa
FOR EACH ROW
WHEN (NEW.estado IN ('Pendiente', 'Inscrito', 'Confirmado'))
EXECUTE FUNCTION fn_bloquear_inscripcion_voluntario_baja();

-- -----------------------------------------------------------------------------
-- 3. FUNCIONES AUXILIARES DE NOTIFICACIÓN
-- -----------------------------------------------------------------------------

-- Administradores activos
CREATE OR REPLACE FUNCTION fn_ids_administradores() RETURNS INT[] AS $$
    SELECT COALESCE(array_agg(u.id_usuario), '{}')
      FROM administrador a JOIN usuario u ON u.id_usuario = a.id_usuario
     WHERE u.estado = 'Activo';
$$ LANGUAGE sql STABLE;

-- Coordinadores de voluntariado activos
CREATE OR REPLACE FUNCTION fn_ids_coordinadores() RETURNS INT[] AS $$
    SELECT COALESCE(array_agg(u.id_usuario), '{}')
      FROM voluntario v JOIN usuario u ON u.id_usuario = v.id_usuario
     WHERE v.es_coordinador AND v.estado = 'Aprobado' AND u.estado = 'Activo';
$$ LANGUAGE sql STABLE;

-- Voluntarios aprobados (activos)
CREATE OR REPLACE FUNCTION fn_ids_voluntarios_aprobados() RETURNS INT[] AS $$
    SELECT COALESCE(array_agg(u.id_usuario), '{}')
      FROM voluntario v JOIN usuario u ON u.id_usuario = v.id_usuario
     WHERE v.estado = 'Aprobado' AND u.estado = 'Activo';
$$ LANGUAGE sql STABLE;

-- Beneficiarios verificados (activos)
CREATE OR REPLACE FUNCTION fn_ids_beneficiarios_verificados() RETURNS INT[] AS $$
    SELECT COALESCE(array_agg(u.id_usuario), '{}')
      FROM beneficiario b JOIN usuario u ON u.id_usuario = b.id_usuario
     WHERE b.estado = 'Verificado' AND u.estado = 'Activo';
$$ LANGUAGE sql STABLE;

-- Crea la notificación interna y, si se pide, encola el correo
-- (el backend lo envía con su cola de sprint6_notificacion).
CREATE OR REPLACE FUNCTION fn_notificar_usuarios(
    p_destinatarios INT[],
    p_tipo          VARCHAR,
    p_titulo        VARCHAR,
    p_mensaje       TEXT,
    p_entidad       VARCHAR DEFAULT NULL,
    p_id_entidad    INT     DEFAULT NULL,
    p_enviar_correo BOOLEAN DEFAULT FALSE
) RETURNS INT AS $$
DECLARE
    v_ids       INT[];
    v_remitente INT;
    v_id_envio  INT;
    v_n         INT := 0;
BEGIN
    SELECT array_agg(DISTINCT u.id_usuario) INTO v_ids
      FROM usuario u
     WHERE u.id_usuario = ANY(COALESCE(p_destinatarios, '{}')) AND u.estado = 'Activo';

    IF v_ids IS NULL THEN
        RETURN 0;
    END IF;

    INSERT INTO notificacion_usuario (id_usuario, tipo, titulo, mensaje, entidad, id_entidad)
    SELECT x, p_tipo, left(p_titulo, 180), p_mensaje, p_entidad, p_id_entidad
      FROM unnest(v_ids) AS x;
    GET DIAGNOSTICS v_n = ROW_COUNT;

    IF p_enviar_correo THEN
        SELECT MIN(a.id_usuario) INTO v_remitente FROM administrador a;
        IF v_remitente IS NOT NULL THEN
            INSERT INTO sprint6_notificacion (creado_por, asunto, mensaje, estado)
            VALUES (v_remitente, left(p_titulo, 180), p_mensaje, 'PENDIENTE')
            RETURNING id_notificacion INTO v_id_envio;

            INSERT INTO sprint6_notificacion_destinatario (id_notificacion, id_usuario, correo)
            SELECT v_id_envio, u.id_usuario, u.correo
              FROM usuario u WHERE u.id_usuario = ANY(v_ids);
        END IF;
    END IF;

    RETURN v_n;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION fn_nombre_usuario(p_id INT) RETURNS TEXT AS $$
    SELECT COALESCE((SELECT nombre || ' ' || apellido FROM usuario WHERE id_usuario = p_id), 'Usuario #' || p_id);
$$ LANGUAGE sql STABLE;

-- -----------------------------------------------------------------------------
-- 4. TRIGGERS DE NOTIFICACIÓN
-- (todos van protegidos: si algo falla al notificar, NO se pierde la operación
--  principal, solo se emite un WARNING)
-- -----------------------------------------------------------------------------

-- 4.1 Solicitud de inscripción a actividad (tabla participa)
CREATE OR REPLACE FUNCTION fn_notif_participa() RETURNS trigger AS $$
DECLARE
    v_actividad TEXT;
    v_fecha     TEXT;
    v_vol       TEXT;
BEGIN
    BEGIN
        SELECT a.nombre, to_char(a.fecha, 'DD/MM/YYYY')
          INTO v_actividad, v_fecha
          FROM actividad a WHERE a.id_actividad = NEW.id_actividad;
        v_vol := fn_nombre_usuario(NEW.id_voluntario);

        -- Nueva solicitud pendiente -> avisa a quien la revisa
        IF NEW.estado = 'Pendiente'
           AND (TG_OP = 'INSERT' OR OLD.estado IS DISTINCT FROM 'Pendiente') THEN
            PERFORM fn_notificar_usuarios(
                fn_ids_administradores() || fn_ids_coordinadores(),
                'SOLICITUD_ACTIVIDAD_PENDIENTE',
                'Solicitud de actividad pendiente',
                format('%s solicitó unirse a la actividad "%s" (%s). Revísala para aceptarla o rechazarla.',
                       v_vol, v_actividad, v_fecha),
                'participa', NEW.id_participacion, FALSE);

        -- El administrador/coordinador resolvió la solicitud -> avisa al voluntario
        ELSIF TG_OP = 'UPDATE' AND OLD.estado = 'Pendiente'
              AND NEW.estado IN ('Inscrito', 'Confirmado') THEN
            PERFORM fn_notificar_usuarios(
                ARRAY[NEW.id_voluntario],
                'SOLICITUD_ACTIVIDAD_ACEPTADA',
                'Tu solicitud a la actividad fue aceptada',
                format('Tu inscripción a la actividad "%s" (%s) fue aceptada. ¡Te esperamos!',
                       v_actividad, v_fecha),
                'participa', NEW.id_participacion, TRUE);

        ELSIF TG_OP = 'UPDATE' AND OLD.estado = 'Pendiente' AND NEW.estado = 'Rechazado' THEN
            PERFORM fn_notificar_usuarios(
                ARRAY[NEW.id_voluntario],
                'SOLICITUD_ACTIVIDAD_RECHAZADA',
                'Tu solicitud a la actividad fue rechazada',
                format('Tu solicitud para la actividad "%s" (%s) fue rechazada.%s',
                       v_actividad, v_fecha,
                       CASE WHEN NULLIF(trim(COALESCE(NEW.observaciones, '')), '') IS NOT NULL
                            THEN ' Observación: ' || NEW.observaciones ELSE '' END),
                'participa', NEW.id_participacion, TRUE);
        END IF;
    EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'fn_notif_participa: no se pudo notificar (%)', SQLERRM;
    END;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_notif_participa ON participa;
CREATE TRIGGER trg_notif_participa
AFTER INSERT OR UPDATE OF estado ON participa
FOR EACH ROW EXECUTE FUNCTION fn_notif_participa();

-- 4.2 Solicitud de voluntariado y bajas (tabla voluntario)
CREATE OR REPLACE FUNCTION fn_notif_voluntario() RETURNS trigger AS $$
DECLARE
    v_nombre TEXT;
    v_actor  TEXT;
BEGIN
    BEGIN
        v_nombre := fn_nombre_usuario(NEW.id_usuario);

        -- Nueva solicitud de voluntariado (o reenvío) -> avisa a quien la revisa
        IF NEW.estado = 'Pendiente'
           AND (TG_OP = 'INSERT' OR OLD.estado IS DISTINCT FROM 'Pendiente') THEN
            PERFORM fn_notificar_usuarios(
                fn_ids_administradores() || fn_ids_coordinadores(),
                'SOLICITUD_VOLUNTARIO_PENDIENTE',
                'Nueva solicitud de voluntariado',
                format('%s solicitó ser voluntario. Está pendiente de revisión.', v_nombre),
                'voluntario', NEW.id_usuario, FALSE);

        ELSIF TG_OP = 'UPDATE' AND NEW.estado = 'Aprobado'
              AND OLD.estado IN ('Pendiente', 'Rechazado') THEN
            PERFORM fn_notificar_usuarios(
                ARRAY[NEW.id_usuario],
                'VOLUNTARIADO_ACEPTADO',
                'Tu solicitud de voluntariado fue aceptada',
                '¡Felicidades! Ya eres voluntario aprobado y puedes inscribirte a actividades.',
                'voluntario', NEW.id_usuario, TRUE);

        ELSIF TG_OP = 'UPDATE' AND NEW.estado = 'Rechazado' AND OLD.estado = 'Pendiente' THEN
            PERFORM fn_notificar_usuarios(
                ARRAY[NEW.id_usuario],
                'VOLUNTARIADO_RECHAZADO',
                'Tu solicitud de voluntariado fue rechazada',
                'Tu solicitud de voluntariado fue rechazada.'
                    || CASE WHEN NULLIF(trim(COALESCE(NEW.motivo_rechazo, '')), '') IS NOT NULL
                            THEN ' Motivo: ' || NEW.motivo_rechazo ELSE '' END,
                'voluntario', NEW.id_usuario, TRUE);

        -- Baja: avisa al voluntario y a los administradores
        ELSIF TG_OP = 'UPDATE' AND NEW.estado = 'Baja' AND OLD.estado IS DISTINCT FROM 'Baja' THEN
            v_actor := fn_nombre_usuario(NEW.dado_baja_por);
            PERFORM fn_notificar_usuarios(
                ARRAY[NEW.id_usuario],
                'VOLUNTARIO_BAJA',
                'Has sido dado de baja como voluntario',
                'Se te dio de baja del voluntariado. Motivo: ' || COALESCE(NEW.motivo_baja, 'no especificado'),
                'voluntario', NEW.id_usuario, TRUE);
            PERFORM fn_notificar_usuarios(
                array_remove(fn_ids_administradores(), NEW.dado_baja_por),
                'VOLUNTARIO_BAJA_ADMIN',
                'Un voluntario fue dado de baja',
                format('%s dio de baja a %s. Motivo: %s', v_actor, v_nombre,
                       COALESCE(NEW.motivo_baja, 'no especificado')),
                'voluntario', NEW.id_usuario, FALSE);

        ELSIF TG_OP = 'UPDATE' AND OLD.estado = 'Baja' AND NEW.estado = 'Aprobado' THEN
            PERFORM fn_notificar_usuarios(
                ARRAY[NEW.id_usuario],
                'VOLUNTARIO_REACTIVADO',
                'Tu cuenta de voluntario fue reactivada',
                'Ya puedes volver a inscribirte a actividades.',
                'voluntario', NEW.id_usuario, TRUE);
        END IF;
    EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'fn_notif_voluntario: no se pudo notificar (%)', SQLERRM;
    END;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_notif_voluntario ON voluntario;
CREATE TRIGGER trg_notif_voluntario
AFTER INSERT OR UPDATE OF estado ON voluntario
FOR EACH ROW EXECUTE FUNCTION fn_notif_voluntario();

-- 4.3 Nueva campaña -> voluntarios aprobados y beneficiarios verificados (una sola vez por campaña)
CREATE OR REPLACE FUNCTION fn_notif_campana() RETURNS trigger AS $$
BEGIN
    BEGIN
        IF NEW.estado IN ('Planificada', 'Activa')
           AND (TG_OP = 'INSERT' OR OLD.estado NOT IN ('Planificada', 'Activa'))
           AND NOT EXISTS (SELECT 1 FROM notificacion_usuario n
                            WHERE n.tipo = 'NUEVA_CAMPANA' AND n.entidad = 'campana'
                              AND n.id_entidad = NEW.id_campana) THEN
            -- Solo perfiles a quienes interesa la convocatoria: voluntarios aprobados
            -- y beneficiarios verificados. No se notifica a donantes ni a cuentas pendientes.
            PERFORM fn_notificar_usuarios(
                array_remove(fn_ids_voluntarios_aprobados() || fn_ids_beneficiarios_verificados(),
                             NEW.id_administrador),
                'NUEVA_CAMPANA',
                'Nueva campaña: ' || NEW.nombre,
                format('Se creó la campaña "%s" que inicia el %s.', NEW.nombre,
                       to_char(NEW.fecha_inicio, 'DD/MM/YYYY')),
                'campana', NEW.id_campana, TRUE);
        END IF;
    EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'fn_notif_campana: no se pudo notificar (%)', SQLERRM;
    END;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_notif_campana ON campana;
CREATE TRIGGER trg_notif_campana
AFTER INSERT OR UPDATE OF estado ON campana
FOR EACH ROW EXECUTE FUNCTION fn_notif_campana();

-- 4.4 Nueva actividad -> voluntarios aprobados
CREATE OR REPLACE FUNCTION fn_notif_actividad() RETURNS trigger AS $$
BEGIN
    BEGIN
        IF NEW.estado = 'Planificada' THEN
            PERFORM fn_notificar_usuarios(
                array_remove(fn_ids_voluntarios_aprobados(), NEW.creado_por_usuario_id),
                'NUEVA_ACTIVIDAD',
                'Nueva actividad: ' || NEW.nombre,
                format('Hay una nueva actividad "%s" el %s en %s. Puedes solicitar inscribirte.',
                       NEW.nombre, to_char(NEW.fecha, 'DD/MM/YYYY'), NEW.lugar),
                'actividad', NEW.id_actividad, FALSE);
        END IF;
    EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'fn_notif_actividad: no se pudo notificar (%)', SQLERRM;
    END;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_notif_actividad ON actividad;
CREATE TRIGGER trg_notif_actividad
AFTER INSERT ON actividad
FOR EACH ROW EXECUTE FUNCTION fn_notif_actividad();

-- 4.5 Solicitudes de ayuda: nueva -> admin/coordinadores; resuelta -> beneficiario
CREATE OR REPLACE FUNCTION fn_notif_solicitud_ayuda() RETURNS trigger AS $$
BEGIN
    BEGIN
        IF TG_OP = 'INSERT' THEN
            PERFORM fn_notificar_usuarios(
                array_remove(fn_ids_administradores() || fn_ids_coordinadores(), NEW.creado_por),
                'NUEVA_SOLICITUD_AYUDA',
                'Nueva solicitud de ayuda',
                format('%s registró una solicitud de ayuda (%s, prioridad %s).',
                       fn_nombre_usuario(NEW.beneficiario_usuario_id), NEW.tipo_ayuda, NEW.prioridad),
                'solicitud_ayuda', NEW.id_solicitud, FALSE);
        ELSIF OLD.estado IS DISTINCT FROM NEW.estado AND NEW.estado IN ('Aprobada', 'Rechazada') THEN
            PERFORM fn_notificar_usuarios(
                ARRAY[NEW.beneficiario_usuario_id],
                CASE WHEN NEW.estado = 'Aprobada' THEN 'SOLICITUD_AYUDA_APROBADA' ELSE 'SOLICITUD_AYUDA_RECHAZADA' END,
                CASE WHEN NEW.estado = 'Aprobada' THEN 'Tu solicitud de ayuda fue aprobada'
                     ELSE 'Tu solicitud de ayuda fue rechazada' END,
                format('Tu solicitud de ayuda #%s (%s) fue %s.', NEW.id_solicitud, NEW.tipo_ayuda,
                       CASE WHEN NEW.estado = 'Aprobada' THEN 'aprobada' ELSE 'rechazada' END),
                'solicitud_ayuda', NEW.id_solicitud, TRUE);
        END IF;
    EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'fn_notif_solicitud_ayuda: no se pudo notificar (%)', SQLERRM;
    END;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_notif_solicitud_ayuda ON solicitud_ayuda;
CREATE TRIGGER trg_notif_solicitud_ayuda
AFTER INSERT OR UPDATE OF estado ON solicitud_ayuda
FOR EACH ROW EXECUTE FUNCTION fn_notif_solicitud_ayuda();

-- -----------------------------------------------------------------------------
-- 5. DAR DE BAJA / REACTIVAR VOLUNTARIOS
-- -----------------------------------------------------------------------------
-- Uso:  SELECT fn_dar_baja_voluntario(<id_voluntario>, <id_quien_lo_da>, 'motivo');
-- Solo puede ejecutarla un administrador o un coordinador aprobado.
-- Un coordinador no puede dar de baja a otro coordinador (solo el admin).
CREATE OR REPLACE FUNCTION fn_dar_baja_voluntario(
    p_id_voluntario INT,
    p_dado_por      INT,
    p_motivo        TEXT
) RETURNS INT AS $$
DECLARE
    v_vol        voluntario%ROWTYPE;
    v_es_admin   BOOLEAN;
    v_es_coord   BOOLEAN;
    v_canceladas INT := 0;
    v_horas      NUMERIC(8,2) := 0;
    v_id_baja    INT;
BEGIN
    IF p_motivo IS NULL OR length(trim(p_motivo)) < 5 THEN
        RAISE EXCEPTION 'Debes indicar el motivo de la baja (mínimo 5 caracteres).' USING ERRCODE = 'P0001';
    END IF;
    IF length(trim(p_motivo)) > 1000 THEN
        RAISE EXCEPTION 'El motivo no puede superar 1000 caracteres.' USING ERRCODE = 'P0001';
    END IF;
    IF p_id_voluntario = p_dado_por THEN
        RAISE EXCEPTION 'No puedes darte de baja a ti mismo.' USING ERRCODE = 'P0001';
    END IF;

    SELECT EXISTS (SELECT 1 FROM administrador WHERE id_usuario = p_dado_por) INTO v_es_admin;
    SELECT EXISTS (SELECT 1 FROM voluntario
                    WHERE id_usuario = p_dado_por AND es_coordinador AND estado = 'Aprobado') INTO v_es_coord;
    IF NOT (v_es_admin OR v_es_coord) THEN
        RAISE EXCEPTION 'Solo el administrador o el coordinador pueden dar de baja a un voluntario.'
            USING ERRCODE = '42501';
    END IF;

    SELECT * INTO v_vol FROM voluntario WHERE id_usuario = p_id_voluntario FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'El voluntario no existe.' USING ERRCODE = 'P0002';
    END IF;
    IF v_vol.estado = 'Baja' THEN
        RAISE EXCEPTION 'El voluntario ya está dado de baja.' USING ERRCODE = 'P0001';
    END IF;
    IF v_vol.estado <> 'Aprobado' THEN
        RAISE EXCEPTION 'Solo se puede dar de baja a voluntarios aprobados (estado actual: %).', v_vol.estado
            USING ERRCODE = 'P0001';
    END IF;
    IF v_vol.es_coordinador AND NOT v_es_admin THEN
        RAISE EXCEPTION 'Solo un administrador puede dar de baja a un coordinador.' USING ERRCODE = '42501';
    END IF;

    SELECT COALESCE(SUM(horas_acreditadas), 0) INTO v_horas
      FROM participa WHERE id_voluntario = p_id_voluntario;

    -- Cancela sus inscripciones futuras que aún no se cumplieron
    UPDATE participa p
       SET estado = 'Cancelado',
           observaciones = COALESCE(NULLIF(p.observaciones, '') || ' | ', '') || 'Cancelada por baja del voluntario'
      FROM actividad a
     WHERE a.id_actividad = p.id_actividad
       AND p.id_voluntario = p_id_voluntario
       AND p.estado IN ('Pendiente', 'Inscrito', 'Confirmado')
       AND p.asistio = FALSE
       AND a.fecha >= (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz')::date;
    GET DIAGNOSTICS v_canceladas = ROW_COUNT;

    INSERT INTO voluntario_baja
        (id_voluntario, dado_baja_por, motivo, era_coordinador, actividades_canceladas, horas_acumuladas)
    VALUES
        (p_id_voluntario, p_dado_por, trim(p_motivo), v_vol.es_coordinador, v_canceladas, v_horas)
    RETURNING id_baja INTO v_id_baja;

    -- Al cambiar el estado se disparan: historial + notificaciones (voluntario y admins)
    UPDATE voluntario
       SET estado        = 'Baja',
           es_coordinador = FALSE,
           fecha_baja    = (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz'),
           motivo_baja   = trim(p_motivo),
           dado_baja_por = p_dado_por
     WHERE id_usuario = p_id_voluntario;

    RETURN v_id_baja;
END;
$$ LANGUAGE plpgsql;

-- Uso:  SELECT fn_reactivar_voluntario(<id_voluntario>, <id_quien_lo_hace>);
CREATE OR REPLACE FUNCTION fn_reactivar_voluntario(
    p_id_voluntario INT,
    p_reactivado_por INT
) RETURNS VOID AS $$
BEGIN
    IF NOT (EXISTS (SELECT 1 FROM administrador WHERE id_usuario = p_reactivado_por)
            OR EXISTS (SELECT 1 FROM voluntario
                        WHERE id_usuario = p_reactivado_por AND es_coordinador AND estado = 'Aprobado')) THEN
        RAISE EXCEPTION 'Solo el administrador o el coordinador pueden reactivar voluntarios.' USING ERRCODE = '42501';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM voluntario WHERE id_usuario = p_id_voluntario AND estado = 'Baja') THEN
        RAISE EXCEPTION 'El voluntario no está dado de baja.' USING ERRCODE = 'P0001';
    END IF;

    UPDATE voluntario
       SET estado = 'Aprobado', fecha_baja = NULL, motivo_baja = NULL, dado_baja_por = NULL,
           revisado_por = CASE WHEN p_reactivado_por <> p_id_voluntario THEN p_reactivado_por ELSE revisado_por END,
           fecha_revision = (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz')
     WHERE id_usuario = p_id_voluntario;

    UPDATE voluntario_baja
       SET reactivado_en = (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz'),
           reactivado_por = p_reactivado_por
     WHERE id_baja = (SELECT MAX(id_baja) FROM voluntario_baja
                       WHERE id_voluntario = p_id_voluntario AND reactivado_en IS NULL);
END;
$$ LANGUAGE plpgsql;

-- -----------------------------------------------------------------------------
-- 6. REPORTES
-- -----------------------------------------------------------------------------

-- 6.1 Voluntarios dados de baja (con filtros opcionales)
--   SELECT * FROM fn_reporte_voluntarios_baja('2026-01-01','2026-12-31');
CREATE OR REPLACE FUNCTION fn_reporte_voluntarios_baja(
    p_desde      DATE DEFAULT NULL,
    p_hasta      DATE DEFAULT NULL,
    p_dado_por   INT  DEFAULT NULL,
    p_busqueda   TEXT DEFAULT NULL,
    p_solo_vigentes BOOLEAN DEFAULT FALSE   -- TRUE: oculta los ya reactivados
) RETURNS TABLE (
    id_baja                INT,
    id_voluntario          INT,
    voluntario             TEXT,
    correo                 VARCHAR,
    era_coordinador        BOOLEAN,
    motivo                 TEXT,
    fecha_baja             TIMESTAMP,
    dado_baja_por          INT,
    dado_por_nombre        TEXT,
    actividades_canceladas INT,
    horas_acumuladas       NUMERIC,
    reactivado_en          TIMESTAMP
) AS $$
    SELECT b.id_baja, b.id_voluntario,
           (u.nombre || ' ' || u.apellido)::TEXT, u.correo,
           b.era_coordinador, b.motivo, b.fecha_baja,
           b.dado_baja_por,
           CASE WHEN b.dado_baja_por IS NULL THEN NULL
                ELSE (SELECT (x.nombre || ' ' || x.apellido) FROM usuario x WHERE x.id_usuario = b.dado_baja_por) END,
           b.actividades_canceladas, b.horas_acumuladas, b.reactivado_en
      FROM voluntario_baja b
      JOIN usuario u ON u.id_usuario = b.id_voluntario
     WHERE (p_desde IS NULL OR b.fecha_baja::date >= p_desde)
       AND (p_hasta IS NULL OR b.fecha_baja::date <= p_hasta)
       AND (p_dado_por IS NULL OR b.dado_baja_por = p_dado_por)
       AND (NOT p_solo_vigentes OR b.reactivado_en IS NULL)
       AND (p_busqueda IS NULL OR p_busqueda = ''
            OR (u.nombre || ' ' || u.apellido || ' ' || u.correo) ILIKE '%' || p_busqueda || '%')
     ORDER BY b.fecha_baja DESC;
$$ LANGUAGE sql STABLE;

-- 6.2 Ranking de donantes. Con p_solo_voluntarios = TRUE muestra qué voluntario
--     hizo más donaciones (como donante). Excluye donaciones ANULADAS y anónimas.
--   SELECT * FROM fn_ranking_donantes('2026-01-01','2026-12-31', TRUE, NULL, NULL, 10);
CREATE OR REPLACE FUNCTION fn_ranking_donantes(
    p_desde           DATE    DEFAULT NULL,
    p_hasta           DATE    DEFAULT NULL,
    p_solo_voluntarios BOOLEAN DEFAULT TRUE,
    p_campana         INT     DEFAULT NULL,
    p_tipo_donacion   VARCHAR DEFAULT NULL,   -- ALIMENTO | MATERIAL | ECONOMICO
    p_limite          INT     DEFAULT 10
) RETURNS TABLE (
    posicion              BIGINT,
    id_usuario            INT,
    donante               TEXT,
    es_voluntario         BOOLEAN,
    total_donaciones      BIGINT,
    donaciones_alimento   BIGINT,
    donaciones_material   BIGINT,
    donaciones_economicas BIGINT,
    total_economico       NUMERIC,
    ultima_donacion       TIMESTAMP,
    donaciones_gestionadas_como_voluntario BIGINT
) AS $$
    WITH base AS (
        SELECT d.donante_usuario_id AS uid,
               COUNT(*)                                                     AS total,
               COUNT(*) FILTER (WHERE d.tipo_donacion = 'ALIMENTO')         AS n_ali,
               COUNT(*) FILTER (WHERE d.tipo_donacion = 'MATERIAL')         AS n_mat,
               COUNT(*) FILTER (WHERE d.tipo_donacion = 'ECONOMICO')        AS n_eco,
               COALESCE(SUM(d.cantidad) FILTER (WHERE d.tipo_donacion = 'ECONOMICO'), 0) AS monto,
               MAX(d.fecha_donacion)                                        AS ultima
          FROM donacion d
         WHERE d.estado <> 'ANULADA'
           AND d.donante_usuario_id IS NOT NULL
           AND COALESCE(d.es_anonima, FALSE) = FALSE
           AND (p_desde IS NULL OR d.fecha_donacion::date >= p_desde)
           AND (p_hasta IS NULL OR d.fecha_donacion::date <= p_hasta)
           AND (p_campana IS NULL OR d.campana_id = p_campana)
           AND (p_tipo_donacion IS NULL OR d.tipo_donacion = upper(p_tipo_donacion))
         GROUP BY d.donante_usuario_id
    )
    SELECT ROW_NUMBER() OVER (ORDER BY b.total DESC, b.monto DESC, u.nombre)::BIGINT,
           u.id_usuario,
           (u.nombre || ' ' || u.apellido)::TEXT,
           (v.id_usuario IS NOT NULL),
           b.total, b.n_ali, b.n_mat, b.n_eco, b.monto, b.ultima,
           (SELECT COUNT(*) FROM donacion g
             WHERE g.voluntario_usuario_id = u.id_usuario AND g.estado <> 'ANULADA')
      FROM base b
      JOIN usuario u ON u.id_usuario = b.uid
      LEFT JOIN voluntario v ON v.id_usuario = u.id_usuario AND v.estado IN ('Aprobado', 'Baja')
     WHERE NOT p_solo_voluntarios OR v.id_usuario IS NOT NULL
     ORDER BY 1
     LIMIT GREATEST(COALESCE(p_limite, 10), 1);
$$ LANGUAGE sql STABLE;


-- 6.3 Ranking de voluntarios por donaciones GESTIONADAS.
-- Se diferencia del ranking de donantes: usa donacion.voluntario_usuario_id,
-- no donacion.donante_usuario_id.
CREATE OR REPLACE FUNCTION fn_ranking_voluntarios_donaciones_gestionadas(
    p_desde DATE DEFAULT NULL,
    p_hasta DATE DEFAULT NULL,
    p_campana INT DEFAULT NULL,
    p_tipo_donacion VARCHAR DEFAULT NULL,
    p_limite INT DEFAULT 10
) RETURNS TABLE (
    posicion BIGINT,
    id_voluntario INT,
    voluntario TEXT,
    total_donaciones_gestionadas BIGINT,
    donaciones_alimento BIGINT,
    donaciones_material BIGINT,
    donaciones_economicas BIGINT,
    total_economico NUMERIC,
    ultima_gestion TIMESTAMP
) AS $$
    WITH base AS (
        SELECT d.voluntario_usuario_id AS uid,
               COUNT(*) AS total,
               COUNT(*) FILTER (WHERE d.tipo_donacion = 'ALIMENTO') AS n_ali,
               COUNT(*) FILTER (WHERE d.tipo_donacion = 'MATERIAL') AS n_mat,
               COUNT(*) FILTER (WHERE d.tipo_donacion = 'ECONOMICO') AS n_eco,
               COALESCE(SUM(d.cantidad) FILTER (WHERE d.tipo_donacion = 'ECONOMICO'), 0) AS monto,
               MAX(d.fecha_donacion) AS ultima
          FROM donacion d
         WHERE d.voluntario_usuario_id IS NOT NULL
           AND d.estado <> 'ANULADA'
           AND (p_desde IS NULL OR d.fecha_donacion::date >= p_desde)
           AND (p_hasta IS NULL OR d.fecha_donacion::date <= p_hasta)
           AND (p_campana IS NULL OR d.campana_id = p_campana)
           AND (p_tipo_donacion IS NULL OR d.tipo_donacion = upper(p_tipo_donacion))
         GROUP BY d.voluntario_usuario_id
    )
    SELECT ROW_NUMBER() OVER (ORDER BY b.total DESC, b.monto DESC, u.nombre)::BIGINT,
           u.id_usuario,
           (u.nombre || ' ' || u.apellido)::TEXT,
           b.total, b.n_ali, b.n_mat, b.n_eco, b.monto, b.ultima
      FROM base b
      JOIN usuario u ON u.id_usuario = b.uid
      JOIN voluntario v ON v.id_usuario = u.id_usuario
     WHERE v.estado IN ('Aprobado', 'Baja')
     ORDER BY 1
     LIMIT GREATEST(COALESCE(p_limite, 10), 1);
$$ LANGUAGE sql STABLE;

COMMIT;
