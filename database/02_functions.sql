-- =========================================================
-- 02_functions.sql
-- Funciones de negocio, triggers, notificaciones y reportes
-- =========================================================

-- =========================================================
-- 1. AUDITORÍA Y CONTROL DE INVENTARIO (MÓDULO 2)
-- =========================================================

CREATE OR REPLACE FUNCTION fn_auditoria_donacion_inmutable() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'auditoria_donacion es de solo inserción (no se permite %)', TG_OP;
END;
$$ LANGUAGE plpgsql;

-- Las salidas futuras se descuentan del inventario dentro de la misma
-- transacción. No se consulta ni modifica ninguna tabla de Campañas/Ayudas.
CREATE OR REPLACE FUNCTION fn_controlar_salida_inventario() RETURNS trigger AS $$
DECLARE
  v_donacion INT;
  v_disponible NUMERIC(14,2);
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'No se eliminan salidas de inventario; use el estado ANULADA para conservar la trazabilidad.';
  END IF;
  -- Una salida que nace anulada no descuenta existencias.
  IF TG_OP = 'INSERT' AND NEW.estado = 'ANULADA' THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.id_inventario <> OLD.id_inventario OR NEW.id_donacion <> OLD.id_donacion
       OR NEW.cantidad <> OLD.cantidad OR NEW.campana_id IS DISTINCT FROM OLD.campana_id
       OR NEW.solicitud_ayuda_id IS DISTINCT FROM OLD.solicitud_ayuda_id
       OR NEW.id_asignacion IS DISTINCT FROM OLD.id_asignacion
       OR NEW.id_entrega IS DISTINCT FROM OLD.id_entrega THEN
      RAISE EXCEPTION 'No se puede cambiar el origen, cantidad o destino de una salida; anule y registre una nueva.';
    END IF;
    IF OLD.estado = NEW.estado THEN RETURN NEW; END IF;
    IF OLD.estado = 'REGISTRADA' AND NEW.estado = 'ANULADA' THEN
      UPDATE inventario
         SET cantidad_disponible = cantidad_disponible + OLD.cantidad,
             estado = 'DISPONIBLE'
       WHERE id_inventario = OLD.id_inventario;
      RETURN NEW;
    ELSIF OLD.estado = 'ANULADA' AND NEW.estado = 'REGISTRADA' THEN
      SELECT id_donacion, cantidad_disponible INTO v_donacion, v_disponible
        FROM inventario WHERE id_inventario = NEW.id_inventario FOR UPDATE;
      IF v_donacion IS DISTINCT FROM NEW.id_donacion OR v_disponible < NEW.cantidad THEN
        RAISE EXCEPTION 'No existe saldo suficiente para reactivar esta salida.';
      END IF;
      UPDATE inventario SET cantidad_disponible = cantidad_disponible - NEW.cantidad,
        estado = CASE WHEN cantidad_disponible - NEW.cantidad = 0 THEN 'AGOTADO' ELSE 'DISPONIBLE' END
        WHERE id_inventario = NEW.id_inventario;
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'Transición de estado de salida no permitida.';
  END IF;

  SELECT id_donacion, cantidad_disponible INTO v_donacion, v_disponible
    FROM inventario WHERE id_inventario = NEW.id_inventario FOR UPDATE;
  IF v_donacion IS NULL OR v_donacion <> NEW.id_donacion THEN
    RAISE EXCEPTION 'La partida de inventario no corresponde a la donación indicada.';
  END IF;
  IF v_disponible < NEW.cantidad THEN
    RAISE EXCEPTION 'La cantidad solicitada supera el inventario disponible.';
  END IF;
  UPDATE inventario SET cantidad_disponible = cantidad_disponible - NEW.cantidad,
    estado = CASE WHEN cantidad_disponible - NEW.cantidad = 0 THEN 'AGOTADO' ELSE 'DISPONIBLE' END
    WHERE id_inventario = NEW.id_inventario;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Cada recepción física aceptada de bienes crea automáticamente una partida
