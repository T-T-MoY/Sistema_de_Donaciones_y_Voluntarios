-- PostgreSQL schema and migrations, consolidated for fresh installations.
SET TIME ZONE 'America/La_Paz';

-- Core system schema.

-- =========================================================
-- MÓDULO: GESTIÓN DE USUARIOS (bd_donaciones_voluntariado)
-- Herencia 1:1 con especialización solapada: un usuario puede
-- ser donante, voluntario y/o beneficiario a la vez.
-- =========================================================

-- 1. USUARIO (cuenta)
CREATE TABLE usuario (
    id_usuario     SERIAL PRIMARY KEY,
    nombre         VARCHAR(100) NOT NULL,
    apellido       VARCHAR(100) NOT NULL,
    correo         VARCHAR(150) NOT NULL UNIQUE,
    telefono       VARCHAR(20),
    password       VARCHAR(255) NOT NULL,
    foto_url       VARCHAR(500),
    estado         VARCHAR(20) NOT NULL DEFAULT 'Activo'
                   CHECK (estado IN ('Activo','Inactivo','Eliminado')),
    fecha_registro TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 2. ADMINISTRADOR
CREATE TABLE administrador (
    id_usuario INT PRIMARY KEY,
    CONSTRAINT fk_admin_usuario FOREIGN KEY (id_usuario)
        REFERENCES usuario(id_usuario) ON DELETE CASCADE
);

-- 3. DONANTE (se crea automáticamente al registrarse)
CREATE TABLE donante (
    id_usuario   INT PRIMARY KEY,
    direccion    VARCHAR(255),
    ubi_latitud  DECIMAL(10,8),
    ubi_longitud DECIMAL(11,8),
    CONSTRAINT fk_donante_usuario FOREIGN KEY (id_usuario)
        REFERENCES usuario(id_usuario) ON DELETE CASCADE,
    CONSTRAINT chk_coordenadas_validas CHECK (
        (ubi_latitud  IS NULL OR ubi_latitud  BETWEEN -90 AND 90) AND
        (ubi_longitud IS NULL OR ubi_longitud BETWEEN -180 AND 180))
);

-- 4. VOLUNTARIO (la solicitud la aprueba el coordinador)
CREATE TABLE voluntario (
    id_usuario     INT PRIMARY KEY,
    habilidades    TEXT[] NOT NULL DEFAULT '{}',
    disponibilidad VARCHAR(100) NOT NULL,
    fecha_registro TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    es_coordinador BOOLEAN NOT NULL DEFAULT FALSE,
    estado         VARCHAR(20) NOT NULL DEFAULT 'Pendiente'
                   CHECK (estado IN ('Pendiente','Aprobado','Rechazado')),
    revisado_por   INT,            -- coordinador que aprobó/rechazó
    fecha_revision TIMESTAMP,
    motivo_rechazo TEXT,
    CONSTRAINT fk_voluntario_usuario FOREIGN KEY (id_usuario)
        REFERENCES usuario(id_usuario) ON DELETE CASCADE,
    CONSTRAINT fk_voluntario_revisor FOREIGN KEY (revisado_por)
        REFERENCES usuario(id_usuario) ON DELETE SET NULL,
    -- solo un voluntario aprobado puede ser coordinador
    CONSTRAINT chk_coordinador_aprobado
        CHECK (NOT es_coordinador OR estado = 'Aprobado'),
    -- nadie aprueba su propia solicitud
    CONSTRAINT chk_voluntario_no_autoaprobacion
        CHECK (revisado_por IS NULL OR revisado_por <> id_usuario)
);

-- 5. BENEFICIARIO (la solicitud la verifica el administrador)
CREATE TABLE beneficiario (
    id_usuario        INT PRIMARY KEY,
    tipo_beneficiario VARCHAR(30) NOT NULL
                      CHECK (tipo_beneficiario IN ('Persona','Familia','Institucion')),
    documento         VARCHAR(30) NOT NULL UNIQUE,  -- CI, NIT o Personería Jurídica
    direccion         VARCHAR(255) NOT NULL,
    necesidad         VARCHAR(150) NOT NULL,
    descripcion       TEXT,
    estado            VARCHAR(20) NOT NULL DEFAULT 'Pendiente'
                      CHECK (estado IN ('Pendiente','Verificado','Rechazado')),
    revisado_por      INT,           -- admin que verificó/rechazó
    fecha_revision    TIMESTAMP,
    motivo_rechazo    TEXT,
    CONSTRAINT fk_beneficiario_usuario FOREIGN KEY (id_usuario)
        REFERENCES usuario(id_usuario) ON DELETE CASCADE,
    CONSTRAINT fk_beneficiario_revisor FOREIGN KEY (revisado_por)
        REFERENCES usuario(id_usuario) ON DELETE SET NULL,
    -- nadie verifica su propia solicitud
    CONSTRAINT chk_beneficiario_no_autoaprobacion
        CHECK (revisado_por IS NULL OR revisado_por <> id_usuario)
);

-- =========================================================
-- ÍNDICES
-- =========================================================
CREATE INDEX idx_usuario_estado         ON usuario(estado);
CREATE INDEX idx_voluntario_estado      ON voluntario(estado);
CREATE INDEX idx_beneficiario_documento ON beneficiario(documento);
CREATE INDEX idx_beneficiario_estado    ON beneficiario(estado);
-- (no hace falta índice en correo: UNIQUE ya lo crea)

-- =========================================================
-- MÓDULO 2: GESTIÓN DE DONACIONES
-- =========================================================

-- 1. CATÁLOGOS
CREATE TABLE IF NOT EXISTS unidad_medida (
    id_unidad         SERIAL PRIMARY KEY,
    codigo            VARCHAR(10)  NOT NULL UNIQUE,
    nombre            VARCHAR(50)  NOT NULL,
    permite_decimales BOOLEAN      NOT NULL DEFAULT FALSE,
    activa            BOOLEAN      NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS donacion_categoria (
    id_categoria SERIAL PRIMARY KEY,
    nombre       VARCHAR(80) NOT NULL,
    tipo         VARCHAR(10) NOT NULL CHECK (tipo IN ('ALIMENTO', 'MATERIAL')),
    activa       BOOLEAN     NOT NULL DEFAULT TRUE,
    CONSTRAINT uq_donacion_categoria UNIQUE (tipo, nombre)
);

-- 2. SECUENCIAS DE NUMERACIÓN
CREATE SEQUENCE IF NOT EXISTS donacion_codigo_seq;
CREATE SEQUENCE IF NOT EXISTS comprobante_donacion_seq;

-- 3. DONACIÓN (tabla principal)
CREATE TABLE IF NOT EXISTS donacion (
    id_donacion               SERIAL PRIMARY KEY,
    codigo                    VARCHAR(20)   NOT NULL UNIQUE,
    donante_usuario_id        INT           NOT NULL,
    registrado_por_usuario_id INT           NOT NULL,
    voluntario_usuario_id     INT,
    tipo_donacion             VARCHAR(10)   NOT NULL
                              CHECK (tipo_donacion IN ('ALIMENTO', 'MATERIAL', 'ECONOMICO')),
    modalidad                 VARCHAR(10)   NOT NULL DEFAULT 'ONLINE'
                              CHECK (modalidad IN ('ONLINE', 'PRESENCIAL')),
    cantidad                  NUMERIC(14,2) NOT NULL CHECK (cantidad > 0),
    cantidad_recibida         NUMERIC(14,2) NOT NULL DEFAULT 0,
    descripcion               TEXT,
    fecha_donacion            TIMESTAMP     NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz'),
    campana_id                INT,
    estado                    VARCHAR(20)   NOT NULL DEFAULT 'REGISTRADA'
                              CHECK (estado IN ('REGISTRADA', 'ASIGNADA_PARCIAL', 'ASIGNADA_TOTAL', 'ANULADA')),
    motivo_anulacion          TEXT,
    fecha_anulacion           TIMESTAMP,
    anulada_por_usuario_id    INT,
    version                   INT           NOT NULL DEFAULT 1,
    fecha_actualizacion       TIMESTAMP     NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz'),
    CONSTRAINT fk_donacion_donante
        FOREIGN KEY (donante_usuario_id) REFERENCES donante(id_usuario) ON DELETE RESTRICT,
    CONSTRAINT fk_donacion_registrado_por
        FOREIGN KEY (registrado_por_usuario_id) REFERENCES usuario(id_usuario) ON DELETE RESTRICT,
    CONSTRAINT fk_donacion_voluntario
        FOREIGN KEY (voluntario_usuario_id) REFERENCES voluntario(id_usuario) ON DELETE RESTRICT,
    CONSTRAINT fk_donacion_anulada_por
        FOREIGN KEY (anulada_por_usuario_id) REFERENCES usuario(id_usuario) ON DELETE RESTRICT,
    CONSTRAINT chk_donacion_anulacion
        CHECK (estado <> 'ANULADA'
               OR (motivo_anulacion IS NOT NULL AND anulada_por_usuario_id IS NOT NULL AND fecha_anulacion IS NOT NULL)),
    CONSTRAINT chk_donacion_voluntario_presencial
        CHECK (voluntario_usuario_id IS NULL OR modalidad = 'PRESENCIAL'),
    CONSTRAINT chk_donacion_recibida_no_negativa
        CHECK (cantidad_recibida >= 0),
    CONSTRAINT chk_donacion_recibida_no_supera_compromiso
        CHECK (cantidad_recibida <= cantidad)
);

-- 4. DETALLES POR TIPO (1:1 con donacion)
CREATE TABLE IF NOT EXISTS detalle_alimento (
    id_donacion       INT PRIMARY KEY,
    categoria_id      INT          NOT NULL,
    nombre_producto   VARCHAR(120),
    unidad_medida_id  INT          NOT NULL,
    fecha_vencimiento DATE         NOT NULL,
    CONSTRAINT fk_det_alimento_donacion  FOREIGN KEY (id_donacion)      REFERENCES donacion(id_donacion) ON DELETE CASCADE,
    CONSTRAINT fk_det_alimento_categoria FOREIGN KEY (categoria_id)     REFERENCES donacion_categoria(id_categoria),
    CONSTRAINT fk_det_alimento_unidad    FOREIGN KEY (unidad_medida_id) REFERENCES unidad_medida(id_unidad)
);

CREATE TABLE IF NOT EXISTS detalle_material (
    id_donacion      INT PRIMARY KEY,
    categoria_id     INT         NOT NULL,
    nombre_material  VARCHAR(120),
    estado_material  VARCHAR(25) NOT NULL
                     CHECK (estado_material IN ('NUEVO', 'USADO_BUEN_ESTADO', 'REPARABLE')),
    unidad_medida_id INT         NOT NULL,
    CONSTRAINT fk_det_material_donacion  FOREIGN KEY (id_donacion)      REFERENCES donacion(id_donacion) ON DELETE CASCADE,
    CONSTRAINT fk_det_material_categoria FOREIGN KEY (categoria_id)     REFERENCES donacion_categoria(id_categoria),
    CONSTRAINT fk_det_material_unidad    FOREIGN KEY (unidad_medida_id) REFERENCES unidad_medida(id_unidad)
);

CREATE TABLE IF NOT EXISTS detalle_economico (
    id_donacion     INT PRIMARY KEY,
    monto           NUMERIC(14,2) NOT NULL CHECK (monto > 0),
    moneda_codigo   CHAR(3)       NOT NULL DEFAULT 'BOB' CHECK (moneda_codigo IN ('BOB', 'USD')),
    metodo_pago     VARCHAR(15)   NOT NULL
                    CHECK (metodo_pago IN ('EFECTIVO', 'TRANSFERENCIA', 'DEPOSITO', 'QR')),
    referencia_pago VARCHAR(80),
    CONSTRAINT fk_det_economico_donacion FOREIGN KEY (id_donacion) REFERENCES donacion(id_donacion) ON DELETE CASCADE
);

-- 5. ASIGNACIÓN DE DONACIONES
CREATE TABLE IF NOT EXISTS asignacion_donacion (
    id_asignacion            SERIAL PRIMARY KEY,
    donacion_id              INT           NOT NULL,
    beneficiario_usuario_id  INT           NOT NULL,
    solicitud_ayuda_id       INT,
    cantidad                 NUMERIC(14,2) NOT NULL CHECK (cantidad > 0),
    fecha_asignacion         TIMESTAMP     NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz'),
    administrador_usuario_id INT           NOT NULL,
    estado                   VARCHAR(10)   NOT NULL DEFAULT 'ACTIVA' CHECK (estado IN ('ACTIVA', 'CANCELADA')),
    observaciones            VARCHAR(500),
    motivo_cancelacion       TEXT,
    fecha_cancelacion        TIMESTAMP,
    cancelada_por_usuario_id INT,
    CONSTRAINT fk_asignacion_donacion      FOREIGN KEY (donacion_id)              REFERENCES donacion(id_donacion) ON DELETE RESTRICT,
    CONSTRAINT fk_asignacion_beneficiario  FOREIGN KEY (beneficiario_usuario_id)  REFERENCES beneficiario(id_usuario) ON DELETE RESTRICT,
    CONSTRAINT fk_asignacion_administrador FOREIGN KEY (administrador_usuario_id) REFERENCES administrador(id_usuario) ON DELETE RESTRICT,
    CONSTRAINT fk_asignacion_cancelada_por FOREIGN KEY (cancelada_por_usuario_id) REFERENCES usuario(id_usuario) ON DELETE RESTRICT,
    CONSTRAINT chk_asignacion_cancelacion
        CHECK (estado <> 'CANCELADA'
               OR (motivo_cancelacion IS NOT NULL AND cancelada_por_usuario_id IS NOT NULL AND fecha_cancelacion IS NOT NULL))
);

-- 6. RECEPCIÓN DE DONACIONES
CREATE TABLE IF NOT EXISTS donacion_recepciones (
    id_recepcion          SERIAL PRIMARY KEY,
    donacion_id           INT           NOT NULL REFERENCES donacion(id_donacion) ON DELETE RESTRICT,
    tipo_recepcion        VARCHAR(10)   NOT NULL CHECK (tipo_recepcion IN ('DINERO', 'BIEN')),
    cantidad_declarada    NUMERIC(14,2) NOT NULL CHECK (cantidad_declarada > 0),
    cantidad_aceptada     NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (cantidad_aceptada >= 0),
    metodo_pago           VARCHAR(15),
    referencia            VARCHAR(120),
    fecha_recepcion       TIMESTAMP     NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz'),
    recibido_por_usuario_id INT         NOT NULL REFERENCES usuario(id_usuario) ON DELETE RESTRICT,
    estado                VARCHAR(12)   NOT NULL CHECK (estado IN ('ACEPTADA', 'PARCIAL', 'RECHAZADA')),
    observaciones         TEXT,
    motivo_rechazo        TEXT,
    CONSTRAINT chk_recepcion_aceptada_menor_declarada
        CHECK (cantidad_aceptada <= cantidad_declarada),
    CONSTRAINT chk_recepcion_metodo_dinero
        CHECK (tipo_recepcion <> 'DINERO' OR metodo_pago IN ('EFECTIVO', 'TRANSFERENCIA', 'DEPOSITO', 'QR'))
);

-- 7. COMPROBANTE DE DONACIÓN
CREATE TABLE IF NOT EXISTS comprobante_donacion (
    id_comprobante         SERIAL PRIMARY KEY,
    donacion_id            INT         NOT NULL,
    numero_comprobante     VARCHAR(20) NOT NULL UNIQUE,
    tipo                   VARCHAR(10) NOT NULL DEFAULT 'DONACION' CHECK (tipo IN ('DONACION')),
    fecha_emision          TIMESTAMP   NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz'),
    emitido_por_usuario_id INT         NOT NULL,
    estado                 VARCHAR(10) NOT NULL DEFAULT 'EMITIDO' CHECK (estado IN ('EMITIDO', 'ANULADO')),
    CONSTRAINT fk_comprobante_donacion  FOREIGN KEY (donacion_id)            REFERENCES donacion(id_donacion) ON DELETE RESTRICT,
    CONSTRAINT fk_comprobante_emisor    FOREIGN KEY (emitido_por_usuario_id) REFERENCES usuario(id_usuario)   ON DELETE RESTRICT,
    CONSTRAINT uq_comprobante_donacion_tipo UNIQUE (donacion_id, tipo)
);

-- 8. AUDITORÍA (append-only)
CREATE TABLE IF NOT EXISTS auditoria_donacion (
    id_auditoria      BIGSERIAL PRIMARY KEY,
    donacion_id       INT         NOT NULL,
    entidad_tipo      VARCHAR(30) NOT NULL,
    entidad_id        INT         NOT NULL,
    usuario_id        INT         NOT NULL,
    accion            VARCHAR(30) NOT NULL,
    datos_anteriores  JSONB,
    datos_nuevos      JSONB,
    motivo            TEXT,
    fecha_hora        TIMESTAMP   NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz'),
    CONSTRAINT fk_auditoria_donacion FOREIGN KEY (donacion_id) REFERENCES donacion(id_donacion) ON DELETE RESTRICT,
    CONSTRAINT fk_auditoria_usuario  FOREIGN KEY (usuario_id)  REFERENCES usuario(id_usuario)   ON DELETE RESTRICT
);

CREATE OR REPLACE FUNCTION fn_auditoria_donacion_inmutable() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'auditoria_donacion es de solo inserción (no se permite %)', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_auditoria_donacion_inmutable ON auditoria_donacion;
CREATE TRIGGER trg_auditoria_donacion_inmutable
    BEFORE UPDATE OR DELETE ON auditoria_donacion
    FOR EACH ROW EXECUTE FUNCTION fn_auditoria_donacion_inmutable();

-- 9. ÍNDICES MÓDULO DE DONACIONES
CREATE INDEX IF NOT EXISTS idx_donacion_donante          ON donacion(donante_usuario_id);
CREATE INDEX IF NOT EXISTS idx_donacion_voluntario       ON donacion(voluntario_usuario_id);
CREATE INDEX IF NOT EXISTS idx_donacion_tipo             ON donacion(tipo_donacion);
CREATE INDEX IF NOT EXISTS idx_donacion_estado           ON donacion(estado);
CREATE INDEX IF NOT EXISTS idx_donacion_fecha            ON donacion(fecha_donacion DESC);
CREATE INDEX IF NOT EXISTS idx_donacion_campana          ON donacion(campana_id) WHERE campana_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_asignacion_donacion       ON asignacion_donacion(donacion_id);
CREATE INDEX IF NOT EXISTS idx_asignacion_benef          ON asignacion_donacion(beneficiario_usuario_id);
CREATE INDEX IF NOT EXISTS idx_asignacion_activas        ON asignacion_donacion(donacion_id) WHERE estado = 'ACTIVA';
CREATE INDEX IF NOT EXISTS idx_donacion_recepciones_don  ON donacion_recepciones(donacion_id, fecha_recepcion DESC);
CREATE UNIQUE INDEX IF NOT EXISTS uq_donacion_recepcion_ref
    ON donacion_recepciones(donacion_id, referencia) WHERE referencia IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_auditoria_donacion        ON auditoria_donacion(donacion_id, fecha_hora DESC);





-- =========================================================
-- EXTENSIÓN DEL MÓDULO: INVENTARIO CENTRAL Y FOTOGRAFÍAS
-- Solo registra bienes aceptados. No crea tablas de Campañas ni Solicitudes.
-- =========================================================
CREATE TABLE IF NOT EXISTS inventario (
    id_inventario       SERIAL PRIMARY KEY,
    id_donacion         INT NOT NULL REFERENCES donacion(id_donacion) ON DELETE RESTRICT,
    id_recepcion        INT NOT NULL UNIQUE REFERENCES donacion_recepciones(id_recepcion) ON DELETE RESTRICT,
    tipo_item           VARCHAR(10) NOT NULL CHECK (tipo_item IN ('ALIMENTO','MATERIAL')),
    nombre_item         VARCHAR(120),
    cantidad_ingresada  NUMERIC(14,2) NOT NULL CHECK (cantidad_ingresada > 0),
    cantidad_disponible NUMERIC(14,2) NOT NULL CHECK (cantidad_disponible >= 0),
    unidad_medida_id    INT REFERENCES unidad_medida(id_unidad) ON DELETE RESTRICT,
    fecha_ingreso       TIMESTAMP NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz'),
    ubicacion           VARCHAR(120) NOT NULL DEFAULT 'Almacén general de la asociación',
    estado              VARCHAR(15) NOT NULL DEFAULT 'DISPONIBLE'
                        CHECK (estado IN ('DISPONIBLE','AGOTADO','BLOQUEADO')),
    CONSTRAINT chk_inventario_saldo CHECK (cantidad_disponible <= cantidad_ingresada),
    CONSTRAINT uq_inventario_origen UNIQUE (id_inventario, id_donacion)
);

-- Registro de salidas hacia campanas, solicitudes o entregas a beneficiarios.
CREATE TABLE IF NOT EXISTS entrega_donacion (
    id_entrega SERIAL PRIMARY KEY,
    fecha_entrega TIMESTAMP NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz'),
    lugar_entrega VARCHAR(180) NOT NULL,
    responsable_usuario_id INT NOT NULL REFERENCES administrador(id_usuario) ON DELETE RESTRICT,
    observaciones TEXT,
    estado VARCHAR(12) NOT NULL DEFAULT 'REGISTRADA'
        CHECK (estado IN ('REGISTRADA','ANULADA'))
);

CREATE TABLE IF NOT EXISTS inventario_destino (
    id_destino          SERIAL PRIMARY KEY,
    id_inventario       INT NOT NULL,
    id_donacion         INT NOT NULL,
    campana_id          INT,
    solicitud_ayuda_id  INT,
    id_asignacion       INT REFERENCES asignacion_donacion(id_asignacion) ON DELETE RESTRICT,
    id_entrega          INT REFERENCES entrega_donacion(id_entrega) ON DELETE RESTRICT,
    cantidad            NUMERIC(14,2) NOT NULL CHECK (cantidad > 0),
    fecha_salida        TIMESTAMP NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz'),
    registrado_por_usuario_id INT NOT NULL REFERENCES administrador(id_usuario) ON DELETE RESTRICT,
    observaciones       TEXT,
    estado              VARCHAR(12) NOT NULL DEFAULT 'REGISTRADA'
                        CHECK (estado IN ('REGISTRADA','ANULADA')),
    CONSTRAINT fk_inventario_destino_origen FOREIGN KEY (id_inventario,id_donacion)
      REFERENCES inventario(id_inventario,id_donacion) ON DELETE RESTRICT,
    CONSTRAINT chk_inventario_destino_unico CHECK (
      (campana_id IS NOT NULL AND solicitud_ayuda_id IS NULL
       AND id_asignacion IS NULL AND id_entrega IS NULL) OR
      (campana_id IS NULL AND solicitud_ayuda_id IS NOT NULL
       AND id_asignacion IS NULL AND id_entrega IS NULL) OR
      (campana_id IS NULL AND solicitud_ayuda_id IS NULL
       AND id_asignacion IS NOT NULL AND id_entrega IS NOT NULL)
    )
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

CREATE TABLE IF NOT EXISTS donacion_fotos (
    id_foto             SERIAL PRIMARY KEY,
    id_donacion         INT NOT NULL REFERENCES donacion(id_donacion) ON DELETE RESTRICT,
    nombre_original     VARCHAR(255) NOT NULL,
    clave_almacenamiento VARCHAR(500) NOT NULL UNIQUE,
    mime_type           VARCHAR(80) NOT NULL CHECK (mime_type IN ('image/jpeg','image/png','image/webp')),
    tamanio_bytes       INT NOT NULL CHECK (tamanio_bytes > 0 AND tamanio_bytes <= 5242880),
    subido_por_usuario_id INT NOT NULL REFERENCES usuario(id_usuario) ON DELETE RESTRICT,
    fecha_subida        TIMESTAMP NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz')
);

CREATE INDEX IF NOT EXISTS idx_inventario_donacion ON inventario(id_donacion);
CREATE INDEX IF NOT EXISTS idx_inventario_estado ON inventario(estado, fecha_ingreso DESC);
CREATE INDEX IF NOT EXISTS idx_inventario_destino_donacion ON inventario_destino(id_donacion);
CREATE INDEX IF NOT EXISTS idx_inventario_destino_campana ON inventario_destino(campana_id) WHERE campana_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_inventario_destino_solicitud ON inventario_destino(solicitud_ayuda_id) WHERE solicitud_ayuda_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_inventario_destino_asignacion ON inventario_destino(id_asignacion) WHERE id_asignacion IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_inventario_destino_entrega ON inventario_destino(id_entrega) WHERE id_entrega IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_entrega_donacion_fecha ON entrega_donacion(fecha_entrega DESC);
CREATE INDEX IF NOT EXISTS idx_donacion_fotos_donacion ON donacion_fotos(id_donacion);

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

DROP TRIGGER IF EXISTS trg_recepcion_a_inventario ON donacion_recepciones;
CREATE TRIGGER trg_recepcion_a_inventario
AFTER INSERT ON donacion_recepciones
FOR EACH ROW EXECUTE FUNCTION fn_ingresar_donacion_a_inventario();

-- =========================================================
-- MÓDULO 3: GESTIÓN DE CAMPAÑAS Y ACTIVIDADES (Sprint 3)
-- =========================================================

-- 1. TABLA CAMPAÑA
CREATE TABLE IF NOT EXISTS campana (
    id_campana           SERIAL PRIMARY KEY,
    nombre               VARCHAR(150) NOT NULL,
    descripcion          TEXT,
    portada_url          VARCHAR(500),
    fecha_inicio         DATE NOT NULL,
    fecha_fin            DATE,
    objetivo_recaudacion NUMERIC(14,2) DEFAULT NULL,
    estado               VARCHAR(20) NOT NULL DEFAULT 'Planificada'
                         CHECK (estado IN ('Planificada', 'Activa', 'Pausada', 'Finalizada', 'Cancelada')),
    id_administrador     INT NOT NULL,
    fecha_creacion       TIMESTAMP NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz'),
    fecha_actualizacion  TIMESTAMP NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz'),
    CONSTRAINT fk_campana_administrador FOREIGN KEY (id_administrador)
        REFERENCES administrador(id_usuario) ON DELETE RESTRICT,
    CONSTRAINT chk_campana_fechas CHECK (fecha_fin IS NULL OR fecha_fin >= fecha_inicio),
    CONSTRAINT chk_campana_objetivo CHECK (objetivo_recaudacion IS NULL OR objetivo_recaudacion >= 0)
);

-- Vincular donación e inventario_destino con la tabla campana
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
         WHERE conname = 'fk_donacion_campana'
           AND conrelid = 'donacion'::regclass
    ) THEN
        ALTER TABLE donacion
            ADD CONSTRAINT fk_donacion_campana
            FOREIGN KEY (campana_id) REFERENCES campana(id_campana) ON DELETE SET NULL;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
         WHERE conname = 'fk_inventario_destino_campana'
           AND conrelid = 'inventario_destino'::regclass
    ) THEN
        ALTER TABLE inventario_destino
            ADD CONSTRAINT fk_inventario_destino_campana
            FOREIGN KEY (campana_id) REFERENCES campana(id_campana) ON DELETE RESTRICT;
    END IF;
END $$;

-- 2. TABLA ACTIVIDAD
-- Soporta los 3 tipos de iniciativas/destinos de donación y voluntariado:
-- a) Campañas
-- b) Solicitudes de ayuda
-- c) Donaciones directas al inventario / Actividades generales
CREATE TABLE IF NOT EXISTS actividad (
    id_actividad            SERIAL PRIMARY KEY,
    nombre                  VARCHAR(150) NOT NULL,
    descripcion             TEXT,
    fecha                   DATE NOT NULL,
    hora_inicio             TIME NOT NULL,
    hora_fin                TIME NOT NULL,
    lugar                   VARCHAR(255) NOT NULL,
    max_voluntarios         INT NOT NULL CHECK (max_voluntarios > 0),
    tipo_actividad          VARCHAR(30) NOT NULL DEFAULT 'CAMPANA'
                            CHECK (tipo_actividad IN ('CAMPANA', 'SOLICITUD_AYUDA', 'INVENTARIO', 'GENERAL')),
    solicitud_ayuda_id      INT DEFAULT NULL, -- Enlace para el módulo de Solicitudes de Ayuda
    id_donacion             INT DEFAULT NULL, -- Enlace opcional a donación directa (ej. recojo en domicilio)
    estado                  VARCHAR(20) NOT NULL DEFAULT 'Planificada'
                            CHECK (estado IN ('Planificada', 'En_Curso', 'Finalizada', 'Cancelada')),
    creado_por_usuario_id   INT NOT NULL,
    fecha_creacion          TIMESTAMP NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz'),
    fecha_actualizacion     TIMESTAMP NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz'),
    CONSTRAINT fk_actividad_creador FOREIGN KEY (creado_por_usuario_id)
        REFERENCES usuario(id_usuario) ON DELETE RESTRICT,
    CONSTRAINT fk_actividad_donacion FOREIGN KEY (id_donacion)
        REFERENCES donacion(id_donacion) ON DELETE SET NULL,
    CONSTRAINT chk_actividad_horas CHECK (hora_fin > hora_inicio)
);

