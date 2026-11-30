-- =========================================================
-- 04_triggers.sql
-- Disparadores (CREATE TRIGGER) vinculados a 02_functions.sql
-- =========================================================

-- 1. Auditoría inmutable de donaciones
DROP TRIGGER IF EXISTS trg_auditoria_donacion_inmutable ON auditoria_donacion;
CREATE TRIGGER trg_auditoria_donacion_inmutable
    BEFORE UPDATE OR DELETE ON auditoria_donacion
    FOR EACH ROW EXECUTE FUNCTION fn_auditoria_donacion_inmutable();

-- 2. Control de salidas de inventario
DROP TRIGGER IF EXISTS trg_controlar_salida_inventario ON inventario_destino;
CREATE TRIGGER trg_controlar_salida_inventario
    BEFORE INSERT OR UPDATE OR DELETE ON inventario_destino
    FOR EACH ROW EXECUTE FUNCTION fn_controlar_salida_inventario();

-- 3. Ingreso automático al inventario desde recepciones de bienes
DROP TRIGGER IF EXISTS trg_recepcion_a_inventario ON donacion_recepciones;
CREATE TRIGGER trg_recepcion_a_inventario
    AFTER INSERT ON donacion_recepciones
    FOR EACH ROW EXECUTE FUNCTION fn_ingresar_donacion_a_inventario();

-- 4. Control de cupo máximo de voluntarios en actividades
DROP TRIGGER IF EXISTS trg_verificar_cupo_actividad ON participa;
CREATE TRIGGER trg_verificar_cupo_actividad
    BEFORE INSERT OR UPDATE OF id_actividad, estado ON participa
    FOR EACH ROW EXECUTE FUNCTION fn_verificar_cupo_actividad();

-- 5. Promoción automática a voluntario al registrar asistencia
DROP TRIGGER IF EXISTS trg_promover_voluntario_por_asistencia ON participa;
CREATE TRIGGER trg_promover_voluntario_por_asistencia
    AFTER INSERT OR UPDATE OF asistio, estado ON participa
    FOR EACH ROW EXECUTE FUNCTION fn_promover_voluntario_por_asistencia();

-- 6. Bloqueo de inscripción para voluntarios dados de baja
DROP TRIGGER IF EXISTS trg_bloquear_inscripcion_voluntario_baja ON participa;
CREATE TRIGGER trg_bloquear_inscripcion_voluntario_baja
    BEFORE INSERT OR UPDATE OF estado ON participa
    FOR EACH ROW
    WHEN (NEW.estado IN ('Pendiente', 'Inscrito', 'Confirmado'))
    EXECUTE FUNCTION fn_bloquear_inscripcion_voluntario_baja();

-- 7. Historial de cambios de estado de voluntarios
DROP TRIGGER IF EXISTS trg_historial_voluntario_estado ON voluntario;
CREATE TRIGGER trg_historial_voluntario_estado
    AFTER UPDATE OF estado ON voluntario
    FOR EACH ROW
    EXECUTE FUNCTION registrar_historial_voluntario_estado();

-- 8. Notificaciones automáticas (Sprint 6)
DROP TRIGGER IF EXISTS trg_notif_participa ON participa;
CREATE TRIGGER trg_notif_participa
    AFTER INSERT OR UPDATE OF estado ON participa
    FOR EACH ROW EXECUTE FUNCTION fn_notif_participa();

DROP TRIGGER IF EXISTS trg_notif_voluntario ON voluntario;
CREATE TRIGGER trg_notif_voluntario
    AFTER INSERT OR UPDATE OF estado ON voluntario
    FOR EACH ROW EXECUTE FUNCTION fn_notif_voluntario();

DROP TRIGGER IF EXISTS trg_notif_campana ON campana;
CREATE TRIGGER trg_notif_campana
    AFTER INSERT OR UPDATE OF estado ON campana
    FOR EACH ROW EXECUTE FUNCTION fn_notif_campana();

DROP TRIGGER IF EXISTS trg_notif_actividad ON actividad;
CREATE TRIGGER trg_notif_actividad
    AFTER INSERT ON actividad
    FOR EACH ROW EXECUTE FUNCTION fn_notif_actividad();

DROP TRIGGER IF EXISTS trg_notif_solicitud_ayuda ON solicitud_ayuda;
CREATE TRIGGER trg_notif_solicitud_ayuda
    AFTER INSERT OR UPDATE OF estado ON solicitud_ayuda
    FOR EACH ROW EXECUTE FUNCTION fn_notif_solicitud_ayuda();