-- en el inventario general. El dinero no genera existencias físicas.
CREATE OR REPLACE FUNCTION fn_ingresar_donacion_a_inventario() RETURNS trigger AS $$
DECLARE
  v_tipo VARCHAR(10);
  v_nombre VARCHAR(120);
  v_unidad INT;
BEGIN
  IF NEW.tipo_recepcion <> 'BIEN' OR NEW.cantidad_aceptada <= 0 OR NEW.estado = 'RECHAZADA' THEN
    RETURN NEW;
  END IF;
  SELECT d.tipo_donacion,
         COALESCE(da.nombre_producto, dm.nombre_material),
         COALESCE(da.unidad_medida_id, dm.unidad_medida_id)
    INTO v_tipo, v_nombre, v_unidad
    FROM donacion d
    LEFT JOIN detalle_alimento da ON da.id_donacion = d.id_donacion
    LEFT JOIN detalle_material dm ON dm.id_donacion = d.id_donacion
   WHERE d.id_donacion = NEW.donacion_id;
  IF v_tipo IN ('ALIMENTO','MATERIAL') THEN
    INSERT INTO inventario
      (id_donacion,id_recepcion,tipo_item,nombre_item,cantidad_ingresada,cantidad_disponible,unidad_medida_id)
    VALUES
      (NEW.donacion_id,NEW.id_recepcion,v_tipo,v_nombre,NEW.cantidad_aceptada,NEW.cantidad_aceptada,v_unidad);
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- =========================================================
-- 2. ACTIVIDADES Y VOLUNTARIOS (MÓDULOS 3 Y 4)
-- =========================================================

-- Control de cupo máximo de voluntarios por actividad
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

-- Conversión y aprobación automática de voluntario al completar actividad
CREATE OR REPLACE FUNCTION fn_promover_voluntario_por_asistencia() RETURNS trigger AS $$
DECLARE
    v_existe_voluntario BOOLEAN;
