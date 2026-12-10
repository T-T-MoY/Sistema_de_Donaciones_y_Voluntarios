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

En instalaciones nuevas, estas estructuras forman parte de `database/schemas.sql`.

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

## 2. Instalación y actualización

En una instalación nueva, `database/schemas.sql` incluye las tablas, funciones y disparadores de Sprint 6; `database/inserts.sql` carga los datos iniciales. Docker procesa ambos archivos, en ese orden, únicamente cuando el volumen de PostgreSQL está vacío.

Estos archivos consolidados no deben ejecutarse como migración en una instalación existente: incluyen el esquema inicial y datos de prueba. Conserva un respaldo y prepara una migración específica antes de actualizar. No uses `docker compose down -v` si necesitas conservar los datos.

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

## 4. Seeds y notificaciones

La consolidación ordena las extensiones del esquema antes de cargar los datos iniciales:

- Las columnas complementarias del beneficiario existen antes de cargar sus datos.
- La restricción de estado del beneficiario admite los estados usados por los registros iniciales.

`database/inserts.sql` activa temporalmente `app.seed_mode` para impedir notificaciones automáticas provocadas por datos de ejemplo, y lo desactiva al terminar. Las notificaciones reales quedan habilitadas una vez inicializado el sistema.
