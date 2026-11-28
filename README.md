# 🤝 Sistema de Donaciones y Voluntariados

**Versión online:** frontend React y API Node.js desplegados en servicios administrados, con PostgreSQL en Neon Tech.

![Node.js](https://img.shields.io/badge/Node.js-20-339933?style=for-the-badge&logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-4-000000?style=for-the-badge&logo=express&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-18-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Neon-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)
![Render](https://img.shields.io/badge/Backend-Render-46E3B7?style=for-the-badge&logo=render&logoColor=black)
![Vercel](https://img.shields.io/badge/Frontend-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)

Este README se centra en los servicios y la configuración de despliegue de `online_version`. La documentación funcional y técnica general del sistema está en [`main`](https://github.com/T-T-MoY/Sistema_de_Donaciones_y_Voluntarios/tree/main).

## Servicios

| Servicio | Uso | Configuración en el proyecto |
|---|---|---|
| [Vercel](https://vercel.com) | Publica la aplicación web y sus rutas SPA. | Raíz `frontend/`; build `npm run build`; salida `dist/`; reglas en [`frontend/vercel.json`](frontend/vercel.json). También se integra Vercel Analytics en el frontend. |
| [Render](https://render.com) | Ejecuta la API Node.js/Express. | Raíz `backend/`; build `npm install && npm run build`; inicio `npm start`; health check `/api/health`. Definición en [`render.yaml`](render.yaml). |
| [Neon Tech](https://neon.tech) | Aloja PostgreSQL para la aplicación publicada. | El backend conecta mediante `DATABASE_URL` y SSL. |
| [Brevo](https://www.brevo.com) | Envía correos transaccionales mediante su API SMTP HTTPS. | Requiere `BREVO_API_KEY` y `EMAIL_USER`; nombre del remitente opcional con `EMAIL_FROM_NAME`. |

### Stack desplegado

| Componente | Tecnologías |
|---|---|
| Backend | Node.js 20, Express 4 y TypeScript; PostgreSQL con `pg` |
| Frontend | React 18, Vite 8 y TypeScript; Vercel Analytics |
| Base de datos | PostgreSQL administrado por Neon Tech |
| Correo | API de Brevo |

En desarrollo local, Docker Compose puede ejecutar PostgreSQL, la API y el frontend. La configuración está en [`compose.yaml`](compose.yaml); para levantar solo PostgreSQL se puede usar [`compose.db.yaml`](compose.db.yaml). Estos contenedores son la alternativa local y no sustituyen los servicios online indicados arriba.

## URLs publicadas

| Recurso | URL |
|---|---|
| Aplicación web | https://sistema-de-donaciones-y-voluntarios.vercel.app/ |
| API | https://sistema-de-donaciones-y-voluntarios.onrender.com/api |
| Health check | https://sistema-de-donaciones-y-voluntarios.onrender.com/api/health |

Si los dominios cambian en los paneles de Vercel o Render, actualiza esta tabla y las variables relacionadas.

## Configuración del despliegue

### Vercel — frontend

Configura el proyecto con `frontend/` como directorio raíz. El build produce `dist/`, y `frontend/vercel.json` redirige las rutas de la aplicación a `index.html`.

Variable de entorno:

| Variable | Valor |
|---|---|
| `VITE_API_URL` | URL pública de la API, por ejemplo `https://sistema-de-donaciones-y-voluntarios.onrender.com/api` |

Las variables `VITE_*` se incorporan al frontend durante el build; después de cambiarlas, vuelve a desplegar.

### Render — backend

El servicio se define en `render.yaml` con `backend/` como raíz, Node.js, `npm install && npm run build` como build y `npm start` para iniciar. El endpoint de salud es `/api/health`.

Configura estas variables en el entorno del servicio:

| Variable | Uso |
|---|---|
| `NODE_ENV` | `production` |
| `PORT` | Puerto HTTP (`4000` por defecto en la configuración del proyecto) |
| `DATABASE_URL` | Cadena de conexión de Neon con SSL habilitado |
| `JWT_SECRET` | Clave privada para firmar tokens |
| `FRONTEND_URL` | Origen público del frontend en Vercel, usado por CORS y enlaces de correo |
| `BREVO_API_KEY` | Clave de API de Brevo para envío de correo |
| `EMAIL_USER` | Dirección remitente verificada en Brevo |
| `EMAIL_FROM_NAME` | Nombre visible del remitente (opcional) |

`render.yaml` marca los valores sensibles para cargarlos desde el panel de Render. No guardes claves ni cadenas de conexión en el repositorio.

### Neon Tech — PostgreSQL

Crea una base PostgreSQL en Neon y configura su cadena de conexión pooled como `DATABASE_URL` en Render. El backend habilita SSL al conectar usando esta variable. Las credenciales y la URL de conexión no forman parte de este README.

### Brevo — correo transaccional

El backend llama a la API de Brevo para enviar correos. Configura una clave válida en `BREVO_API_KEY` y una dirección remitente verificada en `EMAIL_USER`; `EMAIL_FROM_NAME` permite personalizar el nombre mostrado.

## Referencias de configuración

- Variables de backend: [`backend/.env.example`](backend/.env.example)
- Variables de frontend: [`frontend/.env.example`](frontend/.env.example)
- Configuración de Render: [`render.yaml`](render.yaml)
- Reescrituras y build de Vercel: [`frontend/vercel.json`](frontend/vercel.json)

Los archivos `.env.example` son plantillas. Usa variables propias en los paneles de los proveedores y no publiques secretos.