-- 3. ACTIVIDAD_CAMPAÑA (Relación N:M entre Actividad y Campaña según MR)
CREATE TABLE IF NOT EXISTS actividad_campana (
    id_actividad     INT NOT NULL,
    id_campana       INT NOT NULL,
    fecha_asignacion TIMESTAMP NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz'),
    PRIMARY KEY (id_actividad, id_campana),
    CONSTRAINT fk_actcamp_actividad FOREIGN KEY (id_actividad)
        REFERENCES actividad(id_actividad) ON DELETE CASCADE,
    CONSTRAINT fk_actcamp_campana FOREIGN KEY (id_campana)
        REFERENCES campana(id_campana) ON DELETE CASCADE
);

-- 4. PARTICIPA (Voluntarios inscritos en Actividades)
CREATE TABLE IF NOT EXISTS participa (
    id_participacion            SERIAL PRIMARY KEY,
    id_voluntario               INT NOT NULL,
    id_actividad                INT NOT NULL,
    fecha_inscripcion           TIMESTAMP NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz'),
    asistio                     BOOLEAN NOT NULL DEFAULT FALSE,
    estado                      VARCHAR(20) NOT NULL DEFAULT 'Inscrito'
                                CHECK (estado IN ('Pendiente', 'Inscrito', 'Confirmado', 'Rechazado', 'Asistio', 'No_Asistio', 'Cancelado')),
    observaciones               TEXT,
    horas_acreditadas           NUMERIC(4,2) NOT NULL DEFAULT 0 CHECK (horas_acreditadas >= 0),
    fecha_asistencia            TIMESTAMP,
    marcado_por_usuario_id      INT,
    CONSTRAINT fk_participa_usuario FOREIGN KEY (id_voluntario)
        REFERENCES usuario(id_usuario) ON DELETE CASCADE,
    CONSTRAINT fk_participa_actividad FOREIGN KEY (id_actividad)
        REFERENCES actividad(id_actividad) ON DELETE CASCADE,
    CONSTRAINT fk_participa_marcador FOREIGN KEY (marcado_por_usuario_id)
        REFERENCES usuario(id_usuario) ON DELETE SET NULL,
    CONSTRAINT uq_participa_voluntario_actividad UNIQUE (id_voluntario, id_actividad)
);

