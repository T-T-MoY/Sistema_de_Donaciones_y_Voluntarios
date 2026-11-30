
/**
 * ============================================================================
 * ARCHIVO: app.ts
 * CAPA: Configuración de la Aplicación Express
 *
 * PROPÓSITO:
 * Centraliza la configuración de Express y el registro de todas las rutas
 * del sistema de donaciones y voluntariado.
 * ============================================================================
 */

import express from 'express';
import type { Application, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import path from 'path';

// ============================================================================
// IMPORTACIÓN DE RUTAS
// ============================================================================

// Gestión de usuarios y autenticación
import authRoutes from './routes/authRoutes';
import userRoutes from './routes/userRoutes';
import donacionRoutes from './routes/donacionRoutes';
import campanaRoutes from './routes/campanaRoutes';

// Gestión de voluntarios
import disponibilidadRoutes from './routes/disponibilidadRoutes';
import voluntarioSolicitudesRoutes from './routes/voluntarioSolicitudesRoutes';
import ayudaRoutes from './routes/ayudaRoutes';

// Seguimiento general del voluntariado
import seguimientoRoutes from './seguimiento/seguimientoRoutes';
import sprint6Routes from './routes/sprint6Routes';

// ============================================================================
// IMPORTACIÓN DE MIDDLEWARES GLOBALES
// ============================================================================

import { errorMiddleware, notFoundMiddleware } from './middlewares/errorMiddleware';

// ============================================================================
// INICIALIZACIÓN DE EXPRESS
// ============================================================================

export const app: Application = express();

app.disable('x-powered-by');

// ============================================================================
// MIDDLEWARES GLOBALES
// ============================================================================

const frontendOrigins = new Set(
  (process.env.FRONTEND_URL || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
    .concat(['http://localhost:5173', 'http://127.0.0.1:5173'])
);

app.use(
  cors({
    origin: (origin, callback) => {
      // Permite llamadas sin Origin (curl/PowerShell) y los orígenes locales autorizados.
      if (!origin || frontendOrigins.has(origin)) return callback(null, true);
      return callback(new Error(`Origen no permitido por CORS: ${origin}`));
    },
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

app.use(express.json());

app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// Logger simple
app.use((req: Request, _res: Response, next: NextFunction) => {
  console.log(`📡 [${req.method}] ${req.url} - ${new Date().toLocaleTimeString()}`);
  next();
});

// ============================================================================
// HEALTH CHECK
// ============================================================================

app.get('/api/health', (_req: Request, res: Response) => {
  res.status(200).json({
    status: 'OK',
    message: 'Backend de Donaciones y Voluntariado funcionando correctamente',
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/health/db', async (_req: Request, res: Response) => {
  try {
    const { pool } = await import('./config/database');
    const result = await pool.query('SELECT current_database() AS database, NOW() AS server_time');
    res.status(200).json({ status: 'OK', database: result.rows[0].database, timestamp: result.rows[0].server_time });
  } catch (err) {
    console.error('[Health DB] PostgreSQL no disponible:', (err as Error).message);
    res.status(503).json({ status: 'ERROR', message: 'El backend responde, pero no puede conectarse a PostgreSQL.' });
  }
});

// ============================================================================
// RUTAS DE LA API
// ============================================================================

app.use('/api/auth', authRoutes);
app.use('/api/usuarios', userRoutes);
app.use('/api/donaciones', donacionRoutes);

// Gestión de campañas y actividades
app.use('/api/campanas', campanaRoutes);

// Gestión de voluntarios: Mi Disponibilidad
app.use('/api/voluntarios', disponibilidadRoutes);
app.use('/api/voluntarios', voluntarioSolicitudesRoutes);

// Iteración 5: beneficiarios y ayudas
app.use('/api/ayudas', ayudaRoutes);

// Seguimiento general del voluntariado
app.use('/api/seguimiento', seguimientoRoutes);

// Sprint 6: reportes, notificaciones, destinatarios y auditoría
app.use('/api/sprint6', sprint6Routes);

// ============================================================================
// RUTA PRINCIPAL
// ============================================================================

app.get('/', (_req: Request, res: Response) => {
  res.json({
    message: 'API del sistema de donaciones y voluntariado funcionando correctamente',
  });
});

// ============================================================================
// RUTA 404 Y MANEJO GLOBAL DE ERRORES
// ============================================================================

app.use(notFoundMiddleware);
app.use(errorMiddleware);

export default app;
