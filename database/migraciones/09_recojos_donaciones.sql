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

INSERT INTO almacen_estante (codigo, nombre, pasillo, nivel, tipo_permitido, capacidad_ref) VALUES
    ('EST-A1', 'Alimentos secos y granos',        'Pasillo A', 'Nivel 1', 'ALIMENTO', 'Bultos y sacos'),
    ('EST-A2', 'Enlatados y no perecederos',      'Pasillo A', 'Nivel 2', 'ALIMENTO', 'Cajas medianas'),
    ('EST-A3', 'Lácteos y bebidas',               'Pasillo A', 'Nivel 3', 'ALIMENTO', 'Paquetes y bidones'),
    ('EST-B1', 'Ropa y calzado',                  'Pasillo B', 'Nivel 1', 'MATERIAL', 'Bolsas y cajas'),
    ('EST-B2', 'Frazadas y ropa de abrigo',       'Pasillo B', 'Nivel 2', 'MATERIAL', 'Estantería amplia'),
    ('EST-C1', 'Higiene personal y limpieza',     'Pasillo C', 'Nivel 1', 'MATERIAL', 'Cajas pequeñas'),
    ('EST-D1', 'Artículos pesados / voluminosos', 'Zona D',    'Piso',    'TODOS',    'Muebles, colchones, equipos')
ON CONFLICT (codigo) DO NOTHING;

COMMIT;
