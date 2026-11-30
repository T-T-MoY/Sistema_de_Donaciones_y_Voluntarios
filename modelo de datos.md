# Modelo de Datos y Análisis de Uso — Sistema de Donaciones y Voluntariado

Documento técnico generado a partir del esquema consolidado en [`database/01_schema.sql`](database/01_schema.sql), las funciones en [`database/02_functions.sql`](database/02_functions.sql), los disparadores en [`database/04_triggers.sql`](database/04_triggers.sql), los datos iniciales en [`database/05_inserts.sql`](database/05_inserts.sql) y el análisis estático de referencias en `backend/`.

---

## 1. Resumen Ejecutivo

| Métrica | Cantidad | Porcentaje |
| --- | ---: | ---: |
| **Total de tablas en el esquema** | **44** | **100.00%** |
| Tablas referenciadas en el sistema (`backend/`) | 44 | 100.00% |
| Tablas sin ninguna referencia en el sistema | 0 | 0.00% |
| Tablas con datos iniciales (`INSERT` directo en `05_inserts.sql`) | 28 | 63.64% |
| Tablas pobladas automáticamente por triggers al inicializar | 4 | 9.09% |
| Tablas vacías al inicializar (operacionales en tiempo de ejecución) | 12 | 27.27% |

> [!NOTE]
> El sistema cuenta además con **23 funciones** en `02_functions.sql`, **12 triggers** en `04_triggers.sql` y **2 secuencias personalizadas** (`donacion_codigo_seq`, `comprobante_donacion_seq`) además de las secuencias `SERIAL`/`BIGSERIAL` de cada tabla.

---

## 2. Diagrama Entidad-Relación (ER)

```mermaid
erDiagram
    usuario ||--o| administrador : "es"
    usuario ||--o| donante : "es"
    usuario ||--o| voluntario : "es"
    usuario ||--o| beneficiario : "es"

    administrador ||--o{ campana : "administra"
    donante ||--o{ donacion : "realiza"
    voluntario ||--o{ donacion : "recoge"
    campana ||--o{ donacion : "recibe"

    donacion ||--o| detalle_alimento : "detalla"
    donacion ||--o| detalle_material : "detalla"
    donacion ||--o| detalle_economico : "detalla"
    donacion_categoria ||--o{ detalle_alimento : "clasifica"
    donacion_categoria ||--o{ detalle_material : "clasifica"
    unidad_medida ||--o{ detalle_alimento : "mide"
    unidad_medida ||--o{ detalle_material : "mide"

    donacion ||--o{ donacion_recepciones : "registra"
    donacion ||--o{ comprobante_donacion : "emite"
    donacion ||--o{ auditoria_donacion : "audita"
    donacion ||--o{ donacion_fotos : "adjunta"
    donacion ||--o| donacion_recojo : "programa"
    voluntario ||--o{ donacion_recojo : "atiende"
    donacion_recojo ||--o| donacion_gasto_recojo : "genera"

    donacion_recepciones ||--o| inventario : "ingresa"
    donacion ||--o{ inventario : "origina"
    almacen_estante ||--o{ inventario : "ubica"
    unidad_medida ||--o{ inventario : "mide"

    inventario ||--o{ inventario_destino : "egresa"
    campana ||--o{ inventario_destino : "destina"
    asignacion_donacion ||--o{ inventario_destino : "vincula"
    entrega_donacion ||--o{ inventario_destino : "documenta"

    donacion ||--o{ asignacion_donacion : "asigna"
    beneficiario ||--o{ asignacion_donacion : "recibe"
    administrador ||--o{ asignacion_donacion : "autoriza"
    administrador ||--o{ entrega_donacion : "responsable"

    beneficiario ||--o| beneficiario_ayuda_ficha : "ficha"
    beneficiario ||--o{ solicitud_ayuda : "solicita"
    beneficiario ||--o{ beneficiario_revision_historial : "revisa"
    usuario ||--o{ beneficiario_solicitud_documento : "adjunta"

    solicitud_ayuda ||--o{ evaluacion_ayuda : "evalua"
    administrador ||--o{ evaluacion_ayuda : "dictamina"
    solicitud_ayuda ||--o{ solicitud_ayuda_adjunto : "respalda"
    solicitud_ayuda ||--o{ apoya_a : "atiende"
    campana ||--o{ apoya_a : "financia"
    actividad ||--o{ apoya_a : "ejecuta"
    asignacion_donacion ||--o{ apoya_a : "asocia"
    entrega_donacion ||--o| apoya_a : "entrega"
    apoya_a ||--o{ apoyo_historial : "registra"
    apoya_a ||--o{ apoyo_evidencia : "evidencia"

    solicitud_ayuda ||--o{ actividad : "origina"
    donacion ||--o{ actividad : "vincula"
    actividad ||--o{ actividad_campana : "pertenece"
    campana ||--o{ actividad_campana : "agrupa"
    actividad ||--o{ actividad_foto : "muestra"
    actividad ||--o{ participa : "inscribe"
    usuario ||--o{ participa : "participa"

    voluntario ||--o{ disponibilidad_voluntario : "declara"
    voluntario ||--o{ historial_voluntario : "cambia"
    usuario ||--o{ voluntario_baja : "baja"

    usuario ||--o{ notificaciones : "recibe"
    usuario ||--o{ notificacion_usuario : "bandeja"
    usuario ||--o{ sprint6_notificacion : "crea"
    sprint6_notificacion ||--o{ sprint6_notificacion_destinatario : "envia"
    usuario ||--o{ sprint6_notificacion_destinatario : "destinatario"
    usuario ||--o{ sprint6_auditoria : "registra"
```

