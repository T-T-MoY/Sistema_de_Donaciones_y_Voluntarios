# Sprint 6: notificaciones, baja de voluntarios y reportes

## 1. Qué cambia

### Notificaciones internas

- Campanita en la cabecera con las notificaciones de cada usuario. Se actualiza cada 30 segundos y permite marcar una o todas como leídas.
- La base de datos genera los avisos automáticamente (disparadores):

| Evento | Quién recibe el aviso | También por correo |
|---|---|:--:|
| Solicitud de actividad pendiente | Administradores y coordinadores | No |
| Solicitud de actividad aceptada o rechazada | Voluntario | Sí |
| Solicitud de voluntariado pendiente | Administradores y coordinadores | No |
| Solicitud de voluntariado aceptada o rechazada | Voluntario | Sí |
| Baja de un voluntario | Voluntario / administradores | Voluntario: sí. Administradores: no |
| Reactivación de un voluntario | Voluntario | Sí |
| Nueva campaña | Voluntarios aprobados y beneficiarios verificados | Sí |
| Nueva actividad | Voluntarios aprobados | No |
| Nueva solicitud de ayuda | Administradores y coordinadores | No |
| Solicitud de ayuda aprobada o rechazada | Beneficiario | Sí |

### Navegación desde las notificaciones

Al pulsar una notificación se intenta marcarla como leída; se navega aunque ese marcado falle.

| Notificación | Destino |
|---|---|
| Solicitud de voluntariado pendiente | `/voluntarios/solicitudes` |
| Campaña nueva | `/sprint6/campanas/:id`: la campaña y sus actividades. Un voluntario aprobado o un coordinador puede solicitar unirse |
| Actividades y participación | `/campanas?seccion=actividades` |
| Las demás | Solo se marcan como leídas |

No requiere una migración adicional; necesita la migración 15.

Para probarlo:

1. Registra una postulación de voluntariado, entra como administrador o coordinador y pulsa el aviso: debe abrir las solicitudes.
2. Crea una campaña `Planificada` o `Activa`, entra como voluntario aprobado y pulsa el aviso: debe abrir esa campaña.
3. Pulsa **Solicitar unirme como voluntario** en una actividad abierta y con cupos: debe quedar pendiente de aprobación.

### Baja de voluntarios

- En `/voluntarios/disponibilidad-equipo`, botón **Dar de baja** para voluntarios aprobados, con motivo obligatorio (mínimo 5 caracteres).
- Se cancelan sus inscripciones futuras pendientes de cumplir y no puede volver a inscribirse mientras esté de baja.
- El botón está en una página exclusiva para coordinadores. La API (`POST /api/sprint6/voluntarios/:id/baja`) admite Administración y Coordinación; solo un administrador puede dar de baja a un coordinador.
- La reactivación está disponible en la API (`POST /api/sprint6/voluntarios/:id/reactivar`).

### Reportes (`/reportes`)

Cada tipo de reporte muestra sus propios filtros y permite ver todo el reporte o una sola consulta. La pantalla y el PDF muestran lo mismo.

| Reporte | Consultas principales | Acceso |
|---|---|---|
| Campañas | Resumen y avance de meta, más recaudación, más donaciones, productos más donados, mejores donantes, totales por estado | Administración y Coordinación |
| Donaciones | Detalle, productos más donados, dinero por moneda y método, rankings de campañas y gestores | Todos ven lo propio; rankings de campañas y gestores solo Administración y Coordinación |
| Donantes | Top por número de donaciones o dinero y qué aportó cada uno | Administración y Coordinación |
| Voluntariado y asistencias | Participaciones, horas, asistencias, donaciones gestionadas, resumen por actividad | Todos ven lo propio; rankings y resumen solo Administración y Coordinación |
| Voluntarios dados de baja | Listado (vigentes o reactivados) y bajas por responsable | Administración y Coordinación |
| Usuarios | Listado, activos e inactivos, totales por rol | Solo Administración |
| Solicitudes de ayuda | Listado y totales por tipo y prioridad | Todos ven lo propio |

Reglas: el dinero se separa por moneda (BOB y USD); los productos se comparan por unidad usando la cantidad recibida; las donaciones anuladas no cuentan en totales ni rankings (en el detalle se pueden mostrar); las anónimas no revelan al donante ni entran en su ranking.

API: `GET /api/sprint6/reportes/avanzado` y `GET /api/sprint6/reportes/opciones`. No requiere una migración nueva.

### Otros ajustes

- Login: mensajes distintos cuando el backend no responde y cuando ocurre un error inesperado.
- CORS: `FRONTEND_URL` admite varios orígenes separados por comas; `http://localhost:5173` y `http://127.0.0.1:5173` se permiten siempre.
- Nuevo `GET /api/health/db` para comprobar la conexión con PostgreSQL.
- `compose.yaml` define `DB_HOST=db` para el backend dentro de Docker.

## 2. Actualizar una copia existente

