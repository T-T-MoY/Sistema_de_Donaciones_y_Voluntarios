// src/controllers/campanaController.ts
// ============================================================================
// CAPA: Controlador de Campañas y Actividades.
// ============================================================================
import type { Request, Response } from 'express';
import { campanaService } from '../services/campanaService';

export const campanaController = {
  // --- Campañas ---
  async listar(req: Request, res: Response) {
    const { estado, q } = req.query;
    const campanas = await campanaService.listarCampanas({
      estado: estado as string,
      q: q as string,
    });
    res.json(campanas);
  },

  async listarPublicas(req: Request, res: Response) {
    const { q } = req.query;
    const campanas = await campanaService.listarCampanas({
      estado: 'Activa',
      q: q as string,
    });
    res.json(campanas);
  },

  async obtenerPorId(req: Request, res: Response) {
    const id = Number(req.params.id);
    const campana = await campanaService.obtenerCampanaPorId(id);
    res.json(campana);
  },

  async crear(req: Request, res: Response) {
    const adminId = (req as any).usuario.id_usuario;
    const campana = await campanaService.crearCampana(req.body, adminId);
    res.status(201).json({
      mensaje: 'Campaña creada exitosamente',
      campana,
    });
  },

  async actualizar(req: Request, res: Response) {
    const id = Number(req.params.id);
    const campana = await campanaService.actualizarCampana(id, req.body);
    res.json({
      mensaje: 'Campaña actualizada exitosamente',
      campana,
    });
  },

  async eliminar(req: Request, res: Response) {
    const id = Number(req.params.id);
    await campanaService.eliminarCampana(id);
    res.json({ mensaje: 'Campaña cancelada/archivada exitosamente' });
  },

  // --- Actividades ---
  async listarActividades(req: Request, res: Response) {
    const { id_campana, id_solicitud, tipo, estado, q, solo_recoleccion, sin_asociacion } = req.query;
    const usuarioId = (req as any).usuario?.id_usuario;
    const actividades = await campanaService.listarActividades({
      id_campana: id_campana ? Number(id_campana) : undefined,
      id_solicitud: id_solicitud ? Number(id_solicitud) : undefined,
      tipo: tipo as string,
      estado: estado as string,
      usuario_id: usuarioId,
      q: q as string,
      solo_recoleccion: solo_recoleccion === 'true' || solo_recoleccion === '1',
      sin_asociacion: sin_asociacion === 'true' || sin_asociacion === '1',
    });
    res.json(actividades);
  },

  async listarActividadesPublicas(req: Request, res: Response) {
    const { id_campana, tipo, q, sin_asociacion } = req.query;
    const filtrarSinAsociacion =
      sin_asociacion !== undefined
        ? sin_asociacion === 'true' || sin_asociacion === '1'
        : !id_campana; // Por defecto true para landing principal: solo actividades independientes sin campaña ni solicitud de ayuda

    const actividades = await campanaService.listarActividades({
      id_campana: id_campana ? Number(id_campana) : undefined,
      tipo: tipo as string,
      estado: 'Planificada',
      q: q as string,
      sin_asociacion: filtrarSinAsociacion,
    });
    res.json(actividades);
  },

  async obtenerActividadPorId(req: Request, res: Response) {
    const id = Number(req.params.id);
    const usuarioId = (req as any).usuario?.id_usuario;
    const actividad = await campanaService.obtenerActividadPorId(id, usuarioId);
    res.json(actividad);
  },

  async crearActividad(req: Request, res: Response) {
    const creadorId = (req as any).usuario.id_usuario;
    const actividad = await campanaService.crearActividad(req.body, creadorId);
    res.status(201).json({
      mensaje: 'Actividad creada exitosamente',
      actividad,
    });
  },

  async actualizarActividad(req: Request, res: Response) {
    const id = Number(req.params.id);
    const actividad = await campanaService.actualizarActividad(id, req.body);
    res.json({
      mensaje: 'Actividad actualizada exitosamente',
      actividad,
    });
  },

  async eliminarActividad(req: Request, res: Response) {
    const id = Number(req.params.id);
    await campanaService.eliminarActividad(id);
    res.json({ mensaje: 'Actividad cancelada exitosamente' });
  },

  // --- Fotografías de actividades ---
  async listarFotosActividadPublicas(req: Request, res: Response) {
    const id = Number(req.params.id);
    res.json(await campanaService.listarFotosActividadPublicas(id));
  },

  async verFotoActividadPublica(req: Request, res: Response) {
    const id = Number(req.params.id);
    const fotoId = Number(req.params.fotoId);
    const foto = await campanaService.obtenerFotoActividadPublica(id, fotoId);
    res.type(foto.mime_type);
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(foto.nombre_original)}"`);
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.sendFile(foto.ruta, (err) => {
      if (err && !res.headersSent) res.status(404).json({ error: 'Archivo de fotografía no encontrado.' });
    });
  },

  async listarFotosActividad(req: Request, res: Response) {
    const id = Number(req.params.id);
    res.json(await campanaService.listarFotosActividad(id));
  },

  async subirFotosActividad(req: Request, res: Response) {
    const id = Number(req.params.id);
    const actorId = (req as any).usuario.id_usuario;
    const files = (req.files ?? []) as Express.Multer.File[];
    const fotos = await campanaService.registrarFotosActividad(id, files, actorId);
    res.status(201).json({ mensaje: 'Fotografías cargadas exitosamente', fotos });
  },

  async verFotoActividad(req: Request, res: Response) {
    const id = Number(req.params.id);
    const fotoId = Number(req.params.fotoId);
    const foto = await campanaService.obtenerFotoActividad(id, fotoId);
    res.type(foto.mime_type);
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(foto.nombre_original)}"`);
    res.sendFile(foto.ruta, (err) => {
      if (err && !res.headersSent) res.status(404).json({ error: 'Archivo de fotografía no encontrado.' });
    });
  },

  async eliminarFotoActividad(req: Request, res: Response) {
    const id = Number(req.params.id);
    const fotoId = Number(req.params.fotoId);
    await campanaService.eliminarFotoActividad(id, fotoId);
    res.json({ mensaje: 'Fotografía eliminada exitosamente' });
  },

  // --- Participaciones / Voluntariado ---
  async inscribirse(req: Request, res: Response) {
    const idActividad = Number(req.params.id);
    const idUsuario = (req as any).usuario.id_usuario;
    const { observaciones } = req.body;
    const participacion = await campanaService.inscribirVoluntario(idActividad, idUsuario, observaciones);
    res.status(201).json({
      mensaje: 'Solicitud para unirse a la actividad enviada exitosamente',
      participacion,
    });
  },

  async listarSolicitudesActividades(_req: Request, res: Response) {
    const solicitudes = await campanaService.listarSolicitudesActividades();
    res.json(solicitudes);
  },

  async revisarSolicitudActividad(req: Request, res: Response) {
    const estado = req.body?.estado;
    if (estado !== 'Confirmado' && estado !== 'Rechazado') {
      res.status(400).json({ error: 'El estado debe ser Confirmado o Rechazado' });
      return;
    }
    const participacion = await campanaService.revisarSolicitudActividad(
      Number(req.params.idParticipacion),
      estado
    );
    res.json({ mensaje: 'Solicitud de actividad revisada exitosamente', participacion });
  },

  async desinscribirse(req: Request, res: Response) {
    const idActividad = Number(req.params.id);
    const idUsuario = (req as any).usuario.id_usuario;
    await campanaService.desinscribirVoluntario(idActividad, idUsuario);
    res.json({ mensaje: 'Inscripción cancelada exitosamente' });
  },

  async listarVoluntariosActividad(req: Request, res: Response) {
    const idActividad = Number(req.params.id);
    const voluntarios = await campanaService.listarVoluntariosActividad(idActividad);
    res.json(voluntarios);
  },

  async listarVoluntariosBloqueados(req: Request, res: Response) {
    const voluntarios = await campanaService.listarVoluntariosBloqueados();
    res.json(voluntarios);
  },

  async listarResumenVoluntarios(_req: Request, res: Response) {
    const resumen = await campanaService.listarResumenVoluntarios();
    res.json(resumen);
  },

  async misActividades(req: Request, res: Response) {
    const idUsuario = (req as any).usuario.id_usuario;
    const participaciones = await campanaService.listarMisActividades(idUsuario);
    res.json(participaciones);
  },

  async registrarAsistencia(req: Request, res: Response) {
    const idParticipacion = Number(req.params.idParticipacion);
    const marcadoPorId = (req as any).usuario?.id_usuario ?? (req as any).usuario?.id ?? null;
    const participacion = await campanaService.registrarAsistencia(idParticipacion, req.body, marcadoPorId);
    res.json({
      mensaje: 'Asistencia registrada exitosamente. Estado de voluntario actualizado.',
      participacion,
    });
  },

  async blockarVoluntario(req: Request, res: Response) {
    const idUsuario = Number(req.params.idUsuario || req.body?.idUsuario);
    const motivo = String(req.body?.motivo || '').trim();
    const tipo = req.body?.tipo === 'AUTOMATICO' ? 'AUTOMATICO' : 'MANUAL';
    const administradorId = (req as any).usuario?.id_usuario ?? (req as any).usuario?.id ?? 0;

    if (!Number.isInteger(idUsuario) || idUsuario <= 0 || !motivo) {
      res.status(400).json({ error: 'ID de voluntario válido y motivo son obligatorios' });
      return;
    }

    await campanaService.bloquearVoluntario(idUsuario, motivo, tipo, administradorId);
    res.json({ mensaje: 'Voluntario bloqueado exitosamente' });
  },

  async desbloquearVoluntario(req: Request, res: Response) {
    const idUsuario = Number(req.params.idUsuario || req.body?.idUsuario);
    const motivo = String(req.body?.motivo || '').trim() || 'Desbloqueado por administración';
    const administradorId = (req as any).usuario?.id_usuario ?? (req as any).usuario?.id ?? 0;

    if (!Number.isInteger(idUsuario) || idUsuario <= 0) {
      res.status(400).json({ error: 'ID de voluntario válido es obligatorio' });
      return;
    }

    await campanaService.desbloquearVoluntario(idUsuario, motivo, administradorId);
    res.json({ mensaje: 'Voluntario desbloqueado exitosamente' });
  },

  async obtenerReporteCampana(req: Request, res: Response) {
    const id = Number(req.params.id);
    const reporte = await campanaService.obtenerReporteCampana(id);
    res.json(reporte);
  },

  async obtenerReporteActividad(req: Request, res: Response) {
    const id = Number(req.params.id);
    const reporte = await campanaService.obtenerReporteActividad(id);
    res.json(reporte);
  },
};