---

## 3. Arquitectura por Módulos

```mermaid
flowchart LR
    M1["Módulo 1: Usuarios y Roles (5 tablas)"] --> M2["Módulo 2: Donaciones e Inventario (15 tablas)"]
    M1 --> M3["Módulo 3: Campañas y Actividades (5 tablas)"]
    M1 --> M4["Módulo 4: Voluntarios (3 tablas)"]
    M1 --> M5["Módulo 5: Beneficiarios y Ayudas (11 tablas)"]
    M1 --> M6["Módulo 6: Notificaciones y Auditoría (5 tablas)"]
    M2 --> M3
    M2 --> M5
    M5 --> M3
    M3 --> M6
    M4 --> M6
    M5 --> M6
```

---

## 4. Reporte de Uso y Estado de Tablas

### 4.1 Distribución por Estado de Datos Iniciales

| Categoría | Cantidad | % del Total | Tablas |
| --- | ---: | ---: | --- |
| **Con `INSERT` directo en `05_inserts.sql`** | **28** | **63.64%** | `usuario`, `administrador`, `donante`, `voluntario`, `beneficiario`, `unidad_medida`, `donacion_categoria`, `almacen_estante`, `campana`, `donacion`, `detalle_alimento`, `detalle_material`, `detalle_economico`, `asignacion_donacion`, `donacion_recepciones`, `beneficiario_ayuda_ficha`, `solicitud_ayuda`, `evaluacion_ayuda`, `actividad`, `actividad_campana`, `participa`, `disponibilidad_voluntario`, `historial_voluntario`, `apoya_a`, `apoyo_historial`, `solicitud_ayuda_adjunto`, `apoyo_evidencia`, `beneficiario_solicitud_documento` |
| **Pobladas por Triggers en la inicialización** | **4** | **9.09%** | `inventario` (vía `trg_recepcion_a_inventario`), `notificacion_usuario`, `sprint6_notificacion`, `sprint6_notificacion_destinatario` (vía triggers de notificación) |
| **Vacías al inicio (solo uso en ejecución)** | **12** | **27.27%** | `comprobante_donacion`, `auditoria_donacion`, `entrega_donacion`, `inventario_destino`, `donacion_fotos`, `donacion_recojo`, `donacion_gasto_recojo`, `actividad_foto`, `voluntario_baja`, `beneficiario_revision_historial`, `notificaciones`, `sprint6_auditoria` |

### 4.2 Distribución por Intensidad de Uso en `backend/`

| Nivel de Uso (`backend/`) | Cantidad | % del Total | Criterio |
| --- | ---: | ---: | --- |
| **Uso Alto** | 14 | 31.82% | ≥ 20 referencias en código backend |
| **Uso Medio** | 15 | 34.09% | Entre 5 y 19 referencias en código backend |
| **Uso Bajo / Específico** | 15 | 34.09% | Entre 1 y 4 referencias en código backend (operaciones puntuales o apoyadas en funciones/triggers) |
| **Sin uso en código** | 0 | 0.00% | 0 referencias |

---

## 5. Detalle Completo por Tabla