BEGIN
    IF (NEW.asistio = TRUE OR NEW.estado = 'Asistio') THEN
        SELECT EXISTS(SELECT 1 FROM voluntario WHERE id_usuario = NEW.id_voluntario) INTO v_existe_voluntario;

        IF NOT v_existe_voluntario THEN
            INSERT INTO voluntario (id_usuario, habilidades, disponibilidad, estado, revisado_por, fecha_revision)
            VALUES (
                NEW.id_voluntario,
                ARRAY['Participación en actividades'],
                'Fines de semana y convocatorias',
                'Aprobado',
                -- evita violar chk_voluntario_no_autoaprobacion
                NULLIF(NEW.marcado_por_usuario_id, NEW.id_voluntario),
                (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz')
            );
        ELSE
            UPDATE voluntario
               SET estado = 'Aprobado',
                   revisado_por = COALESCE(revisado_por, NULLIF(NEW.marcado_por_usuario_id, NEW.id_voluntario)),
                   fecha_revision = COALESCE(fecha_revision, (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz'))
             WHERE id_usuario = NEW.id_voluntario
               AND estado = 'Pendiente';
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Historial de cambios de estado del voluntario (incluye Baja)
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

-- =========================================================
-- 3. FUNCIONES AUXILIARES DE NOTIFICACIÓN (MÓDULO 6)
-- =========================================================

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

-- =========================================================
-- 4. FUNCIONES DE TRIGGER DE NOTIFICACIÓN (MÓDULO 6)
-- =========================================================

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

        IF NEW.estado = 'Pendiente'
           AND (TG_OP = 'INSERT' OR OLD.estado IS DISTINCT FROM 'Pendiente') THEN
            PERFORM fn_notificar_usuarios(
                fn_ids_administradores() || fn_ids_coordinadores(),
                'SOLICITUD_ACTIVIDAD_PENDIENTE',
                'Solicitud de actividad pendiente',
                format('%s solicitó unirse a la actividad "%s" (%s). Revísala para aceptarla o rechazarla.',
                       v_vol, v_actividad, v_fecha),
                'participa', NEW.id_participacion, FALSE);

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

-- 4.2 Solicitud de voluntariado y bajas (tabla voluntario)
CREATE OR REPLACE FUNCTION fn_notif_voluntario() RETURNS trigger AS $$
DECLARE
    v_nombre TEXT;
    v_actor  TEXT;
BEGIN
    BEGIN
        v_nombre := fn_nombre_usuario(NEW.id_usuario);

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

-- 4.3 Nueva campaña -> voluntarios aprobados y beneficiarios verificados
CREATE OR REPLACE FUNCTION fn_notif_campana() RETURNS trigger AS $$
BEGIN
    BEGIN
        IF NEW.estado IN ('Planificada', 'Activa')
           AND (TG_OP = 'INSERT' OR OLD.estado NOT IN ('Planificada', 'Activa'))
           AND NOT EXISTS (SELECT 1 FROM notificacion_usuario n
                            WHERE n.tipo = 'NUEVA_CAMPANA' AND n.entidad = 'campana'
                              AND n.id_entidad = NEW.id_campana) THEN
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

-- =========================================================
-- 5. DAR DE BAJA / REACTIVAR VOLUNTARIOS
-- =========================================================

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

    UPDATE voluntario
       SET estado         = 'Baja',
           es_coordinador = FALSE,
           fecha_baja     = (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz'),
           motivo_baja    = trim(p_motivo),
           dado_baja_por  = p_dado_por
     WHERE id_usuario = p_id_voluntario;

    RETURN v_id_baja;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION fn_reactivar_voluntario(
    p_id_voluntario  INT,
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

-- =========================================================
-- 6. REPORTES (MÓDULO 6)
-- =========================================================

-- 6.1 Voluntarios dados de baja
CREATE OR REPLACE FUNCTION fn_reporte_voluntarios_baja(
    p_desde         DATE DEFAULT NULL,
    p_hasta         DATE DEFAULT NULL,
    p_dado_por      INT  DEFAULT NULL,
    p_busqueda      TEXT DEFAULT NULL,
    p_solo_vigentes BOOLEAN DEFAULT FALSE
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

-- 6.2 Ranking de donantes
CREATE OR REPLACE FUNCTION fn_ranking_donantes(
    p_desde            DATE    DEFAULT NULL,
    p_hasta            DATE    DEFAULT NULL,
    p_solo_voluntarios BOOLEAN DEFAULT TRUE,
    p_campana          INT     DEFAULT NULL,
    p_tipo_donacion    VARCHAR DEFAULT NULL,
    p_limite           INT     DEFAULT 10
) RETURNS TABLE (
    posicion                              BIGINT,
    id_usuario                            INT,
    donante                               TEXT,
    es_voluntario                         BOOLEAN,
    total_donaciones                      BIGINT,
    donaciones_alimento                   BIGINT,
    donaciones_material                   BIGINT,
    donaciones_economicas                 BIGINT,
    total_economico                       NUMERIC,
    ultima_donacion                       TIMESTAMP,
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

-- 6.3 Ranking de voluntarios por donaciones gestionadas
CREATE OR REPLACE FUNCTION fn_ranking_voluntarios_donaciones_gestionadas(
    p_desde         DATE DEFAULT NULL,
    p_hasta         DATE DEFAULT NULL,
    p_campana       INT DEFAULT NULL,
    p_tipo_donacion VARCHAR DEFAULT NULL,
    p_limite        INT DEFAULT 10
) RETURNS TABLE (
    posicion                    BIGINT,
    id_voluntario               INT,
    voluntario                  TEXT,
    total_donaciones_gestionadas BIGINT,
    donaciones_alimento         BIGINT,
    donaciones_material         BIGINT,
    donaciones_economicas       BIGINT,
    total_economico             NUMERIC,
    ultima_gestion              TIMESTAMP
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