-- 5. ÍNDICES MÓDULO 3
CREATE INDEX IF NOT EXISTS idx_campana_estado ON campana(estado);
CREATE INDEX IF NOT EXISTS idx_campana_fechas ON campana(fecha_inicio, fecha_fin);
CREATE INDEX IF NOT EXISTS idx_actividad_fecha ON actividad(fecha);
CREATE INDEX IF NOT EXISTS idx_actividad_estado ON actividad(estado);
CREATE INDEX IF NOT EXISTS idx_actividad_tipo ON actividad(tipo_actividad);
CREATE INDEX IF NOT EXISTS idx_actcamp_campana ON actividad_campana(id_campana);
CREATE INDEX IF NOT EXISTS idx_participa_voluntario ON participa(id_voluntario);
CREATE INDEX IF NOT EXISTS idx_participa_actividad ON participa(id_actividad);
CREATE INDEX IF NOT EXISTS idx_participa_estado ON participa(estado);

-- 6. TRIGGERS Y FUNCIONES DE NEGOCIO

-- A) Control de cupo máximo de voluntarios por actividad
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

-- B) Conversión y aprobación automática de voluntario al completar actividad (regla de negocio del sistema)
-- "un usuario normal se convierte en voluntario solo cuando se haya inscrito a una actividad,
-- al haber completado la actividad se le marca asistencia y ahi ese usuario ya podra ser un voluntario"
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