| # | Módulo | Tabla | Datos tras `05_inserts.sql` | Refs. `backend/` | Lógica BD (Fn/Trg) | Estado en el Sistema |
| -: | --- | --- | --- | ---: | --- | --- |
| 1 | M1 | `usuario` | Seed directo (19 + 1) | 479 | Sí | Activa (núcleo) |
| 2 | M1 | `voluntario` | Seed directo (6) | 153 | Sí | Activa (núcleo) |
| 3 | M1 | `beneficiario` | Seed directo (17) | 112 | Sí | Activa (núcleo) |
| 4 | M1 | `donante` | Seed directo (17) | 111 | Sí | Activa (núcleo) |
| 5 | M1 | `administrador` | Seed directo (2) | 54 | Sí | Activa (núcleo) |
| 6 | M2 | `unidad_medida` | Seed directo (6) | 14 | No | Catálogo activo |
| 7 | M2 | `donacion_categoria` | Seed directo (12) | 7 | No | Catálogo activo |
| 8 | M2 | `almacen_estante` | Seed directo (7) | 5 | No | Catálogo activo |
| 9 | M2 | `donacion` | Seed directo (8) | 89 | Sí | Activa (núcleo) |
| 10 | M2 | `detalle_alimento` | Seed directo (2) | 19 | Sí | Activa |
| 11 | M2 | `detalle_material` | Seed directo (3) | 17 | Sí | Activa |
| 12 | M2 | `detalle_economico` | Seed directo (3) | 23 | No | Activa |
| 13 | M2 | `asignacion_donacion` | Seed directo (3) | 31 | No | Activa |
| 14 | M2 | `donacion_recepciones` | Seed directo (8) | 3 | Sí | Activa (dispara inventario) |
| 15 | M2 | `inventario` | Trigger al iniciar (5) | 21 | Sí | Activa |
| 16 | M2 | `comprobante_donacion` | Vacía (0) | 8 | No | Operacional (vacía al inicio) |
| 17 | M2 | `auditoria_donacion` | Vacía (0) | 4 | Sí | Operacional (append-only) |
| 18 | M2 | `entrega_donacion` | Vacía (0) | 4 | No | Operacional (vacía al inicio) |
| 19 | M2 | `inventario_destino` | Vacía (0) | 10 | Sí | Operacional (vacía al inicio) |
| 20 | M2 | `donacion_fotos` | Vacía (0) | 6 | No | Operacional (vacía al inicio) |
| 21 | M2 | `donacion_recojo` | Vacía (0) | 8 | No | Operacional (vacía al inicio) |
| 22 | M2 | `donacion_gasto_recojo` | Vacía (0) | 4 | No | Operacional (vacía al inicio) |
| 23 | M3 | `campana` | Seed directo (8) | 52 | Sí | Activa (núcleo) |
| 24 | M3 | `actividad` | Seed directo (19) | 94 | Sí | Activa (núcleo) |
| 25 | M3 | `actividad_campana` | Seed directo (13) | 27 | No | Activa |
| 26 | M3 | `actividad_foto` | Vacía (0) | 5 | No | Operacional (vacía al inicio) |
| 27 | M3 | `participa` | Seed directo (29) | 44 | Sí | Activa (núcleo) |
| 28 | M4 | `disponibilidad_voluntario` | Seed directo (10) | 9 | No | Activa |
| 29 | M4 | `historial_voluntario` | Seed directo + Trigger | 4 | Sí | Activa (auditoría) |
| 30 | M4 | `voluntario_baja` | Vacía (0) | 1 | Sí | Operacional (vía `fn_dar_baja_voluntario`) |
| 31 | M5 | `beneficiario_ayuda_ficha` | Seed directo (11) | 2 | No | Activa (uso puntual) |
| 32 | M5 | `solicitud_ayuda` | Seed directo (18) | 13 | Sí | Activa |
| 33 | M5 | `evaluacion_ayuda` | Seed directo (11) | 2 | No | Activa (uso puntual) |
| 34 | M5 | `apoya_a` | Seed directo (9) | 8 | No | Activa |
| 35 | M5 | `apoyo_historial` | Seed directo (15) | 2 | No | Activa (trazabilidad) |
| 36 | M5 | `solicitud_ayuda_adjunto` | Seed directo (10) | 4 | No | Activa (binarios privados) |
| 37 | M5 | `apoyo_evidencia` | Seed directo (2) | 3 | No | Activa (binarios privados) |
| 38 | M5 | `beneficiario_solicitud_documento` | Seed directo (9) | 4 | No | Activa (binarios privados) |
| 39 | M5 | `beneficiario_revision_historial` | Vacía (0) | 2 | No | Operacional (vacía al inicio) |
| 40 | M6 | `notificaciones` | Vacía (0) | 20 | Sí | Activa (bloqueos/inscripciones) |
| 41 | M6 | `notificacion_usuario` | Trigger al iniciar | 4 | Sí | Activa (bandeja campanita) |
| 42 | M6 | `sprint6_notificacion` | Trigger al iniciar | 8 | Sí | Activa (cola de correos) |
| 43 | M6 | `sprint6_notificacion_destinatario` | Trigger al iniciar | 8 | Sí | Activa (destinatarios correo) |
| 44 | M6 | `sprint6_auditoria` | Vacía (0) | 1 | No | Operacional (uso mínimo) |

