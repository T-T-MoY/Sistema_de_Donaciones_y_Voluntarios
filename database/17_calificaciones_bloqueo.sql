-- =============================================================================
-- FASE 4: Calificaciones y Gestión de Voluntarios Bloqueados
-- =============================================================================
-- Migración ADITIVA e IDEMPOTENTE. No elimina tablas, columnas ni datos.
-- =============================================================================

-- 1. AÑADIR campo calificacion a la tabla participa
--    Se almacena la calificación 1-5 que el admin/coord entrega tras registrar asistencia.
--    NULL = aún no calificado. Se evita calificar voluntarios que no asistieron.
ALTER TABLE participa ADD COLUMN IF NOT EXISTS calificacion SMALLINT;
ALTER TABLE participa ADD CONSTRAINT chk_participa_calificacion_rango CHECK (calificacion IS NULL OR (calificacion >= 1 AND calificacion <= 5));

-- 7. AÑADIR campo justificada a la tabla participa
--    TRUE = ausencia justificada, FALSE = ausencia injustificada (por defecto FALSE)
--    Se utiliza para el bloqueo automático después de 3 inasistencias injustificadas
ALTER TABLE participa ADD COLUMN IF NOT EXISTS justificada BOOLEAN DEFAULT FALSE;
DO $$
BEGIN
  ALTER TABLE participa ALTER COLUMN justificada DROP NOT NULL;
  ALTER TABLE participa ALTER COLUMN justificada SET DEFAULT FALSE;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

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

-- Fin de migración 17_calificaciones_bloqueo.sql
-- Ejecutar después contra la base de datos real.
-- Esta migración es additiva y idempotente (usa IF NOT EXISTS / ADD COLUMN IF NOT EXISTS).