-- =========================================================
-- EXTENSIÓN MÓDULO 2 (GRUPO 13): DONACIÓN ANÓNIMA, ESTANTES
-- DE ALMACÉN, RECOJO PRESENCIAL CON MAPA Y GASTOS BOLIVIA
-- =========================================================

-- 1. Soporte para donación anónima
ALTER TABLE donacion
    ADD COLUMN IF NOT EXISTS es_anonima BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE donacion
    ALTER COLUMN donante_usuario_id DROP NOT NULL;

ALTER TABLE donacion
    DROP CONSTRAINT IF EXISTS chk_donacion_donante_o_anonima;

ALTER TABLE donacion
    ADD CONSTRAINT chk_donacion_donante_o_anonima
    CHECK (es_anonima = TRUE OR donante_usuario_id IS NOT NULL);

-- 2. Catálogo de estantes y ubicaciones del almacén
CREATE TABLE IF NOT EXISTS almacen_estante (
    id_estante     SERIAL PRIMARY KEY,
    codigo         VARCHAR(20)  NOT NULL UNIQUE,
    nombre         VARCHAR(100) NOT NULL,
    pasillo        VARCHAR(40)  NOT NULL,
    nivel          VARCHAR(30)  NOT NULL,
    tipo_permitido VARCHAR(15)  NOT NULL DEFAULT 'TODOS'
                   CHECK (tipo_permitido IN ('ALIMENTO', 'MATERIAL', 'TODOS')),
    capacidad_ref  VARCHAR(80),
    activo         BOOLEAN      NOT NULL DEFAULT TRUE
);

ALTER TABLE inventario
    ADD COLUMN IF NOT EXISTS id_estante INT REFERENCES almacen_estante(id_estante) ON DELETE SET NULL;

ALTER TABLE inventario
    ADD COLUMN IF NOT EXISTS posicion_detalle VARCHAR(80);

CREATE INDEX IF NOT EXISTS idx_inventario_estante ON inventario(id_estante);

-- 3. Recojo presencial (mapa, voluntario asignado, carga y transporte tarifas Bolivia)
CREATE TABLE IF NOT EXISTS donacion_recojo (
    id_recojo             SERIAL PRIMARY KEY,
    id_donacion           INT NOT NULL UNIQUE REFERENCES donacion(id_donacion) ON DELETE CASCADE,
    voluntario_usuario_id INT REFERENCES voluntario(id_usuario) ON DELETE RESTRICT,
    direccion_recojo      VARCHAR(255) NOT NULL,
    fecha_programada      DATE NOT NULL,
    hora_inicio           TIME NOT NULL,
    hora_fin              TIME NOT NULL,
    latitud               DECIMAL(10,8),
    longitud              DECIMAL(11,8),
    descripcion_carga     VARCHAR(255) NOT NULL,
    tamano_carga          VARCHAR(20)  NOT NULL DEFAULT 'PEQUENO'
                          CHECK (tamano_carga IN ('PEQUENO', 'MEDIANO', 'GRANDE_PESADO')),
    tipo_transporte       VARCHAR(25)  NOT NULL DEFAULT 'TRANSPORTE_PROPIO'
                          CHECK (tipo_transporte IN (
                              'TRANSPORTE_PROPIO',
                              'BICICLETA',
                              'SCOOTER',
                              'MINIBUS_CORTO',
                              'MINIBUS_LARGO',
                              'TRUFI',
                              'TAXI',
                              'CAMION',
                              'OTRO'
                          )),
    costo_transporte_bob  NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (costo_transporte_bob >= 0),
    financiado_por        VARCHAR(15)   NOT NULL DEFAULT 'NINGUNO'
                          CHECK (financiado_por IN ('NINGUNO', 'DONANTE', 'ASOCIACION')),
    estado_recojo         VARCHAR(20)   NOT NULL DEFAULT 'PENDIENTE'
                          CHECK (estado_recojo IN ('PENDIENTE', 'EN_CAMINO', 'RECOGIDA', 'ENTREGADA_ALMACEN')),
    fecha_recojo          TIMESTAMP,
    observaciones         TEXT,
    CONSTRAINT chk_recojo_coords CHECK (
        (latitud  IS NULL OR latitud  BETWEEN -90 AND 90) AND
        (longitud IS NULL OR longitud BETWEEN -180 AND 180)
    ),
    CONSTRAINT chk_recojo_propio_sin_costo CHECK (
        tipo_transporte NOT IN ('TRANSPORTE_PROPIO', 'BICICLETA', 'SCOOTER')
        OR (costo_transporte_bob = 0 AND financiado_por = 'NINGUNO')
    )
);