---

## 6. Inventario de Automatización en Base de Datos

### 6.1 Triggers Activos (`04_triggers.sql`)

| Trigger | Tabla | Evento | Función Ejecutada | Propósito |
| --- | --- | --- | --- | --- |
| `trg_auditoria_donacion_inmutable` | `auditoria_donacion` | `BEFORE UPDATE OR DELETE` | `fn_auditoria_donacion_inmutable()` | Garantiza auditoría append-only |
| `trg_controlar_salida_inventario` | `inventario_destino` | `BEFORE INSERT OR UPDATE OR DELETE` | `fn_controlar_salida_inventario()` | Descuenta/restaura stock de `inventario` |
| `trg_recepcion_a_inventario` | `donacion_recepciones` | `AFTER INSERT` | `fn_ingresar_donacion_a_inventario()` | Crea partida en `inventario` al aceptar bienes |
| `trg_verificar_cupo_actividad` | `participa` | `BEFORE INSERT OR UPDATE` | `fn_verificar_cupo_actividad()` | Valida `max_voluntarios` |
| `trg_promover_voluntario_por_asistencia` | `participa` | `AFTER INSERT OR UPDATE` | `fn_promover_voluntario_por_asistencia()` | Promueve usuario a voluntario aprobado |
| `trg_bloquear_inscripcion_voluntario_baja` | `participa` | `BEFORE INSERT OR UPDATE` | `fn_bloquear_inscripcion_voluntario_baja()` | Impide inscribir voluntarios en `'Baja'` |
| `trg_historial_voluntario_estado` | `voluntario` | `AFTER UPDATE OF estado` | `registrar_historial_voluntario_estado()` | Registra transiciones en `historial_voluntario` |
| `trg_notif_participa` | `participa` | `AFTER INSERT OR UPDATE` | `fn_notif_participa()` | Notifica solicitudes/respuestas de actividad |
| `trg_notif_voluntario` | `voluntario` | `AFTER INSERT OR UPDATE` | `fn_notif_voluntario()` | Notifica aprobaciones, rechazos y bajas |
| `trg_notif_campana` | `campana` | `AFTER INSERT OR UPDATE` | `fn_notif_campana()` | Notifica nuevas campañas |
| `trg_notif_actividad` | `actividad` | `AFTER INSERT` | `fn_notif_actividad()` | Notifica nuevas actividades |
| `trg_notif_solicitud_ayuda` | `solicitud_ayuda` | `AFTER INSERT OR UPDATE` | `fn_notif_solicitud_ayuda()` | Notifica nuevas solicitudes y resoluciones |

### 6.2 Funciones de Negocio y Reportes (`02_functions.sql`)

- **Gestión de bajas:** `fn_dar_baja_voluntario()`, `fn_reactivar_voluntario()`.
- **Reportes:** `fn_reporte_voluntarios_baja()`, `fn_ranking_donantes()`, `fn_ranking_voluntarios_donaciones_gestionadas()`.
- **Helpers de notificación:** `fn_ids_administradores()`, `fn_ids_coordinadores()`, `fn_ids_voluntarios_aprobados()`, `fn_ids_beneficiarios_verificados()`, `fn_notificar_usuarios()`, `fn_nombre_usuario()`.

---

## 7. Hallazgos y Recomendaciones Técnicas

1. **Sin tablas muertas en el esquema:** El **100%** de las 44 tablas tiene referencias reales en `backend/`.
2. **Tablas con baja exposición directa en backend:** `voluntario_baja` (1 ref) y `sprint6_auditoria` (1 ref). En el caso de `voluntario_baja`, su lógica principal vive dentro de la base de datos (`fn_dar_baja_voluntario` y `fn_reporte_voluntarios_baja`).
3. **Almacenamiento binario (`BYTEA`) en PostgreSQL:** Las tablas `solicitud_ayuda_adjunto` (hasta 10 MB por fila), `apoyo_evidencia` (hasta 5 MB por fila) y `beneficiario_solicitud_documento` (hasta 10 MB por fila) almacenan documentos privados directamente en BD. Conviene monitorear el crecimiento del volumen `pgdata` en producción.
4. **Doble sistema de notificaciones:** Coexisten `notificaciones` (bloqueos/calificaciones, 20 refs en backend) y `notificacion_usuario` + `sprint6_notificacion` (triggers Sprint 6 + cola de correos). A futuro pueden unificarse en una sola bandeja si se desea simplificar el mantenimiento.
