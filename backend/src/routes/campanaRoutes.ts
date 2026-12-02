// src/routes/campanaRoutes.ts
// ============================================================================
// RUTAS: Módulo de Gestión de Campañas y Actividades
// ============================================================================
import { Router } from 'express';
import multer from 'multer';
import { campanaController as c } from '../controllers/campanaController';
import {verificarToken,esAdmin,esCoordinadorOAdmin,esCoordinador} from '../middlewares/authMiddleware';
import { asyncHandler } from '../middlewares/asyncHandler';

const router = Router();

const fotosUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 5 },
  fileFilter: (_req, file, cb) => {
    if (['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) cb(null, true);
    else cb(new Error('Formato de imagen no permitido.'));
  },
});

// --- 1. RUTAS PÚBLICAS (Para landing page, no requieren token) ---
router.get('/publicas', asyncHandler(c.listarPublicas));
router.get('/publicas/actividades', asyncHandler(c.listarActividadesPublicas));
router.get('/publicas/actividades/:id(\\d+)/fotos', asyncHandler(c.listarFotosActividadPublicas));
router.get('/publicas/actividades/:id(\\d+)/fotos/:fotoId(\\d+)', asyncHandler(c.verFotoActividadPublica));
router.get('/publicas/:id(\\d+)', asyncHandler(c.obtenerPorId));

// --- 2. RUTAS PROTEGIDAS (Requieren autenticación) ---
router.use(verificarToken);

// Participación personal del usuario autenticado (Donante, Voluntario, Usuario, etc.)
router.get('/mis-actividades', asyncHandler(c.misActividades));
router.post('/actividades/:id(\\d+)/inscribirse', asyncHandler(c.inscribirse));
router.post('/actividades/:id(\\d+)/desinscribirse', asyncHandler(c.desinscribirse));

// Consulta general autenticada
router.get('/actividades', asyncHandler(c.listarActividades));
router.get('/actividades/solicitudes', esCoordinadorOAdmin, asyncHandler(c.listarSolicitudesActividades));
router.patch('/actividades/solicitudes/:idParticipacion(\\d+)', esCoordinadorOAdmin, asyncHandler(c.revisarSolicitudActividad));
router.get('/actividades/:id(\\d+)', asyncHandler(c.obtenerActividadPorId));
router.get('/actividades/:id(\\d+)/reporte', asyncHandler(c.obtenerReporteActividad));
router.get('/actividades/:id(\\d+)/fotos', asyncHandler(c.listarFotosActividad));
router.get('/actividades/:id(\\d+)/fotos/:fotoId(\\d+)', asyncHandler(c.verFotoActividad));
router.post(
  '/actividades/:id(\\d+)/fotos',
  esCoordinadorOAdmin,
  fotosUpload.array('fotos', 5),
  asyncHandler(c.subirFotosActividad)
);
router.delete(
  '/actividades/:id(\\d+)/fotos/:fotoId(\\d+)',
  esCoordinadorOAdmin,
  asyncHandler(c.eliminarFotoActividad)
);
router.get('/:id(\\d+)/reporte', asyncHandler(c.obtenerReporteCampana));
router.get('/:id(\\d+)', asyncHandler(c.obtenerPorId));
router.get('/', asyncHandler(c.listar));

// Coordinador o Administrador: consultar voluntarios inscritos
router.get('/actividades/:id(\\d+)/voluntarios', esCoordinadorOAdmin, asyncHandler(c.listarVoluntariosActividad));

// Coordinador o Administrador: registrar asistencia
router.post('/actividades/participaciones/:idParticipacion(\\d+)/asistencia', esCoordinadorOAdmin, asyncHandler(c.registrarAsistencia));

// Bloqueo, desbloqueo y resumen de voluntarios (Administrador o Coordinador)
router.get('/voluntarios/resumen', esCoordinadorOAdmin, asyncHandler(c.listarResumenVoluntarios));
router.get('/voluntarios/bloqueados', esCoordinadorOAdmin, asyncHandler(c.listarVoluntariosBloqueados));
router.post('/voluntarios/:idUsuario(\\d+)/bloquear', esCoordinadorOAdmin, asyncHandler(c.blockarVoluntario));
router.post('/voluntarios/:idUsuario(\\d+)/desbloquear', esCoordinadorOAdmin, asyncHandler(c.desbloquearVoluntario));

// CRUD de Campañas y Actividades (Solo Administrador)
router.post('/', esAdmin, asyncHandler(c.crear));
router.put('/:id(\\d+)', esAdmin, asyncHandler(c.actualizar));
router.delete('/:id(\\d+)', esAdmin, asyncHandler(c.eliminar));

router.post('/actividades', esAdmin, asyncHandler(c.crearActividad));
router.put('/actividades/:id(\\d+)', esAdmin, asyncHandler(c.actualizarActividad));
router.delete('/actividades/:id(\\d+)', esAdmin, asyncHandler(c.eliminarActividad));

export default router;
