-- Actualiza bases existentes al esquema de entregas, voluntariado y notificaciones.
BEGIN;

CREATE TABLE IF NOT EXISTS entrega_donacion (
    id_entrega SERIAL PRIMARY KEY,
    fecha_entrega TIMESTAMP NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz'),
    lugar_entrega VARCHAR(180) NOT NULL,
    responsable_usuario_id INT NOT NULL REFERENCES administrador(id_usuario) ON DELETE RESTRICT,
    observaciones TEXT,
    estado VARCHAR(12) NOT NULL DEFAULT 'REGISTRADA'
        CHECK (estado IN ('REGISTRADA','ANULADA'))
);

-- Compatibilidad con bases creadas antes de habilitar las entregas físicas.
ALTER TABLE inventario_destino
    ADD COLUMN IF NOT EXISTS id_asignacion INT
        REFERENCES asignacion_donacion(id_asignacion) ON DELETE RESTRICT;
ALTER TABLE inventario_destino
    ADD COLUMN IF NOT EXISTS id_entrega INT
        REFERENCES entrega_donacion(id_entrega) ON DELETE RESTRICT;
ALTER TABLE inventario_destino
    DROP CONSTRAINT IF EXISTS chk_inventario_destino_unico;
ALTER TABLE inventario_destino
    ADD CONSTRAINT chk_inventario_destino_unico CHECK (
      (campana_id IS NOT NULL AND solicitud_ayuda_id IS NULL
       AND id_asignacion IS NULL AND id_entrega IS NULL) OR
      (campana_id IS NULL AND solicitud_ayuda_id IS NOT NULL
       AND id_asignacion IS NULL AND id_entrega IS NULL) OR
      (campana_id IS NULL AND solicitud_ayuda_id IS NULL
       AND id_asignacion IS NOT NULL AND id_entrega IS NOT NULL)
    );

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

DROP TRIGGER IF EXISTS trg_controlar_salida_inventario ON inventario_destino;
CREATE TRIGGER trg_controlar_salida_inventario
BEFORE INSERT OR UPDATE OR DELETE ON inventario_destino
FOR EACH ROW EXECUTE FUNCTION fn_controlar_salida_inventario();

CREATE INDEX IF NOT EXISTS idx_inventario_destino_asignacion ON inventario_destino(id_asignacion) WHERE id_asignacion IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_inventario_destino_entrega ON inventario_destino(id_entrega) WHERE id_entrega IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_entrega_donacion_fecha ON entrega_donacion(fecha_entrega DESC);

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

DROP TRIGGER IF EXISTS trg_recepcion_a_inventario ON donacion_recepciones;
CREATE TRIGGER trg_recepcion_a_inventario
AFTER INSERT ON donacion_recepciones
FOR EACH ROW EXECUTE FUNCTION fn_ingresar_donacion_a_inventario();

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

DROP TRIGGER IF EXISTS trg_promover_voluntario_por_asistencia ON participa;
CREATE TRIGGER trg_promover_voluntario_por_asistencia
AFTER INSERT OR UPDATE OF asistio, estado ON participa
FOR EACH ROW EXECUTE FUNCTION fn_promover_voluntario_por_asistencia();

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
            NEW.revisado_por,
            CASE WHEN NEW.estado = 'Rechazado' THEN NEW.motivo_rechazo ELSE NULL END
        );
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_historial_voluntario_estado ON voluntario;
CREATE TRIGGER trg_historial_voluntario_estado
AFTER UPDATE OF estado ON voluntario
FOR EACH ROW
EXECUTE FUNCTION registrar_historial_voluntario_estado();

CREATE TABLE IF NOT EXISTS sprint6_notificacion (
  id_notificacion SERIAL PRIMARY KEY,
  creado_por INT NOT NULL REFERENCES usuario(id_usuario) ON DELETE RESTRICT,
  asunto VARCHAR(180) NOT NULL,
  mensaje TEXT NOT NULL,
  programada_para TIMESTAMPTZ,
  estado VARCHAR(15) NOT NULL DEFAULT 'PENDIENTE' CHECK (estado IN ('PENDIENTE','PROGRAMADA','ENVIADA')),
  creada_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  fecha_envio TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS sprint6_notificacion_destinatario (
  id_destinatario SERIAL PRIMARY KEY,
  id_notificacion INT NOT NULL REFERENCES sprint6_notificacion(id_notificacion) ON DELETE CASCADE,
  id_usuario INT NOT NULL REFERENCES usuario(id_usuario) ON DELETE RESTRICT,
  correo VARCHAR(150) NOT NULL,
  estado VARCHAR(12) NOT NULL DEFAULT 'PENDIENTE' CHECK (estado IN ('PENDIENTE','ENVIADA')),
  intentos INT NOT NULL DEFAULT 0,
  error TEXT,
  fecha_envio TIMESTAMPTZ,
  UNIQUE(id_notificacion,id_usuario)
);
CREATE TABLE IF NOT EXISTS sprint6_auditoria (
  id_auditoria BIGSERIAL PRIMARY KEY,
  id_usuario INT REFERENCES usuario(id_usuario) ON DELETE SET NULL,
  accion VARCHAR(80) NOT NULL,
  entidad VARCHAR(80) NOT NULL,
  detalle JSONB NOT NULL DEFAULT '{}'::jsonb,
  fecha TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sprint6_notificacion_estado ON sprint6_notificacion(estado,programada_para);
CREATE INDEX IF NOT EXISTS idx_sprint6_destinatario_notificacion ON sprint6_notificacion_destinatario(id_notificacion,estado);
CREATE INDEX IF NOT EXISTS idx_sprint6_auditoria_fecha ON sprint6_auditoria(fecha DESC);

COMMIT;