CREATE INDEX IF NOT EXISTS idx_donacion_recojo_voluntario ON donacion_recojo(voluntario_usuario_id);
CREATE INDEX IF NOT EXISTS idx_donacion_recojo_estado     ON donacion_recojo(estado_recojo);

-- 4. Gastos de recojo descontados del fondo de donaciones económicas (BOB)
CREATE TABLE IF NOT EXISTS donacion_gasto_recojo (
    id_gasto                  SERIAL PRIMARY KEY,
    id_recojo                 INT NOT NULL UNIQUE REFERENCES donacion_recojo(id_recojo) ON DELETE RESTRICT,
    id_donacion               INT NOT NULL REFERENCES donacion(id_donacion) ON DELETE RESTRICT,
    voluntario_usuario_id     INT REFERENCES voluntario(id_usuario) ON DELETE RESTRICT,
    monto_bob                 NUMERIC(10,2) NOT NULL CHECK (monto_bob > 0),
    descripcion               VARCHAR(300)  NOT NULL,
    registrado_por_usuario_id INT NOT NULL REFERENCES usuario(id_usuario) ON DELETE RESTRICT,
    fecha_gasto               TIMESTAMP NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz')
);

CREATE INDEX IF NOT EXISTS idx_gasto_recojo_fecha ON donacion_gasto_recojo(fecha_gasto DESC);

-- =========================================================
-- MÓDULO 4: GESTIÓN DE VOLUNTARIOS (UNIFICADO)
-- =========================================================
-- =========================================================
-- MÓDULO 4: GESTIÓN DE VOLUNTARIOS
-- Volunteer availability and history.
-- Base de datos: bd_donaciones_voluntariado
--
-- IMPORTANTE:
-- Este script agrega tablas nuevas del Grupo 4.
-- No modifica las tablas existentes de otros grupos.
-- =========================================================


-- =========================================================
-- 1. DISPONIBILIDAD_VOLUNTARIO
-- Registra los días y horarios específicos disponibles
-- de cada voluntario.
-- =========================================================

CREATE TABLE IF NOT EXISTS disponibilidad_voluntario (
    id_disponibilidad SERIAL PRIMARY KEY,

    id_voluntario INT NOT NULL,

    dia_semana VARCHAR(15) NOT NULL
        CHECK (dia_semana IN (
            'Lunes',
            'Martes',
            'Miercoles',
            'Jueves',
            'Viernes',
            'Sabado',
            'Domingo'
        )),

    hora_inicio TIME NOT NULL,

    hora_fin TIME NOT NULL,

    estado BOOLEAN NOT NULL DEFAULT TRUE,

    CONSTRAINT fk_disponibilidad_voluntario
        FOREIGN KEY (id_voluntario)
        REFERENCES voluntario(id_usuario)
        ON DELETE CASCADE,

    CONSTRAINT chk_disponibilidad_horas
        CHECK (hora_fin > hora_inicio)
);

CREATE INDEX IF NOT EXISTS idx_disponibilidad_voluntario
    ON disponibilidad_voluntario(id_voluntario);

CREATE INDEX IF NOT EXISTS idx_disponibilidad_dia
    ON disponibilidad_voluntario(dia_semana);


-- =========================================================
-- 2. HISTORIAL_VOLUNTARIO
-- Registra los cambios administrativos realizados sobre
-- el estado de un voluntario.
-- =========================================================

CREATE TABLE IF NOT EXISTS historial_voluntario (
    id_historial SERIAL PRIMARY KEY,

    id_voluntario INT NOT NULL,

    estado_anterior VARCHAR(20),

    estado_nuevo VARCHAR(20) NOT NULL
        CHECK (estado_nuevo IN (
            'Pendiente',
            'Aprobado',
            'Rechazado'
        )),

    cambiado_por INT,

    motivo TEXT,

    fecha_cambio TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_historial_voluntario
        FOREIGN KEY (id_voluntario)
        REFERENCES voluntario(id_usuario)
        ON DELETE CASCADE,

    CONSTRAINT fk_historial_usuario
        FOREIGN KEY (cambiado_por)
        REFERENCES usuario(id_usuario)
        ON DELETE SET NULL,

    CONSTRAINT chk_historial_estado_anterior
        CHECK (
            estado_anterior IS NULL
            OR estado_anterior IN (
                'Pendiente',
                'Aprobado',
                'Rechazado'
            )
        )
);

CREATE INDEX IF NOT EXISTS idx_historial_voluntario
    ON historial_voluntario(id_voluntario);

CREATE INDEX IF NOT EXISTS idx_historial_fecha
    ON historial_voluntario(fecha_cambio);

CREATE INDEX IF NOT EXISTS idx_historial_estado
    ON historial_voluntario(estado_nuevo);


-- =========================================================
-- FIN DEL MÓDULO 4: GESTIÓN DE VOLUNTARIOS
-- TABLAS CONSERVADAS:
-- 1. disponibilidad_voluntario
-- 2. historial_voluntario
-- =========================================================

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

-- =========================================================
-- MÓDULO 5: BENEFICIARIOS Y AYUDAS (UNIFICADO)
-- =========================================================
-- Iteración 5. Migración aditiva; ejecutar con ON_ERROR_STOP sobre bases existentes.
-- Extensión propia del módulo; no cambia las tablas ni flujos anteriores.
CREATE TABLE IF NOT EXISTS beneficiario_ayuda_ficha (
    id_usuario INT PRIMARY KEY REFERENCES beneficiario(id_usuario),
    tipo_documento VARCHAR(25) NOT NULL CHECK (tipo_documento IN ('CI','NIT','Pasaporte','Personeria juridica'))
);

CREATE TABLE IF NOT EXISTS solicitud_ayuda (
    id_solicitud SERIAL PRIMARY KEY,
    beneficiario_usuario_id INT NOT NULL REFERENCES beneficiario(id_usuario),
    tipo_ayuda VARCHAR(30) NOT NULL CHECK (tipo_ayuda IN ('Alimentaria','Material','Economica','Salud','Vivienda','Educacion','Otra')),
    descripcion TEXT NOT NULL CHECK (length(trim(descripcion)) BETWEEN 10 AND 4000),
    prioridad VARCHAR(10) NOT NULL CHECK (prioridad IN ('Baja','Media','Alta')),
    fecha_solicitud DATE NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz')::date,
    estado VARCHAR(15) NOT NULL DEFAULT 'Pendiente' CHECK (estado IN ('Pendiente','Aprobada','Rechazada')),
    creado_por INT NOT NULL REFERENCES usuario(id_usuario),
    creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
    actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
    version INT NOT NULL DEFAULT 1,
    UNIQUE (id_solicitud, beneficiario_usuario_id)
);
CREATE INDEX IF NOT EXISTS idx_solicitud_ayuda_beneficiario ON solicitud_ayuda(beneficiario_usuario_id, estado);