1. Descarga los cambios: `git pull`.
2. Si tu base ya tiene datos, haz un respaldo y aplica la migración 15. **No uses `docker compose down -v`**: borra los datos. Una base nueva con Docker la aplica sola.
3. Con Docker: `docker compose up -d --build -V` (`-V` renueva las dependencias del frontend, no borra la base). En modo local: `npm install` y reinicia backend y frontend.

### Migración 15 en una base con datos

`database/15_sprint6_notificaciones_bajas_reportes.sql` añade tablas, columnas y disparadores, y reemplaza las restricciones de estado de voluntarios y la función que registra su historial. Requiere las tablas base, incluidas las de correo (`sprint6_*`, definidas en `01_schema.sql`). En bases antiguas, si falta la actualización del módulo de entregas, ejecuta antes `database/migraciones/10_entregas_voluntarios_notificaciones.sql`.

Con Docker, desde la raíz del proyecto y en PowerShell:

```powershell
docker compose up -d db
docker exec postgres-db-donaciones_y_voluntariado sh -c 'pg_dump -U $POSTGRES_USER -d $POSTGRES_DB -f /tmp/respaldo.sql'
docker cp postgres-db-donaciones_y_voluntariado:/tmp/respaldo.sql ../respaldo_antes_sprint6.sql
docker cp database/15_sprint6_notificaciones_bajas_reportes.sql postgres-db-donaciones_y_voluntariado:/tmp/15.sql
docker exec postgres-db-donaciones_y_voluntariado sh -c 'psql -U $POSTGRES_USER -d $POSTGRES_DB -v ON_ERROR_STOP=1 -f /tmp/15.sql'
```

El respaldo contiene datos: guárdalo fuera del repositorio y no lo subas a Git.

Con PostgreSQL local, haz el respaldo y ejecuta el archivo desde pgAdmin (Query Tool).

### Correo (Brevo)

En el `.env` de la raíz (no en `frontend/`) añade:

```env
BREVO_API_KEY=tu_api_key_de_brevo
EMAIL_USER=tu_correo_remitente_verificado
EMAIL_FROM_NAME=Donaciones y Voluntarios
```

La clave es una *API key* de Brevo (no la clave SMTP) y el remitente debe estar verificado. Aplica el cambio con `docker compose up -d backend` o reiniciando el backend. No subas el `.env` ni compartas la clave. Haz las pruebas con correos propios: algunos usuarios de ejemplo tienen direcciones que podrían ser de otras personas.

## 3. Comprobar la conexión

- `http://localhost:4000/api/health` debe responder `status: OK`.
- `http://localhost:4000/api/health/db` debe responder `status: OK` y mostrar el nombre de la base.

Si la primera falla, el backend no está escuchando en el puerto 4000. Si la primera funciona y la segunda devuelve 503, el backend no conecta con PostgreSQL.

## 4. Corrección del error en los scripts 12 y 13

### Problema

Al crear una base desde cero con Docker, la inicialización fallaba:

- `12_seed_beneficiarios_ayudas.sql`: no existía la columna `tipo_documento_complementario` (la crea la migración 07).
- `13_seed_solicitudes_beneficiarios.sql`: el estado `Corregir` violaba la restricción `beneficiario_estado_check` (la corrige la migración 13).

La causa es que PostgreSQL en Docker solo ejecuta los archivos del primer nivel de `database/`, no los de `database/migraciones/`.

### Solución

`database/11_z_aplicar_migraciones.sql` ejecuta, antes de los scripts 12 y 13, estas migraciones:

- `07_beneficiario_documentos_foto.sql`
- `12_solicitud_beneficiario_documentos.sql`
- `13_estado_beneficiario_corregir.sql`
- `14_beneficiario_historial_revision.sql` (crea una tabla que usa el backend)

Si un futuro script de datos necesita otra migración, hay que añadirla en ese archivo.

### Con Docker

En una base nueva se aplica automáticamente con `docker compose up -d --build`. Los scripts de inicio solo se ejecutan cuando el volumen de la base está vacío.

Si tu base quedó a medias por este error, hay que recrearla. **`docker compose down -v` borra todos los datos de la base**: úsalo solo en ese caso, y haz antes un respaldo si hay algo que conservar. Después ejecuta `docker compose up -d --build`.

Si tu base ya funciona y tiene datos, no la borres: haz un respaldo y ejecuta las migraciones que le falten.

### Sin Docker (pgAdmin u otro gestor)

`11_z_aplicar_migraciones.sql` usa el comando `\ir`, propio de `psql`, por lo que **no debe ejecutarse** en el editor de consultas. En una base nueva y vacía, ejecuta estos archivos de `database/` en este orden:

1. `01_schema.sql`
2. `02_inserts.sql`
3. `08_solicitudes_actividades.sql`
4. `11_gestion_ayudas.sql`
5. `migraciones/07_beneficiario_documentos_foto.sql`
6. `migraciones/12_solicitud_beneficiario_documentos.sql`
7. `migraciones/13_estado_beneficiario_corregir.sql`
8. `migraciones/14_beneficiario_historial_revision.sql`
9. `12_seed_beneficiarios_ayudas.sql`
10. `13_seed_solicitudes_beneficiarios.sql`
11. `15_sprint6_notificaciones_bajas_reportes.sql`
