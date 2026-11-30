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