CREATE TABLE IF NOT EXISTS evaluacion_ayuda (
    id_evaluacion SERIAL PRIMARY KEY,
    id_solicitud INT NOT NULL REFERENCES solicitud_ayuda(id_solicitud),
    administrador_id INT NOT NULL REFERENCES administrador(id_usuario),
    estado VARCHAR(15) NOT NULL CHECK (estado IN ('Pendiente','Aprobada','Rechazada')),
    observaciones TEXT NOT NULL CHECK (length(trim(observaciones)) BETWEEN 5 AND 2000),
    fecha TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Relación CAMPAÑA–BENEFICIARIO del MER, con trazabilidad a la solicitud.
CREATE TABLE IF NOT EXISTS apoya_a (
    id_apoyo SERIAL PRIMARY KEY,
    id_solicitud INT NOT NULL,
    beneficiario_usuario_id INT NOT NULL,
    id_campana INT NOT NULL REFERENCES campana(id_campana),
    tipo_apoyo VARCHAR(150) NOT NULL,
    descripcion TEXT NOT NULL,
    responsable_id INT NOT NULL REFERENCES usuario(id_usuario),
    estado VARCHAR(15) NOT NULL DEFAULT 'Pendiente' CHECK (estado IN ('Pendiente','Preparada','Entregada')),
    fecha_programada DATE,
    fecha_entrega DATE,
    creado_por INT NOT NULL REFERENCES administrador(id_usuario),
    creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
    actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
    version INT NOT NULL DEFAULT 1,
    FOREIGN KEY (id_solicitud, beneficiario_usuario_id) REFERENCES solicitud_ayuda(id_solicitud, beneficiario_usuario_id),
    UNIQUE (id_solicitud, id_campana),
    CHECK ((estado = 'Entregada' AND fecha_entrega IS NOT NULL) OR (estado <> 'Entregada' AND fecha_entrega IS NULL))
);
CREATE INDEX IF NOT EXISTS idx_apoya_a_beneficiario ON apoya_a(beneficiario_usuario_id, estado);

CREATE TABLE IF NOT EXISTS apoyo_historial (
    id_evento SERIAL PRIMARY KEY,
    id_apoyo INT NOT NULL REFERENCES apoya_a(id_apoyo),
    actor_id INT NOT NULL REFERENCES usuario(id_usuario),
    estado VARCHAR(15) NOT NULL,
    descripcion TEXT NOT NULL,
    fecha TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Documentos privados: nunca se publican en /uploads.
CREATE TABLE IF NOT EXISTS solicitud_ayuda_adjunto (
    id_adjunto SERIAL PRIMARY KEY,
    id_solicitud INT NOT NULL REFERENCES solicitud_ayuda(id_solicitud),
    nombre VARCHAR(180) NOT NULL,
    mime VARCHAR(50) NOT NULL CHECK (mime IN ('application/pdf','image/jpeg','image/png')),
    contenido BYTEA NOT NULL CHECK (octet_length(contenido) <= 10485760),
    creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Fotografías privadas que documentan entregas de la quinta iteración.
CREATE TABLE IF NOT EXISTS apoyo_evidencia (
    id_evidencia SERIAL PRIMARY KEY,
    id_apoyo INT NOT NULL REFERENCES apoya_a(id_apoyo),
    nombre VARCHAR(180) NOT NULL,
    mime VARCHAR(20) NOT NULL CHECK (mime IN ('image/jpeg','image/png','image/webp')),
    contenido BYTEA NOT NULL CHECK (octet_length(contenido) BETWEEN 12 AND 5242880),
    descripcion VARCHAR(500) NOT NULL DEFAULT '',
    sha256 CHAR(64) NOT NULL,
    subido_por INT NOT NULL REFERENCES administrador(id_usuario),
    creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (id_apoyo, sha256)
);

-- =========================================================
-- MÓDULO 6: NOTIFICACIONES Y REPORTES (UNIFICADO)
-- =========================================================
-- Sprint 6: Gestión de Notificaciones y Reportes
-- Migración aditiva: no modifica ni elimina tablas existentes.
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


-- Beneficiary aid schema.

-- Iteración 5. Migración aditiva; ejecutar con ON_ERROR_STOP sobre bases existentes.
BEGIN;
-- Extensión propia del módulo; no cambia las tablas ni flujos anteriores.
CREATE TABLE IF NOT EXISTS beneficiario_ayuda_ficha (
    id_usuario INT PRIMARY KEY REFERENCES beneficiario(id_usuario),
    tipo_documento VARCHAR(25) NOT NULL CHECK (tipo_documento IN ('CI','NIT','Pasaporte','Personeria juridica'))
);

CREATE TABLE IF NOT EXISTS solicitud_ayuda (
    id_solicitud SERIAL PRIMARY KEY,
    beneficiario_usuario_id INT NOT NULL REFERENCES beneficiario(id_usuario),
    tipo_ayuda VARCHAR(30) NOT NULL CHECK (tipo_ayuda IN ('Alimentaria','Material','Economica','Salud','Vivienda','Educacion','Otra')),
    descripcion TEXT NOT NULL CHECK (length(trim(descripcion)) BETWEEN 10 AND 4000),
    prioridad VARCHAR(10) NOT NULL CHECK (prioridad IN ('Baja','Media','Alta')),
    fecha_solicitud DATE NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz')::date,
    estado VARCHAR(15) NOT NULL DEFAULT 'Pendiente' CHECK (estado IN ('Pendiente','Aprobada','Rechazada')),
    creado_por INT NOT NULL REFERENCES usuario(id_usuario),
    creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
    actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
    version INT NOT NULL DEFAULT 1,
    UNIQUE (id_solicitud, beneficiario_usuario_id)
);
CREATE INDEX IF NOT EXISTS idx_solicitud_ayuda_beneficiario ON solicitud_ayuda(beneficiario_usuario_id, estado);

CREATE TABLE IF NOT EXISTS evaluacion_ayuda (
    id_evaluacion SERIAL PRIMARY KEY,
    id_solicitud INT NOT NULL REFERENCES solicitud_ayuda(id_solicitud),
    administrador_id INT NOT NULL REFERENCES administrador(id_usuario),
    estado VARCHAR(15) NOT NULL CHECK (estado IN ('Pendiente','Aprobada','Rechazada')),
    observaciones TEXT NOT NULL CHECK (length(trim(observaciones)) BETWEEN 5 AND 2000),
    fecha TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Relación CAMPAÑA–BENEFICIARIO del MER, con trazabilidad a la solicitud.
CREATE TABLE IF NOT EXISTS apoya_a (
    id_apoyo SERIAL PRIMARY KEY,
    id_solicitud INT NOT NULL,
    beneficiario_usuario_id INT NOT NULL,
    id_campana INT NOT NULL REFERENCES campana(id_campana),
    tipo_apoyo VARCHAR(150) NOT NULL,
    descripcion TEXT NOT NULL,
    responsable_id INT NOT NULL REFERENCES usuario(id_usuario),
    estado VARCHAR(15) NOT NULL DEFAULT 'Pendiente' CHECK (estado IN ('Pendiente','Preparada','Entregada')),
    fecha_programada DATE,
    fecha_entrega DATE,
    creado_por INT NOT NULL REFERENCES administrador(id_usuario),
    creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
    actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
    version INT NOT NULL DEFAULT 1,
    FOREIGN KEY (id_solicitud, beneficiario_usuario_id) REFERENCES solicitud_ayuda(id_solicitud, beneficiario_usuario_id),
    UNIQUE (id_solicitud, id_campana),
    CHECK ((estado = 'Entregada' AND fecha_entrega IS NOT NULL) OR (estado <> 'Entregada' AND fecha_entrega IS NULL))
);
CREATE INDEX IF NOT EXISTS idx_apoya_a_beneficiario ON apoya_a(beneficiario_usuario_id, estado);

CREATE TABLE IF NOT EXISTS apoyo_historial (
    id_evento SERIAL PRIMARY KEY,
    id_apoyo INT NOT NULL REFERENCES apoya_a(id_apoyo),
    actor_id INT NOT NULL REFERENCES usuario(id_usuario),
    estado VARCHAR(15) NOT NULL,
    descripcion TEXT NOT NULL,
    fecha TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Documentos privados: nunca se publican en /uploads.
CREATE TABLE IF NOT EXISTS solicitud_ayuda_adjunto (
    id_adjunto SERIAL PRIMARY KEY,
    id_solicitud INT NOT NULL REFERENCES solicitud_ayuda(id_solicitud),
    nombre VARCHAR(180) NOT NULL,
    mime VARCHAR(50) NOT NULL CHECK (mime IN ('application/pdf','image/jpeg','image/png')),
    contenido BYTEA NOT NULL CHECK (octet_length(contenido) <= 10485760),
    creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMIT;


-- Private aid evidence schema.

-- Fotografías privadas que documentan entregas de la quinta iteración.
BEGIN;
CREATE TABLE IF NOT EXISTS apoyo_evidencia (
    id_evidencia SERIAL PRIMARY KEY,
    id_apoyo INT NOT NULL REFERENCES apoya_a(id_apoyo),
    nombre VARCHAR(180) NOT NULL,
    mime VARCHAR(20) NOT NULL CHECK (mime IN ('image/jpeg','image/png','image/webp')),
    contenido BYTEA NOT NULL CHECK (octet_length(contenido) BETWEEN 12 AND 5242880),
    descripcion VARCHAR(500) NOT NULL DEFAULT '',
    sha256 CHAR(64) NOT NULL,
    subido_por INT NOT NULL REFERENCES administrador(id_usuario),
    creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (id_apoyo, sha256)
);
COMMIT;


-- Delivery receipt signature field.

-- Migración: Agregar firma de recepción a apoya_a
-- Esta migración agrega la columna firma_recepcion para registrar
-- el nombre de quien recibe la ayuda al confirmar la entrega.

ALTER TABLE apoya_a
ADD COLUMN IF NOT EXISTS firma_recepcion VARCHAR(150) NULL;

-- Beneficiary document fields.

-- Migración: Agregar campos de documentación complementaria y foto de perfil a beneficiario_ayuda_ficha
-- Esta migración agrega columnas para tracking de documentos personales (carnet, factura)
-- y foto de perfil del beneficiario.

ALTER TABLE beneficiario_ayuda_ficha
ADD COLUMN IF NOT EXISTS tipo_documento_complementario VARCHAR(50) NULL,
ADD COLUMN IF NOT EXISTS documento_complementario VARCHAR(100) NULL,
ADD COLUMN IF NOT EXISTS foto_perfil TEXT NULL;

-- Activity signup constraints.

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


-- Donation pickup and warehouse schema.

BEGIN;

-- 1. Soporte para donación anónima
ALTER TABLE donacion
    ADD COLUMN IF NOT EXISTS es_anonima BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE donacion
    ALTER COLUMN donante_usuario_id DROP NOT NULL;

ALTER TABLE donacion
    DROP CONSTRAINT IF EXISTS chk_donacion_donante_o_anonima;

ALTER TABLE donacion
    ADD CONSTRAINT chk_donacion_donante_o_anonima
    CHECK (es_anonima = TRUE OR donante_usuario_id IS NOT NULL);

-- 2. Catálogo de estantes y ubicaciones del almacén
CREATE TABLE IF NOT EXISTS almacen_estante (
    id_estante     SERIAL PRIMARY KEY,
    codigo         VARCHAR(20)  NOT NULL UNIQUE,
    nombre         VARCHAR(100) NOT NULL,
    pasillo        VARCHAR(40)  NOT NULL,
    nivel          VARCHAR(30)  NOT NULL,
    tipo_permitido VARCHAR(15)  NOT NULL DEFAULT 'TODOS'
                   CHECK (tipo_permitido IN ('ALIMENTO', 'MATERIAL', 'TODOS')),
    capacidad_ref  VARCHAR(80),
    activo         BOOLEAN      NOT NULL DEFAULT TRUE
);

ALTER TABLE inventario
    ADD COLUMN IF NOT EXISTS id_estante INT REFERENCES almacen_estante(id_estante) ON DELETE SET NULL;

ALTER TABLE inventario
    ADD COLUMN IF NOT EXISTS posicion_detalle VARCHAR(80);

CREATE INDEX IF NOT EXISTS idx_inventario_estante ON inventario(id_estante);

-- 3. Recojo presencial (mapa, voluntario asignado, carga y transporte tarifas Bolivia)
CREATE TABLE IF NOT EXISTS donacion_recojo (
    id_recojo             SERIAL PRIMARY KEY,
    id_donacion           INT NOT NULL UNIQUE REFERENCES donacion(id_donacion) ON DELETE CASCADE,
    voluntario_usuario_id INT REFERENCES voluntario(id_usuario) ON DELETE RESTRICT,
    direccion_recojo      VARCHAR(255) NOT NULL,
    fecha_programada      DATE NOT NULL DEFAULT CURRENT_DATE,
    hora_inicio           TIME NOT NULL DEFAULT TIME '09:00',
    hora_fin              TIME NOT NULL DEFAULT TIME '18:00',
    latitud               DECIMAL(10,8),
    longitud              DECIMAL(11,8),
    descripcion_carga     VARCHAR(255) NOT NULL,
    tamano_carga          VARCHAR(20)  NOT NULL DEFAULT 'PEQUENO'
                          CHECK (tamano_carga IN ('PEQUENO', 'MEDIANO', 'GRANDE_PESADO')),
    tipo_transporte       VARCHAR(25)  NOT NULL DEFAULT 'TRANSPORTE_PROPIO'
                          CHECK (tipo_transporte IN (
                              'TRANSPORTE_PROPIO',
                              'BICICLETA',
                              'SCOOTER',
                              'MINIBUS_CORTO',
                              'MINIBUS_LARGO',
                              'TRUFI',
                              'TAXI',
                              'CAMION',
                              'OTRO'
                          )),
    costo_transporte_bob  NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (costo_transporte_bob >= 0),
    financiado_por        VARCHAR(15)   NOT NULL DEFAULT 'NINGUNO'
                          CHECK (financiado_por IN ('NINGUNO', 'DONANTE', 'ASOCIACION')),
    estado_recojo         VARCHAR(20)   NOT NULL DEFAULT 'PENDIENTE'
                          CHECK (estado_recojo IN ('PENDIENTE', 'EN_CAMINO', 'RECOGIDA', 'ENTREGADA_ALMACEN')),
    fecha_recojo          TIMESTAMP,
    observaciones         TEXT,
    CONSTRAINT chk_recojo_coords CHECK (
        (latitud  IS NULL OR latitud  BETWEEN -90 AND 90) AND
        (longitud IS NULL OR longitud BETWEEN -180 AND 180)
    ),
    CONSTRAINT chk_recojo_propio_sin_costo CHECK (
        tipo_transporte NOT IN ('TRANSPORTE_PROPIO', 'BICICLETA', 'SCOOTER')
        OR (costo_transporte_bob = 0 AND financiado_por = 'NINGUNO')
    )
);

CREATE INDEX IF NOT EXISTS idx_donacion_recojo_voluntario ON donacion_recojo(voluntario_usuario_id);
CREATE INDEX IF NOT EXISTS idx_donacion_recojo_estado     ON donacion_recojo(estado_recojo);

-- 4. Gastos de recojo descontados del fondo de donaciones económicas (BOB)
CREATE TABLE IF NOT EXISTS donacion_gasto_recojo (
    id_gasto                  SERIAL PRIMARY KEY,
    id_recojo                 INT NOT NULL UNIQUE REFERENCES donacion_recojo(id_recojo) ON DELETE RESTRICT,
    id_donacion               INT NOT NULL REFERENCES donacion(id_donacion) ON DELETE RESTRICT,
    voluntario_usuario_id     INT REFERENCES voluntario(id_usuario) ON DELETE RESTRICT,
    monto_bob                 NUMERIC(10,2) NOT NULL CHECK (monto_bob > 0),
    descripcion               VARCHAR(300)  NOT NULL,
    registrado_por_usuario_id INT NOT NULL REFERENCES usuario(id_usuario) ON DELETE RESTRICT,
    fecha_gasto               TIMESTAMP NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz')
);

CREATE INDEX IF NOT EXISTS idx_gasto_recojo_fecha ON donacion_gasto_recojo(fecha_gasto DESC);

COMMIT;


-- Deliveries and inventory triggers.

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


-- Aid workflow schema adjustments.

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


-- Beneficiary document review fields.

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


-- Beneficiary review states.

BEGIN;

ALTER TABLE beneficiario
  DROP CONSTRAINT IF EXISTS beneficiario_estado_check;

ALTER TABLE beneficiario
  ADD CONSTRAINT beneficiario_estado_check
  CHECK (estado IN ('Pendiente','Verificado','Rechazado','Corregir'));

COMMIT;


-- Beneficiary review history.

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


-- Pickup schedule fields.

-- Fecha y rango horario obligatorio informado por el donante para coordinar el recojo.
ALTER TABLE donacion_recojo ADD COLUMN IF NOT EXISTS fecha_programada DATE;
ALTER TABLE donacion_recojo ADD COLUMN IF NOT EXISTS hora_inicio TIME;
ALTER TABLE donacion_recojo ADD COLUMN IF NOT EXISTS hora_fin TIME;
-- Compatibilidad con recojos ya registrados antes de esta migración.
UPDATE donacion_recojo SET fecha_programada = COALESCE(fecha_programada, CURRENT_DATE),
  hora_inicio = COALESCE(hora_inicio, TIME '09:00'), hora_fin = COALESCE(hora_fin, TIME '18:00');
ALTER TABLE donacion_recojo ALTER COLUMN fecha_programada SET NOT NULL;
ALTER TABLE donacion_recojo ALTER COLUMN hora_inicio SET NOT NULL;
ALTER TABLE donacion_recojo ALTER COLUMN hora_fin SET NOT NULL;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_recojo_horario') THEN
    ALTER TABLE donacion_recojo ADD CONSTRAINT chk_recojo_horario CHECK (hora_fin > hora_inicio);
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS idx_recojo_disponibilidad ON donacion_recojo(fecha_programada, hora_inicio, hora_fin, estado_recojo);


-- Activity collection integration.

-- =============================================================================
-- SPRINT 3 / INTEGRACIÓN: ACTIVIDADES, RECOLECCIÓN Y SOLICITUDES DE AYUDA
-- =============================================================================
-- Migración ADITIVA e IDEMPOTENTE. No elimina tablas, columnas ni datos.
--
-- Objetivos:
--   1. Ubicación geográfica de la actividad (latitud/longitud) para el mapa.
--   2. Marca de actividad de recolección a domicilio (gestionada desde
--      Actividades y generada al registrar una donación con recojo).
--   3. Fotografías de la actividad (tabla nueva, archivos en disco).
--   4. Integridad referencial actividad.solicitud_ayuda_id -> solicitud_ayuda.
--
-- Compatible con bases nuevas (docker-entrypoint-initdb.d ejecuta los .sql en
-- orden alfabético) y con bases existentes (ejecutar este archivo una vez).
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. UBICACIÓN Y RECOLECCIÓN
-- -----------------------------------------------------------------------------
ALTER TABLE actividad ADD COLUMN IF NOT EXISTS latitud  DECIMAL(10,8);
ALTER TABLE actividad ADD COLUMN IF NOT EXISTS longitud DECIMAL(11,8);
ALTER TABLE actividad ADD COLUMN IF NOT EXISTS es_recoleccion BOOLEAN NOT NULL DEFAULT FALSE;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
         WHERE conname = 'chk_actividad_coordenadas'
           AND conrelid = 'actividad'::regclass
    ) THEN
        ALTER TABLE actividad
            ADD CONSTRAINT chk_actividad_coordenadas CHECK (
                (latitud  IS NULL OR latitud  BETWEEN -90 AND 90) AND
                (longitud IS NULL OR longitud BETWEEN -180 AND 180) AND
                ((latitud IS NULL) = (longitud IS NULL))
            );
    END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 2. FOTOGRAFÍAS DE ACTIVIDADES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS actividad_foto (
    id_foto                 SERIAL PRIMARY KEY,
    id_actividad            INT NOT NULL REFERENCES actividad(id_actividad) ON DELETE CASCADE,
    nombre_original         VARCHAR(255) NOT NULL,
    clave_almacenamiento    VARCHAR(500) NOT NULL UNIQUE,
    mime_type               VARCHAR(80)  NOT NULL
                            CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
    tamanio_bytes           INT NOT NULL CHECK (tamanio_bytes > 0 AND tamanio_bytes <= 5242880),
    subido_por_usuario_id   INT NOT NULL REFERENCES usuario(id_usuario) ON DELETE RESTRICT,
    fecha_subida            TIMESTAMP NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz')
);

CREATE INDEX IF NOT EXISTS idx_actividad_foto_actividad
    ON actividad_foto(id_actividad);
CREATE INDEX IF NOT EXISTS idx_actividad_recoleccion
    ON actividad(es_recoleccion) WHERE es_recoleccion;
CREATE INDEX IF NOT EXISTS idx_actividad_solicitud
    ON actividad(solicitud_ayuda_id) WHERE solicitud_ayuda_id IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 3. INTEGRIDAD ACTIVIDAD -> SOLICITUD DE AYUDA
-- -----------------------------------------------------------------------------
-- Normaliza únicamente referencias huérfanas (no borra actividades). Si la
-- tabla de solicitudes aún no existe en una base parcial, se omite el bloque.
DO $$
BEGIN
    IF to_regclass('public.solicitud_ayuda') IS NOT NULL THEN
        UPDATE actividad a
           SET solicitud_ayuda_id = NULL
         WHERE a.solicitud_ayuda_id IS NOT NULL
           AND NOT EXISTS (
               SELECT 1 FROM solicitud_ayuda s
                WHERE s.id_solicitud = a.solicitud_ayuda_id
           );

        IF NOT EXISTS (
            SELECT 1 FROM pg_constraint
             WHERE conname = 'fk_actividad_solicitud_ayuda'
               AND conrelid = 'actividad'::regclass
        ) THEN
            ALTER TABLE actividad
                ADD CONSTRAINT fk_actividad_solicitud_ayuda
                FOREIGN KEY (solicitud_ayuda_id)
                REFERENCES solicitud_ayuda(id_solicitud)
                ON DELETE SET NULL;
        END IF;
    END IF;
END $$;

COMMIT;


-- Internal notifications, volunteer status and reports.

-- =============================================================================
-- SPRINT 6 (Grupo 15): NOTIFICACIONES INTERNAS, BAJA DE VOLUNTARIOS Y REPORTES
-- =============================================================================
-- Compatible con pgAdmin 4 (Query Tool) y con Docker (database/ se ejecuta al
-- crear el volumen por primera vez).
--
-- * Es IDEMPOTENTE: se puede ejecutar varias veces sin romper nada.
-- * Es ADITIVO: no borra tablas ni datos existentes.
-- * Includes the base schema, mail tables, and delivery dependencies above.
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
        IF current_setting('app.seed_mode', TRUE) = 'on' THEN
            RETURN NEW;
        END IF;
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
        IF current_setting('app.seed_mode', TRUE) = 'on' THEN
            RETURN NEW;
        END IF;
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
        IF current_setting('app.seed_mode', TRUE) = 'on' THEN
            RETURN NEW;
        END IF;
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
        IF current_setting('app.seed_mode', TRUE) = 'on' THEN
            RETURN NEW;
        END IF;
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
        IF current_setting('app.seed_mode', TRUE) = 'on' THEN
            RETURN NEW;
        END IF;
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


-- Volunteer ratings and blocking.

-- =============================================================================
-- FASE 4: Calificaciones y Gestión de Voluntarios Bloqueados
-- =============================================================================
-- Migración ADITIVA e IDEMPOTENTE. No elimina tablas, columnas ni datos.
-- =============================================================================

-- 1. AÑADIR campo calificacion a la tabla participa
--    Se almacena la calificación 1-5 que el admin/coord entrega tras registrar asistencia.
--    NULL = aún no calificado. Se evita calificar voluntarios que no asistieron.
ALTER TABLE participa ADD COLUMN IF NOT EXISTS calificacion SMALLINT;
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
         WHERE conname = 'chk_participa_calificacion_rango'
           AND conrelid = 'participa'::regclass
    ) THEN
        ALTER TABLE participa
            ADD CONSTRAINT chk_participa_calificacion_rango
            CHECK (calificacion IS NULL OR (calificacion >= 1 AND calificacion <= 5));
    END IF;
END $$;

-- 7. AÑADIR campo justificada a la tabla participa
--    TRUE = ausencia justificada, FALSE = ausencia injustificada (por defecto FALSE)
--    Se utiliza para el bloqueo automático después de 3 inasistencias injustificadas
ALTER TABLE participa ADD COLUMN IF NOT EXISTS justificada BOOLEAN NOT NULL DEFAULT FALSE;

-- 8. TABLA DE NOTIFICACIONES PERSISTENTES
--    Almacena notificaciones para bloqueo, desbloqueo, aprobación de inscripciones, etc.
--    Cada notificación se dirige a un usuario específico y tiene estado de lectura.
CREATE TABLE IF NOT EXISTS notificaciones (
    id_notificacion      BIGSERIAL PRIMARY KEY,
    usuario_id          INT         NOT NULL,
    tipo                VARCHAR(30) NOT NULL,        -- 'bloqueo_manual', 'bloqueo_automatico', 'desbloqueo', 'inscripcion_aprobada', 'inscripcion_rechazada'
    titulo              VARCHAR(100) NOT NULL,
    mensaje             TEXT        NOT NULL,
    leida               BOOLEAN     NOT NULL DEFAULT FALSE,
    fecha_creacion      TIMESTAMP   NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz'),
    usuario_creador_id  INT,
    CONSTRAINT fk_notificaciones_usuario FOREIGN KEY (usuario_id) REFERENCES usuario(id_usuario) ON DELETE CASCADE,
    CONSTRAINT fk_notificaciones_creador FOREIGN KEY (usuario_creador_id) REFERENCES usuario(id_usuario) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_notificaciones_usuario ON notificaciones(usuario_id);
CREATE INDEX IF NOT EXISTS idx_notificaciones_leida ON notificaciones(leida, fecha_creacion DESC);
CREATE INDEX IF NOT EXISTS idx_notificaciones_tipo ON notificaciones(tipo);

-- 2. AÑADIR campos de bloqueo a la tabla voluntario
--    tipo_bloqueo: 'MANUAL' | 'AUTOMATICO'
--    motivo_bloqueo: texto libre explicando el bloqueo
ALTER TABLE voluntario ADD COLUMN IF NOT EXISTS bloqueado BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE voluntario ADD COLUMN IF NOT EXISTS motivo_bloqueo TEXT;
ALTER TABLE voluntario ADD COLUMN IF NOT EXISTS tipo_bloqueo VARCHAR(20)
    CHECK (tipo_bloqueo IS NULL OR tipo_bloqueo IN ('MANUAL', 'AUTOMATICO'));

-- 3. Índices para consultas frecuentes de voluntarios bloqueados
CREATE INDEX IF NOT EXISTS idx_voluntario_bloqueado ON voluntario(bloqueado);
CREATE INDEX IF NOT EXISTS idx_voluntario_tipo_bloqueo ON voluntario(tipo_bloqueo);

-- 4. Restricción: un voluntario bloqueado no debe poder inscribirse a actividades.
--    Esto se hará en el nivel de aplicación (servicio), pero el índice ayuda.
--    Nota: No se agrega restricción FORIGN KEY que impida INSERT en participa
--    porque el voluntario ya estaba inscrito antes del bloqueo; la restricción es
--    lógica en el servicio para bloquear nuevas inscripciones.

-- 5. Historial: registra cuándo y por qué se bloqueó/desbloqueó.
--    Usamos la tabla historial_voluntario ya existente para registrar el cambio de estado.
--    Los triggers existentes capturaran este cambio automaticamente.

-- 6. Verificar que el trigger de promoción de voluntario todavía funcione correctamente
--    con el nuevo campo bloqueado. El trigger fn_promover_voluntario_por_asistencia
--    debe verificar que el voluntario no esté bloqueado antes de crear su perfil.
--    (Este ajuste fino se hará en el paso 3 del servicio).

-- End of volunteer ratings and blocking schema.
-- Ejecutar después contra la base de datos real.
-- Esta migración es additiva y idempotente (usa IF NOT EXISTS / ADD COLUMN IF NOT EXISTS).