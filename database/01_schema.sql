-- =========================================================
-- 01_schema.sql
-- Esquema definitivo consolidado (bd_donaciones_voluntariado)
-- Incluye tablas, secuencias, llaves primarias/foráneas,
-- restricciones CHECK/UNIQUE e índices.
-- =========================================================

-- =========================================================
-- MÓDULO 1: GESTIÓN DE USUARIOS
-- Herencia 1:1 con especialización solapada: un usuario puede
-- ser donante, voluntario y/o beneficiario a la vez.
-- =========================================================

-- 1. USUARIO (cuenta)
CREATE TABLE IF NOT EXISTS usuario (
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
CREATE TABLE IF NOT EXISTS administrador (
    id_usuario INT PRIMARY KEY,
    CONSTRAINT fk_admin_usuario FOREIGN KEY (id_usuario)
        REFERENCES usuario(id_usuario) ON DELETE CASCADE
);

-- 3. DONANTE (se crea automáticamente al registrarse)
CREATE TABLE IF NOT EXISTS donante (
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
CREATE TABLE IF NOT EXISTS voluntario (
    id_usuario     INT PRIMARY KEY,
    habilidades    TEXT[] NOT NULL DEFAULT '{}',
    disponibilidad VARCHAR(100) NOT NULL,
    fecha_registro TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    es_coordinador BOOLEAN NOT NULL DEFAULT FALSE,
    estado         VARCHAR(20) NOT NULL DEFAULT 'Pendiente'
                   CONSTRAINT chk_voluntario_estado
                   CHECK (estado IN ('Pendiente', 'Aprobado', 'Rechazado', 'Baja')),
    revisado_por   INT,            -- coordinador que aprobó/rechazó
    fecha_revision TIMESTAMP,
    motivo_rechazo TEXT,
    fecha_baja     TIMESTAMP,
    motivo_baja    TEXT,
    dado_baja_por  INT,
    bloqueado      BOOLEAN NOT NULL DEFAULT FALSE,
    motivo_bloqueo TEXT,
    tipo_bloqueo   VARCHAR(20)
                   CHECK (tipo_bloqueo IS NULL OR tipo_bloqueo IN ('MANUAL', 'AUTOMATICO')),
    CONSTRAINT fk_voluntario_usuario FOREIGN KEY (id_usuario)
        REFERENCES usuario(id_usuario) ON DELETE CASCADE,
    CONSTRAINT fk_voluntario_revisor FOREIGN KEY (revisado_por)
        REFERENCES usuario(id_usuario) ON DELETE SET NULL,
    CONSTRAINT fk_voluntario_dado_baja_por FOREIGN KEY (dado_baja_por)
        REFERENCES usuario(id_usuario) ON DELETE SET NULL,
    -- solo un voluntario aprobado puede ser coordinador
    CONSTRAINT chk_coordinador_aprobado
        CHECK (NOT es_coordinador OR estado = 'Aprobado'),
    -- nadie aprueba su propia solicitud
    CONSTRAINT chk_voluntario_no_autoaprobacion
        CHECK (revisado_por IS NULL OR revisado_por <> id_usuario)
);

-- 5. BENEFICIARIO (la solicitud la verifica el administrador)
CREATE TABLE IF NOT EXISTS beneficiario (
    id_usuario        INT PRIMARY KEY,
    tipo_beneficiario VARCHAR(30) NOT NULL
                      CHECK (tipo_beneficiario IN ('Persona','Familia','Institucion')),
    documento         VARCHAR(30) NOT NULL UNIQUE,  -- CI, NIT o Personería Jurídica
    direccion         VARCHAR(255) NOT NULL,
    necesidad         VARCHAR(150) NOT NULL,
    descripcion       TEXT,
    estado            VARCHAR(20) NOT NULL DEFAULT 'Pendiente'
                      CONSTRAINT beneficiario_estado_check
                      CHECK (estado IN ('Pendiente','Verificado','Rechazado','Corregir')),
    revisado_por      INT,           -- admin que verificó/rechazó
    fecha_revision    TIMESTAMP,
    motivo_rechazo    TEXT,
    latitud           DOUBLE PRECISION CHECK (latitud BETWEEN -90 AND 90),
    longitud          DOUBLE PRECISION CHECK (longitud BETWEEN -180 AND 180),
    CONSTRAINT fk_beneficiario_usuario FOREIGN KEY (id_usuario)
        REFERENCES usuario(id_usuario) ON DELETE CASCADE,
    CONSTRAINT fk_beneficiario_revisor FOREIGN KEY (revisado_por)
        REFERENCES usuario(id_usuario) ON DELETE SET NULL,
    -- nadie verifica su propia solicitud
    CONSTRAINT chk_beneficiario_no_autoaprobacion
        CHECK (revisado_por IS NULL OR revisado_por <> id_usuario)
);

-- ÍNDICES MÓDULO 1
CREATE INDEX IF NOT EXISTS idx_usuario_estado           ON usuario(estado);
CREATE INDEX IF NOT EXISTS idx_voluntario_estado        ON voluntario(estado);
CREATE INDEX IF NOT EXISTS idx_voluntario_bloqueado     ON voluntario(bloqueado);
CREATE INDEX IF NOT EXISTS idx_voluntario_tipo_bloqueo  ON voluntario(tipo_bloqueo);
CREATE INDEX IF NOT EXISTS idx_beneficiario_documento   ON beneficiario(documento);
CREATE INDEX IF NOT EXISTS idx_beneficiario_estado      ON beneficiario(estado);

-- =========================================================
-- MÓDULO 2: GESTIÓN DE DONACIONES, INVENTARIO Y CAMPAÑAS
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

-- 2. SECUENCIAS DE NUMERACIÓN
CREATE SEQUENCE IF NOT EXISTS donacion_codigo_seq;
CREATE SEQUENCE IF NOT EXISTS comprobante_donacion_seq;

-- 3. CAMPAÑA (Módulo 3, creada antes de donacion para FK directa)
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

-- 4. DONACIÓN (tabla principal, incluye soporte para donación anónima)
CREATE TABLE IF NOT EXISTS donacion (
    id_donacion               SERIAL PRIMARY KEY,
    codigo                    VARCHAR(20)   NOT NULL UNIQUE,
    donante_usuario_id        INT,
    es_anonima                BOOLEAN       NOT NULL DEFAULT FALSE,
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
    CONSTRAINT fk_donacion_campana
        FOREIGN KEY (campana_id) REFERENCES campana(id_campana) ON DELETE SET NULL,
    CONSTRAINT chk_donacion_donante_o_anonima
        CHECK (es_anonima = TRUE OR donante_usuario_id IS NOT NULL),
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

-- 5. DETALLES POR TIPO (1:1 con donacion)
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

-- 6. ASIGNACIÓN DE DONACIONES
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

-- 7. RECEPCIÓN DE DONACIONES
CREATE TABLE IF NOT EXISTS donacion_recepciones (
    id_recepcion            SERIAL PRIMARY KEY,
    donacion_id             INT           NOT NULL REFERENCES donacion(id_donacion) ON DELETE RESTRICT,
    tipo_recepcion          VARCHAR(10)   NOT NULL CHECK (tipo_recepcion IN ('DINERO', 'BIEN')),
    cantidad_declarada      NUMERIC(14,2) NOT NULL CHECK (cantidad_declarada > 0),
    cantidad_aceptada       NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (cantidad_aceptada >= 0),
    metodo_pago             VARCHAR(15),
    referencia              VARCHAR(120),
    fecha_recepcion         TIMESTAMP     NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz'),
    recibido_por_usuario_id INT           NOT NULL REFERENCES usuario(id_usuario) ON DELETE RESTRICT,
    estado                  VARCHAR(12)   NOT NULL CHECK (estado IN ('ACEPTADA', 'PARCIAL', 'RECHAZADA')),
    observaciones           TEXT,
    motivo_rechazo          TEXT,
    CONSTRAINT chk_recepcion_aceptada_menor_declarada
        CHECK (cantidad_aceptada <= cantidad_declarada),
    CONSTRAINT chk_recepcion_metodo_dinero
        CHECK (tipo_recepcion <> 'DINERO' OR metodo_pago IN ('EFECTIVO', 'TRANSFERENCIA', 'DEPOSITO', 'QR'))
);

-- 8. COMPROBANTE DE DONACIÓN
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

-- 9. AUDITORÍA (append-only)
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

-- 10. INVENTARIO CENTRAL, ENTREGAS Y FOTOGRAFÍAS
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
    id_estante          INT REFERENCES almacen_estante(id_estante) ON DELETE SET NULL,
    posicion_detalle    VARCHAR(80),
    estado              VARCHAR(15) NOT NULL DEFAULT 'DISPONIBLE'
                        CHECK (estado IN ('DISPONIBLE','AGOTADO','BLOQUEADO')),
    CONSTRAINT chk_inventario_saldo CHECK (cantidad_disponible <= cantidad_ingresada),
    CONSTRAINT uq_inventario_origen UNIQUE (id_inventario, id_donacion)
);

CREATE TABLE IF NOT EXISTS entrega_donacion (
    id_entrega             SERIAL PRIMARY KEY,
    fecha_entrega          TIMESTAMP NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz'),
    lugar_entrega          VARCHAR(180) NOT NULL,
    responsable_usuario_id INT NOT NULL REFERENCES administrador(id_usuario) ON DELETE RESTRICT,
    observaciones          TEXT,
    estado                 VARCHAR(12) NOT NULL DEFAULT 'REGISTRADA'
                           CHECK (estado IN ('REGISTRADA','ANULADA'))
);

CREATE TABLE IF NOT EXISTS inventario_destino (
    id_destino                SERIAL PRIMARY KEY,
    id_inventario             INT NOT NULL,
    id_donacion               INT NOT NULL,
    campana_id                INT,
    solicitud_ayuda_id        INT,
    id_asignacion             INT REFERENCES asignacion_donacion(id_asignacion) ON DELETE RESTRICT,
    id_entrega                INT REFERENCES entrega_donacion(id_entrega) ON DELETE RESTRICT,
    cantidad                  NUMERIC(14,2) NOT NULL CHECK (cantidad > 0),
    fecha_salida              TIMESTAMP NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz'),
    registrado_por_usuario_id INT NOT NULL REFERENCES administrador(id_usuario) ON DELETE RESTRICT,
    observaciones             TEXT,
    estado                    VARCHAR(12) NOT NULL DEFAULT 'REGISTRADA'
                              CHECK (estado IN ('REGISTRADA','ANULADA')),
    CONSTRAINT fk_inventario_destino_origen FOREIGN KEY (id_inventario,id_donacion)
        REFERENCES inventario(id_inventario,id_donacion) ON DELETE RESTRICT,
    CONSTRAINT fk_inventario_destino_campana FOREIGN KEY (campana_id)
        REFERENCES campana(id_campana) ON DELETE RESTRICT,
    CONSTRAINT chk_inventario_destino_unico CHECK (
        (campana_id IS NOT NULL AND solicitud_ayuda_id IS NULL
         AND id_asignacion IS NULL AND id_entrega IS NULL) OR
        (campana_id IS NULL AND solicitud_ayuda_id IS NOT NULL
         AND id_asignacion IS NULL AND id_entrega IS NULL) OR
        (campana_id IS NULL AND solicitud_ayuda_id IS NULL
         AND id_asignacion IS NOT NULL AND id_entrega IS NOT NULL)
    )
);

CREATE TABLE IF NOT EXISTS donacion_fotos (
    id_foto               SERIAL PRIMARY KEY,
    id_donacion           INT NOT NULL REFERENCES donacion(id_donacion) ON DELETE RESTRICT,
    nombre_original       VARCHAR(255) NOT NULL,
    clave_almacenamiento  VARCHAR(500) NOT NULL UNIQUE,
    mime_type             VARCHAR(80) NOT NULL CHECK (mime_type IN ('image/jpeg','image/png','image/webp')),
    tamanio_bytes         INT NOT NULL CHECK (tamanio_bytes > 0 AND tamanio_bytes <= 5242880),
    subido_por_usuario_id INT NOT NULL REFERENCES usuario(id_usuario) ON DELETE RESTRICT,
    fecha_subida          TIMESTAMP NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz')
);

-- 11. RECOJO PRESENCIAL Y GASTOS DE RECOJO (BOLIVIA)
CREATE TABLE IF NOT EXISTS donacion_recojo (
    id_recojo             SERIAL PRIMARY KEY,
    id_donacion           INT NOT NULL UNIQUE REFERENCES donacion(id_donacion) ON DELETE CASCADE,
    voluntario_usuario_id INT REFERENCES voluntario(id_usuario) ON DELETE RESTRICT,
    direccion_recojo      VARCHAR(255) NOT NULL,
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

-- ÍNDICES MÓDULO 2
CREATE INDEX IF NOT EXISTS idx_donacion_donante             ON donacion(donante_usuario_id);
CREATE INDEX IF NOT EXISTS idx_donacion_voluntario          ON donacion(voluntario_usuario_id);
CREATE INDEX IF NOT EXISTS idx_donacion_tipo                ON donacion(tipo_donacion);
CREATE INDEX IF NOT EXISTS idx_donacion_estado              ON donacion(estado);
CREATE INDEX IF NOT EXISTS idx_donacion_fecha               ON donacion(fecha_donacion DESC);
CREATE INDEX IF NOT EXISTS idx_donacion_campana             ON donacion(campana_id) WHERE campana_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_asignacion_donacion          ON asignacion_donacion(donacion_id);
CREATE INDEX IF NOT EXISTS idx_asignacion_benef             ON asignacion_donacion(beneficiario_usuario_id);
CREATE INDEX IF NOT EXISTS idx_asignacion_activas           ON asignacion_donacion(donacion_id) WHERE estado = 'ACTIVA';
CREATE INDEX IF NOT EXISTS idx_donacion_recepciones_don     ON donacion_recepciones(donacion_id, fecha_recepcion DESC);
CREATE UNIQUE INDEX IF NOT EXISTS uq_donacion_recepcion_ref
    ON donacion_recepciones(donacion_id, referencia) WHERE referencia IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_auditoria_donacion           ON auditoria_donacion(donacion_id, fecha_hora DESC);
CREATE INDEX IF NOT EXISTS idx_inventario_donacion          ON inventario(id_donacion);
CREATE INDEX IF NOT EXISTS idx_inventario_estado            ON inventario(estado, fecha_ingreso DESC);
CREATE INDEX IF NOT EXISTS idx_inventario_estante           ON inventario(id_estante);
CREATE INDEX IF NOT EXISTS idx_inventario_destino_donacion  ON inventario_destino(id_donacion);
CREATE INDEX IF NOT EXISTS idx_inventario_destino_campana   ON inventario_destino(campana_id) WHERE campana_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_inventario_destino_solicitud ON inventario_destino(solicitud_ayuda_id) WHERE solicitud_ayuda_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_inventario_destino_asignacion ON inventario_destino(id_asignacion) WHERE id_asignacion IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_inventario_destino_entrega   ON inventario_destino(id_entrega) WHERE id_entrega IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_entrega_donacion_fecha       ON entrega_donacion(fecha_entrega DESC);
CREATE INDEX IF NOT EXISTS idx_donacion_fotos_donacion      ON donacion_fotos(id_donacion);
CREATE INDEX IF NOT EXISTS idx_donacion_recojo_voluntario   ON donacion_recojo(voluntario_usuario_id);
CREATE INDEX IF NOT EXISTS idx_donacion_recojo_estado       ON donacion_recojo(estado_recojo);
CREATE INDEX IF NOT EXISTS idx_gasto_recojo_fecha           ON donacion_gasto_recojo(fecha_gasto DESC);

-- =========================================================
-- MÓDULO 5 (PARTE 1): BENEFICIARIOS Y SOLICITUDES DE AYUDA
-- (creada antes de actividad para FK directa)
-- =========================================================

CREATE TABLE IF NOT EXISTS beneficiario_ayuda_ficha (
    id_usuario                    INT PRIMARY KEY REFERENCES beneficiario(id_usuario),
    tipo_documento                VARCHAR(25) NOT NULL CHECK (tipo_documento IN ('CI','NIT','Pasaporte','Personeria juridica')),
    tipo_documento_complementario VARCHAR(50) NULL,
    documento_complementario      VARCHAR(100) NULL,
    foto_perfil                   TEXT NULL
);

CREATE TABLE IF NOT EXISTS solicitud_ayuda (
    id_solicitud            SERIAL PRIMARY KEY,
    beneficiario_usuario_id INT NOT NULL REFERENCES beneficiario(id_usuario),
    tipo_ayuda              VARCHAR(30) NOT NULL CHECK (tipo_ayuda IN ('Alimentaria','Material','Economica','Salud','Vivienda','Educacion','Otra')),
    descripcion             TEXT NOT NULL CHECK (length(trim(descripcion)) BETWEEN 10 AND 4000),
    prioridad               VARCHAR(10) NOT NULL CHECK (prioridad IN ('Baja','Media','Alta')),
    fecha_solicitud         DATE NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz')::date,
    estado                  VARCHAR(15) NOT NULL DEFAULT 'Pendiente' CHECK (estado IN ('Pendiente','Aprobada','Rechazada')),
    creado_por              INT NOT NULL REFERENCES usuario(id_usuario),
    creado_en               TIMESTAMPTZ NOT NULL DEFAULT now(),
    actualizado_en          TIMESTAMPTZ NOT NULL DEFAULT now(),
    version                 INT NOT NULL DEFAULT 1,
    UNIQUE (id_solicitud, beneficiario_usuario_id)
);

CREATE INDEX IF NOT EXISTS idx_solicitud_ayuda_beneficiario ON solicitud_ayuda(beneficiario_usuario_id, estado);

CREATE TABLE IF NOT EXISTS evaluacion_ayuda (
    id_evaluacion    SERIAL PRIMARY KEY,
    id_solicitud     INT NOT NULL REFERENCES solicitud_ayuda(id_solicitud),
    administrador_id INT NOT NULL REFERENCES administrador(id_usuario),
    estado           VARCHAR(15) NOT NULL CHECK (estado IN ('Pendiente','Aprobada','Rechazada')),
    observaciones    TEXT NOT NULL CHECK (length(trim(observaciones)) BETWEEN 5 AND 2000),
    fecha            TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =========================================================
-- MÓDULO 3: GESTIÓN DE CAMPAÑAS Y ACTIVIDADES
-- =========================================================

-- 1. ACTIVIDAD
CREATE TABLE IF NOT EXISTS actividad (
    id_actividad          SERIAL PRIMARY KEY,
    nombre                VARCHAR(150) NOT NULL,
    descripcion           TEXT,
    fecha                 DATE NOT NULL,
    hora_inicio           TIME NOT NULL,
    hora_fin              TIME NOT NULL,
    lugar                 VARCHAR(255) NOT NULL,
    max_voluntarios       INT NOT NULL CHECK (max_voluntarios > 0),
    tipo_actividad        VARCHAR(30) NOT NULL DEFAULT 'CAMPANA'
                          CHECK (tipo_actividad IN ('CAMPANA', 'SOLICITUD_AYUDA', 'INVENTARIO', 'GENERAL')),
    solicitud_ayuda_id    INT DEFAULT NULL,
    id_donacion           INT DEFAULT NULL,
    estado                VARCHAR(20) NOT NULL DEFAULT 'Planificada'
                          CHECK (estado IN ('Planificada', 'En_Curso', 'Finalizada', 'Cancelada')),
    creado_por_usuario_id INT NOT NULL,
    fecha_creacion        TIMESTAMP NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz'),
    fecha_actualizacion   TIMESTAMP NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz'),
    latitud               DECIMAL(10,8),
    longitud              DECIMAL(11,8),
    es_recoleccion        BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT fk_actividad_creador FOREIGN KEY (creado_por_usuario_id)
        REFERENCES usuario(id_usuario) ON DELETE RESTRICT,
    CONSTRAINT fk_actividad_donacion FOREIGN KEY (id_donacion)
        REFERENCES donacion(id_donacion) ON DELETE SET NULL,
    CONSTRAINT fk_actividad_solicitud_ayuda FOREIGN KEY (solicitud_ayuda_id)
        REFERENCES solicitud_ayuda(id_solicitud) ON DELETE SET NULL,
    CONSTRAINT chk_actividad_horas CHECK (hora_fin > hora_inicio),
    CONSTRAINT chk_actividad_coordenadas CHECK (
        (latitud  IS NULL OR latitud  BETWEEN -90 AND 90) AND
        (longitud IS NULL OR longitud BETWEEN -180 AND 180) AND
        ((latitud IS NULL) = (longitud IS NULL))
    )
);

-- 2. ACTIVIDAD_CAMPAÑA (Relación N:M entre Actividad y Campaña)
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

-- 3. FOTOGRAFÍAS DE ACTIVIDADES
CREATE TABLE IF NOT EXISTS actividad_foto (
    id_foto               SERIAL PRIMARY KEY,
    id_actividad          INT NOT NULL REFERENCES actividad(id_actividad) ON DELETE CASCADE,
    nombre_original       VARCHAR(255) NOT NULL,
    clave_almacenamiento  VARCHAR(500) NOT NULL UNIQUE,
    mime_type             VARCHAR(80)  NOT NULL
                          CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
    tamanio_bytes         INT NOT NULL CHECK (tamanio_bytes > 0 AND tamanio_bytes <= 5242880),
    subido_por_usuario_id INT NOT NULL REFERENCES usuario(id_usuario) ON DELETE RESTRICT,
    fecha_subida          TIMESTAMP NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz')
);

-- 4. PARTICIPA (Voluntarios inscritos en Actividades)
CREATE TABLE IF NOT EXISTS participa (
    id_participacion       SERIAL PRIMARY KEY,
    id_voluntario          INT NOT NULL,
    id_actividad           INT NOT NULL,
    fecha_inscripcion      TIMESTAMP NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz'),
    asistio                BOOLEAN NOT NULL DEFAULT FALSE,
    estado                 VARCHAR(20) NOT NULL DEFAULT 'Inscrito'
                           CONSTRAINT chk_participa_estado
                           CHECK (estado IN ('Pendiente', 'Inscrito', 'Confirmado', 'Rechazado', 'Asistio', 'No_Asistio', 'Cancelado')),
    observaciones          TEXT,
    horas_acreditadas      NUMERIC(4,2) NOT NULL DEFAULT 0 CHECK (horas_acreditadas >= 0),
    fecha_asistencia       TIMESTAMP,
    marcado_por_usuario_id INT,
    calificacion           SMALLINT
                           CONSTRAINT chk_participa_calificacion_rango
                           CHECK (calificacion IS NULL OR (calificacion >= 1 AND calificacion <= 5)),
    justificada            BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT fk_participa_usuario FOREIGN KEY (id_voluntario)
        REFERENCES usuario(id_usuario) ON DELETE CASCADE,
    CONSTRAINT fk_participa_actividad FOREIGN KEY (id_actividad)
        REFERENCES actividad(id_actividad) ON DELETE CASCADE,
    CONSTRAINT fk_participa_marcador FOREIGN KEY (marcado_por_usuario_id)
        REFERENCES usuario(id_usuario) ON DELETE SET NULL,
    CONSTRAINT uq_participa_voluntario_actividad UNIQUE (id_voluntario, id_actividad)
);

-- ÍNDICES MÓDULO 3
CREATE INDEX IF NOT EXISTS idx_campana_estado          ON campana(estado);
CREATE INDEX IF NOT EXISTS idx_campana_fechas          ON campana(fecha_inicio, fecha_fin);
CREATE INDEX IF NOT EXISTS idx_actividad_fecha         ON actividad(fecha);
CREATE INDEX IF NOT EXISTS idx_actividad_estado        ON actividad(estado);
CREATE INDEX IF NOT EXISTS idx_actividad_tipo          ON actividad(tipo_actividad);
CREATE INDEX IF NOT EXISTS idx_actividad_recoleccion   ON actividad(es_recoleccion) WHERE es_recoleccion;
CREATE INDEX IF NOT EXISTS idx_actividad_solicitud     ON actividad(solicitud_ayuda_id) WHERE solicitud_ayuda_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_actividad_foto_actividad ON actividad_foto(id_actividad);
CREATE INDEX IF NOT EXISTS idx_actcamp_campana         ON actividad_campana(id_campana);
CREATE INDEX IF NOT EXISTS idx_participa_voluntario    ON participa(id_voluntario);
CREATE INDEX IF NOT EXISTS idx_participa_actividad     ON participa(id_actividad);
CREATE INDEX IF NOT EXISTS idx_participa_estado        ON participa(estado);

-- =========================================================
-- MÓDULO 4: GESTIÓN DE VOLUNTARIOS
-- =========================================================

-- 1. DISPONIBILIDAD_VOLUNTARIO
CREATE TABLE IF NOT EXISTS disponibilidad_voluntario (
    id_disponibilidad SERIAL PRIMARY KEY,
    id_voluntario     INT NOT NULL,
    dia_semana        VARCHAR(15) NOT NULL
                      CHECK (dia_semana IN (
                          'Lunes',
                          'Martes',
                          'Miercoles',
                          'Jueves',
                          'Viernes',
                          'Sabado',
                          'Domingo'
                      )),
    hora_inicio       TIME NOT NULL,
    hora_fin          TIME NOT NULL,
    estado            BOOLEAN NOT NULL DEFAULT TRUE,
    CONSTRAINT fk_disponibilidad_voluntario
        FOREIGN KEY (id_voluntario)
        REFERENCES voluntario(id_usuario)
        ON DELETE CASCADE,
    CONSTRAINT chk_disponibilidad_horas
        CHECK (hora_fin > hora_inicio)
);

-- 2. HISTORIAL_VOLUNTARIO
CREATE TABLE IF NOT EXISTS historial_voluntario (
    id_historial    SERIAL PRIMARY KEY,
    id_voluntario   INT NOT NULL,
    estado_anterior VARCHAR(20),
    estado_nuevo    VARCHAR(20) NOT NULL
                    CONSTRAINT chk_historial_estado_nuevo
                    CHECK (estado_nuevo IN ('Pendiente', 'Aprobado', 'Rechazado', 'Baja')),
    cambiado_por    INT,
    motivo          TEXT,
    fecha_cambio    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_historial_voluntario
        FOREIGN KEY (id_voluntario)
        REFERENCES voluntario(id_usuario)
        ON DELETE CASCADE,
    CONSTRAINT fk_historial_usuario
        FOREIGN KEY (cambiado_por)
        REFERENCES usuario(id_usuario)
        ON DELETE SET NULL,
    CONSTRAINT chk_historial_estado_anterior
        CHECK (estado_anterior IS NULL OR estado_anterior IN ('Pendiente', 'Aprobado', 'Rechazado', 'Baja'))
);

-- 3. VOLUNTARIO_BAJA (historial propio de bajas)
CREATE TABLE IF NOT EXISTS voluntario_baja (
    id_baja                SERIAL PRIMARY KEY,
    id_voluntario          INT NOT NULL REFERENCES usuario(id_usuario) ON DELETE CASCADE,
    dado_baja_por          INT REFERENCES usuario(id_usuario) ON DELETE SET NULL,
    motivo                 TEXT NOT NULL CHECK (length(trim(motivo)) BETWEEN 5 AND 1000),
    fecha_baja             TIMESTAMP NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz'),
    era_coordinador        BOOLEAN NOT NULL DEFAULT FALSE,
    actividades_canceladas INT NOT NULL DEFAULT 0,
    horas_acumuladas       NUMERIC(8,2) NOT NULL DEFAULT 0,
    reactivado_en          TIMESTAMP,
    reactivado_por         INT REFERENCES usuario(id_usuario) ON DELETE SET NULL
);

-- ÍNDICES MÓDULO 4
CREATE INDEX IF NOT EXISTS idx_disponibilidad_voluntario ON disponibilidad_voluntario(id_voluntario);
CREATE INDEX IF NOT EXISTS idx_disponibilidad_dia        ON disponibilidad_voluntario(dia_semana);
CREATE INDEX IF NOT EXISTS idx_historial_voluntario      ON historial_voluntario(id_voluntario);
CREATE INDEX IF NOT EXISTS idx_historial_fecha           ON historial_voluntario(fecha_cambio);
CREATE INDEX IF NOT EXISTS idx_historial_estado          ON historial_voluntario(estado_nuevo);
CREATE INDEX IF NOT EXISTS idx_voluntario_baja_fecha     ON voluntario_baja(fecha_baja DESC);
CREATE INDEX IF NOT EXISTS idx_voluntario_baja_voluntario ON voluntario_baja(id_voluntario);

-- =========================================================
-- MÓDULO 5 (PARTE 2): APOYOS, ADJUNTOS, EVIDENCIAS Y DOCUMENTOS
-- =========================================================

-- Relación CAMPAÑA/ACTIVIDAD–BENEFICIARIO, con trazabilidad a la solicitud.
CREATE TABLE IF NOT EXISTS apoya_a (
    id_apoyo                SERIAL PRIMARY KEY,
    id_solicitud            INT NOT NULL,
    beneficiario_usuario_id INT NOT NULL,
    id_campana              INT REFERENCES campana(id_campana),
    id_actividad            INTEGER REFERENCES actividad,
    tipo_apoyo              VARCHAR(150) NOT NULL,
    descripcion             TEXT NOT NULL,
    responsable_id          INT NOT NULL REFERENCES usuario(id_usuario),
    estado                  VARCHAR(15) NOT NULL DEFAULT 'Pendiente' CHECK (estado IN ('Pendiente','Preparada','Entregada')),
    fecha_programada        DATE,
    fecha_entrega           DATE,
    creado_por              INT NOT NULL REFERENCES administrador(id_usuario),
    creado_en               TIMESTAMPTZ NOT NULL DEFAULT now(),
    actualizado_en          TIMESTAMPTZ NOT NULL DEFAULT now(),
    version                 INT NOT NULL DEFAULT 1,
    cantidad                NUMERIC(14,2) CHECK (cantidad > 0),
    unidad                  VARCHAR(30),
    lugar_entrega           VARCHAR(180),
    latitud                 DOUBLE PRECISION CHECK (latitud BETWEEN -90 AND 90),
    longitud                DOUBLE PRECISION CHECK (longitud BETWEEN -180 AND 180),
    id_asignacion           INTEGER REFERENCES asignacion_donacion,
    id_entrega              INTEGER UNIQUE REFERENCES entrega_donacion,
    firma_recepcion         VARCHAR(150) NULL,
    FOREIGN KEY (id_solicitud, beneficiario_usuario_id) REFERENCES solicitud_ayuda(id_solicitud, beneficiario_usuario_id),
    UNIQUE (id_solicitud, id_campana),
    CHECK ((estado = 'Entregada' AND fecha_entrega IS NOT NULL) OR (estado <> 'Entregada' AND fecha_entrega IS NULL))
);

CREATE INDEX IF NOT EXISTS idx_apoya_a_beneficiario    ON apoya_a(beneficiario_usuario_id, estado);
CREATE UNIQUE INDEX IF NOT EXISTS idx_apoyo_solicitud_actividad ON apoya_a(id_solicitud, id_actividad);

CREATE TABLE IF NOT EXISTS apoyo_historial (
    id_evento   SERIAL PRIMARY KEY,
    id_apoyo    INT NOT NULL REFERENCES apoya_a(id_apoyo),
    actor_id    INT NOT NULL REFERENCES usuario(id_usuario),
    estado      VARCHAR(15) NOT NULL,
    descripcion TEXT NOT NULL,
    fecha       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Documentos privados: nunca se publican en /uploads.
CREATE TABLE IF NOT EXISTS solicitud_ayuda_adjunto (
    id_adjunto   SERIAL PRIMARY KEY,
    id_solicitud INT NOT NULL REFERENCES solicitud_ayuda(id_solicitud),
    nombre       VARCHAR(180) NOT NULL,
    mime         VARCHAR(50) NOT NULL CHECK (mime IN ('application/pdf','image/jpeg','image/png')),
    contenido    BYTEA NOT NULL CHECK (octet_length(contenido) <= 10485760),
    creado_en    TIMESTAMPTZ NOT NULL DEFAULT now(),
    revision     VARCHAR(12) NOT NULL DEFAULT 'Pendiente'
                 CHECK (revision IN ('Pendiente','Aceptado','Rechazado','Corregir')),
    revisado_por INTEGER REFERENCES administrador,
    revisado_en  TIMESTAMPTZ
);

-- Fotografías/documentos privados que documentan entregas.
CREATE TABLE IF NOT EXISTS apoyo_evidencia (
    id_evidencia SERIAL PRIMARY KEY,
    id_apoyo     INT NOT NULL REFERENCES apoya_a(id_apoyo),
    nombre       VARCHAR(180) NOT NULL,
    mime         VARCHAR(20) NOT NULL
                 CONSTRAINT apoyo_evidencia_mime_check
                 CHECK (mime IN ('image/jpeg','image/png','image/webp','application/pdf')),
    contenido    BYTEA NOT NULL CHECK (octet_length(contenido) BETWEEN 12 AND 5242880),
    descripcion  VARCHAR(500) NOT NULL DEFAULT '',
    sha256       CHAR(64) NOT NULL,
    subido_por   INT NOT NULL REFERENCES administrador(id_usuario),
    creado_en    TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (id_apoyo, sha256)
);

-- Documentos de solicitud de beneficiario
CREATE TABLE IF NOT EXISTS beneficiario_solicitud_documento (
    id_documento SERIAL PRIMARY KEY,
    id_usuario   INTEGER NOT NULL REFERENCES usuario(id_usuario) ON DELETE CASCADE,
    nombre       VARCHAR(180) NOT NULL,
    mime         VARCHAR(50) NOT NULL CHECK (mime IN ('application/pdf','image/jpeg','image/png','image/webp')),
    contenido    BYTEA NOT NULL CHECK (octet_length(contenido) <= 10485760),
    revision     VARCHAR(12) NOT NULL DEFAULT 'Pendiente'
                 CHECK (revision IN ('Pendiente','Aceptado','Rechazado','Corregir')),
    revisado_por INTEGER REFERENCES administrador(id_usuario),
    revisado_en  TIMESTAMPTZ,
    creado_en    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_beneficiario_solicitud_documento_usuario
    ON beneficiario_solicitud_documento(id_usuario, creado_en);

-- Historial de revisión de beneficiarios
CREATE TABLE IF NOT EXISTS beneficiario_revision_historial (
    id_historial    SERIAL PRIMARY KEY,
    id_usuario      INTEGER NOT NULL REFERENCES beneficiario(id_usuario) ON DELETE CASCADE,
    estado_anterior VARCHAR(20),
    estado_nuevo    VARCHAR(20) NOT NULL
                    CHECK (estado_nuevo IN ('Pendiente','Verificado','Rechazado','Corregir')),
    revisor_id      INTEGER REFERENCES administrador(id_usuario),
    motivo          TEXT,
    fecha           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_beneficiario_revision_historial_usuario
    ON beneficiario_revision_historial(id_usuario, fecha);

-- =========================================================
-- MÓDULO 6: NOTIFICACIONES Y AUDITORÍA
-- =========================================================

-- Notificaciones persistentes (bloqueos, desbloqueos, inscripciones)
CREATE TABLE IF NOT EXISTS notificaciones (
    id_notificacion    BIGSERIAL PRIMARY KEY,
    usuario_id         INT         NOT NULL,
    tipo               VARCHAR(30) NOT NULL,
    titulo             VARCHAR(100) NOT NULL,
    mensaje            TEXT        NOT NULL,
    leida              BOOLEAN     NOT NULL DEFAULT FALSE,
    fecha_creacion     TIMESTAMP   NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz'),
    usuario_creador_id INT,
    CONSTRAINT fk_notificaciones_usuario FOREIGN KEY (usuario_id) REFERENCES usuario(id_usuario) ON DELETE CASCADE,
    CONSTRAINT fk_notificaciones_creador FOREIGN KEY (usuario_creador_id) REFERENCES usuario(id_usuario) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_notificaciones_usuario ON notificaciones(usuario_id);
CREATE INDEX IF NOT EXISTS idx_notificaciones_leida   ON notificaciones(leida, fecha_creacion DESC);
CREATE INDEX IF NOT EXISTS idx_notificaciones_tipo    ON notificaciones(tipo);

-- Notificaciones internas (campanita dentro del sistema)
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
    ON notificacion_usuario(id_usuario, leida, fecha_creacion DESC);
CREATE INDEX IF NOT EXISTS idx_notif_usuario_tipo_entidad
    ON notificacion_usuario(tipo, entidad, id_entidad);

-- Cola de correos y auditoría Sprint 6
CREATE TABLE IF NOT EXISTS sprint6_notificacion (
    id_notificacion SERIAL PRIMARY KEY,
    creado_por      INT NOT NULL REFERENCES usuario(id_usuario) ON DELETE RESTRICT,
    asunto          VARCHAR(180) NOT NULL,
    mensaje         TEXT NOT NULL,
    programada_para TIMESTAMPTZ,
    estado          VARCHAR(15) NOT NULL DEFAULT 'PENDIENTE' CHECK (estado IN ('PENDIENTE','PROGRAMADA','ENVIADA')),
    creada_en       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    fecha_envio     TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS sprint6_notificacion_destinatario (
    id_destinatario SERIAL PRIMARY KEY,
    id_notificacion INT NOT NULL REFERENCES sprint6_notificacion(id_notificacion) ON DELETE CASCADE,
    id_usuario      INT NOT NULL REFERENCES usuario(id_usuario) ON DELETE RESTRICT,
    correo          VARCHAR(150) NOT NULL,
    estado          VARCHAR(12) NOT NULL DEFAULT 'PENDIENTE' CHECK (estado IN ('PENDIENTE','ENVIADA')),
    intentos        INT NOT NULL DEFAULT 0,
    error           TEXT,
    fecha_envio     TIMESTAMPTZ,
    UNIQUE(id_notificacion, id_usuario)
);

CREATE TABLE IF NOT EXISTS sprint6_auditoria (
    id_auditoria BIGSERIAL PRIMARY KEY,
    id_usuario   INT REFERENCES usuario(id_usuario) ON DELETE SET NULL,
    accion       VARCHAR(80) NOT NULL,
    entidad      VARCHAR(80) NOT NULL,
    detalle      JSONB NOT NULL DEFAULT '{}'::jsonb,
    fecha        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sprint6_notificacion_estado        ON sprint6_notificacion(estado, programada_para);
CREATE INDEX IF NOT EXISTS idx_sprint6_destinatario_notificacion  ON sprint6_notificacion_destinatario(id_notificacion, estado);
CREATE INDEX IF NOT EXISTS idx_sprint6_auditoria_fecha            ON sprint6_auditoria(fecha DESC);
