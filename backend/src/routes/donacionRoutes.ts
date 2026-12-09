// src/routes/donacionRoutes.ts
import { Router } from 'express';
import multer from 'multer';
import type { Request, Response, NextFunction } from 'express';
import { verificarToken, esCoordinadorOAdmin } from '../middlewares/authMiddleware';
import { requerirRol } from '../middlewares/donacionAccess';
import { donacionController as c } from '../controllers/donacionController';
import { DonacionValidationError } from '../validators/donacionValidator';

const router = Router();
const fotosUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 5 },
  fileFilter: (_req, file, cb) => {
    if (['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) cb(null, true);
    else cb(new Error('Formato de imagen no permitido.'));
  },
});

// --- Limitador anti-spam en memoria para donaciones públicas (5 / 15 min por IP) ---
const VENTANA_MS = 15 * 60 * 1000;
const MAX_POR_VENTANA = 5;
const intentosPublicos = new Map<string, number[]>();

const limitarDonacionPublica = (req: Request, res: Response, next: NextFunction): void => {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const ahora = Date.now();
  const recientes = (intentosPublicos.get(ip) ?? []).filter((t) => ahora - t < VENTANA_MS);
  if (recientes.length >= MAX_POR_VENTANA) {
    res.status(429).json({
      error: 'Has enviado varios aportes en pocos minutos. Espera unos instantes antes de volver a intentarlo.',
    });
    return;
  }
  recientes.push(ahora);
  intentosPublicos.set(ip, recientes);
  next();
};

// --- RUTAS PÚBLICAS (sin token, solo botón "Ayúdanos" económico con comprobante) ---
router.get('/publicas/campanas', c.campanasActivasPublicas);
router.post('/publicas', limitarDonacionPublica, fotosUpload.single('comprobante'), c.registrarPublicaEconomica);

// --- A partir de aquí todo requiere autenticación JWT ---
router.use(verificarToken);

const admin = requerirRol('Administrador');
const todos = requerirRol('Administrador', 'Donante', 'Voluntario', 'Beneficiario');
const registran = requerirRol('Administrador', 'Voluntario');
const voluntario = requerirRol('Voluntario');

router.get('/inventario', admin, c.inventario);
router.patch('/inventario/:id(\\d+)/ubicacion', admin, c.reubicarInventario);
router.get('/almacen/estantes', registran, c.estantes);
router.post('/almacen/estantes', admin, c.crearEstante);

router.get('/catalogos', todos, c.catalogos);
router.get('/campanas-activas', todos, c.campanasActivas);
router.get('/mi-ubicacion', todos, c.miUbicacion);
router.get('/donantes/buscar', registran, c.buscarDonantes);
router.post('/donantes/rapido', registran, c.crearDonanteRapido);
router.get('/voluntarios-recojo', registran, c.voluntariosRecojo);
router.get('/recojos', registran, c.listarRecojosMapa);
router.get('/gastos-recojo', esCoordinadorOAdmin, c.gastosRecojo);
router.get('/fondo-economico', esCoordinadorOAdmin, c.fondoEconomico);
router.get('/beneficiarios-asignables', admin, c.beneficiariosAsignables);

router.get('/reportes', admin, c.reporte);
router.get('/asignables', admin, c.asignables);
router.get('/asignaciones', admin, c.listarAsignaciones);
router.post('/asignaciones/:idAsignacion(\\d+)/cancelar', admin, c.cancelarAsignacion);
router.get('/entregas/pendientes', admin, c.entregasPendientes);
router.get('/entregas', admin, c.historialEntregas);
router.post('/entregas', admin, c.registrarEntrega);

router.post('/presencial', registran, c.registrarPresencial);
router.post('/', c.registrarPropia);

router.get('/:id(\\d+)/fotos', todos, c.fotos);
router.post('/:id(\\d+)/fotos', todos, fotosUpload.array('fotos', 5), c.subirFotos);
router.get('/:id(\\d+)/fotos/:fotoId(\\d+)', todos, c.verFoto);
router.patch('/:id(\\d+)/recojo', voluntario, c.actualizarRecojo);

router.get('/', todos, c.listar);
router.get('/:id(\\d+)', todos, c.obtener);
router.patch('/:id(\\d+)', admin, c.modificar);
router.post('/:id(\\d+)/anular', admin, c.anular);
router.post('/:id(\\d+)/recepciones', admin, c.registrarRecepcion);
router.post('/:id(\\d+)/asignaciones', admin, c.asignar);
router.get('/:id(\\d+)/auditoria', admin, c.auditoria);

router.use((err: Error, _req: Request, res: Response, next: NextFunction) => {
  if (err instanceof DonacionValidationError) {
    res.status(400).json({ error: err.message, errores: err.errores });
    return;
  }
  next(err);
});

export default router;