// src/services/campanaService.ts
// ============================================================================
// CAPA: Servicio. Lógica de negocio de Campañas y Actividades.
// ============================================================================
import { randomUUID } from 'crypto';
import { campanaRepository } from '../repositories/campanaRepository';
import type {
  Campana,
  CampanaCrearDTO,
  CampanaActualizarDTO,
  Actividad,
  ActividadCrearDTO,
  ActividadActualizarDTO,
  ActividadFoto,
  ParticipacionItem,
  RegistroAsistenciaDTO,
  TipoActividad,
  ReporteCampana,
  ReporteActividad,
  VoluntarioResumen,
} from '../models/campanaModel';
import { TIPOS_ACTIVIDAD } from '../models/campanaModel';
import { AppError } from '../utils/AppError';
import { notificacionService } from './notificacionService';

const COORDENADAS_FUERA_DE_RANGO =
  'Las coordenadas no son válidas: la latitud debe estar entre -90 y 90 y la longitud entre -180 y 180.';

const validarCoordenadas = (
  latitud: number | null | undefined,
  longitud: number | null | undefined
): void => {
  const tieneLat = latitud !== null && latitud !== undefined;
  const tieneLng = longitud !== null && longitud !== undefined;
  if (tieneLat !== tieneLng) {
    throw new AppError('Debes indicar latitud y longitud juntas o dejar ambas vacías.', 400);
  }
  if (!tieneLat || !tieneLng) return;
  if (
    !Number.isFinite(Number(latitud)) ||
    !Number.isFinite(Number(longitud)) ||
    Number(latitud) < -90 ||
    Number(latitud) > 90 ||
    Number(longitud) < -180 ||
    Number(longitud) > 180
  ) {
    throw new AppError(COORDENADAS_FUERA_DE_RANGO, 400);
  }
};

const normalizarTipo = (tipo: unknown): TipoActividad | undefined => {
  if (tipo === undefined || tipo === null || tipo === '') return undefined;
  const valor = String(tipo).toUpperCase();
  if (!(TIPOS_ACTIVIDAD as readonly string[]).includes(valor)) {
    throw new AppError('El tipo de actividad no es válido.', 400);
  }
  return valor as TipoActividad;
};

const idOpcional = (valor: unknown, campo: string): number | null => {
  if (valor === undefined || valor === null || valor === '') return null;
  const n = Number(valor);
  if (!Number.isInteger(n) || n <= 0) {
    throw new AppError(`El identificador de ${campo} no es válido.`, 400);
  }
  return n;
};

const inferirTipo = (p: {
  id_campana: number | null;
  solicitud_ayuda_id: number | null;
  id_donacion: number | null;
  es_recoleccion: boolean;
}): TipoActividad => {
  if (p.id_campana) return 'CAMPANA';
  if (p.solicitud_ayuda_id) return 'SOLICITUD_AYUDA';
  if (p.es_recoleccion || p.id_donacion) return 'INVENTARIO';
  return 'GENERAL';
};

/**
 * Valida que la asociación declarada sea coherente:
 *  - CAMPANA           → exactamente una campaña, sin solicitud.
 *  - SOLICITUD_AYUDA   → exactamente una solicitud, sin campaña.
 *  - INVENTARIO        → puede apuntar a una donación, sin campaña/solicitud.
 *  - GENERAL           → independiente, sin campaña/solicitud.
 */
const validarAsociacion = async (p: {
  tipo: TipoActividad;
  id_campana: number | null;
  solicitud_ayuda_id: number | null;
  id_donacion: number | null;
  es_recoleccion: boolean;
}): Promise<void> => {
  if (p.tipo === 'CAMPANA') {
    if (!p.id_campana) {
      throw new AppError('Una actividad de campaña debe estar asociada a una campaña.', 400);
    }
    if (p.solicitud_ayuda_id) {
      throw new AppError('Una actividad de campaña no puede estar asociada a una solicitud de ayuda.', 400);
    }
    if (!(await campanaRepository.existeCampana(p.id_campana))) {
      throw new AppError('La campaña indicada no existe.', 404);
    }
  } else if (p.tipo === 'SOLICITUD_AYUDA') {
    if (!p.solicitud_ayuda_id) {
      throw new AppError('Una actividad de ayuda debe estar asociada a una solicitud de ayuda.', 400);
    }
    if (p.id_campana) {
      throw new AppError('Una actividad de ayuda no puede estar asociada a una campaña.', 400);
    }
    if (!(await campanaRepository.obtenerSolicitudResumen(p.solicitud_ayuda_id))) {
      throw new AppError('La solicitud de ayuda indicada no existe.', 404);
    }
  } else {
    if (p.id_campana) {
      throw new AppError('Solo las actividades de tipo CAMPANA pueden asociarse a una campaña.', 400);
    }
    if (p.solicitud_ayuda_id) {
      throw new AppError('Solo las actividades de tipo SOLICITUD_AYUDA pueden asociarse a una solicitud.', 400);
    }
  }

  if (p.id_donacion !== null && p.id_donacion !== undefined) {
    const donacion = await campanaRepository.obtenerDonacionRecojo(p.id_donacion);
    if (!donacion) throw new AppError('La donación indicada no existe.', 404);
  }

  if (p.es_recoleccion) {
    if (!p.id_donacion) {
      throw new AppError(
        'Una actividad de recolección debe estar vinculada a una donación con recojo para conservar los datos del donante.',
        400
      );
    }
    const donacion = await campanaRepository.obtenerDonacionRecojo(p.id_donacion);
    if (!donacion || !donacion.direccion_recojo) {
      throw new AppError('La donación indicada no tiene datos de recojo registrados.', 400);
    }
  }
};

const MIME_PERMITIDOS = ['image/jpeg', 'image/png', 'image/webp'];

const detectarMimeReal = (buffer: Buffer): string => {
  const jpeg = buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const png =
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const webp =
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP';
  return jpeg ? 'image/jpeg' : png ? 'image/png' : webp ? 'image/webp' : '';
};

export const campanaService = {
  // Campañas
  async listarCampanas(filtros: { estado?: string; q?: string } = {}): Promise<Campana[]> {
    return campanaRepository.listar(filtros);
  },

  async obtenerCampanaPorId(id: number): Promise<Campana> {
    const c = await campanaRepository.obtenerPorId(id);
    if (!c) throw new AppError('Campaña no encontrada', 404);
    return c;
  },

  async crearCampana(data: CampanaCrearDTO, idAdmin: number): Promise<Campana> {
    if (!data.nombre || data.nombre.trim() === '') {
      throw new AppError('El nombre de la campaña es obligatorio', 400);
    }
    if (!data.fecha_inicio) {
      throw new AppError('La fecha de inicio es obligatoria', 400);
    }
    if (data.fecha_fin && data.fecha_fin < data.fecha_inicio) {
      throw new AppError('La fecha de fin no puede ser anterior a la fecha de inicio', 400);
    }
    const campana = await campanaRepository.crear(data, idAdmin);
    if (['Planificada', 'Activa'].includes(campana.estado)) {
      void notificacionService.notificarRoles(
        {
          voluntariosTodos: true,
          donantes: true,
          beneficiariosVerificados: true,
          excluirUsuarioId: idAdmin,
        },
        {
          tipo: 'NUEVA_CAMPANA',
          titulo: `Nueva campaña: ${campana.nombre}`,
          mensaje: `Se publicó la campaña "${campana.nombre}" (inicio: ${campana.fecha_inicio}). ¡Conoce cómo apoyar o participar!`,
          entidad: 'campana',
          idEntidad: campana.id_campana,
        }
      );
    }
    return campana;
  },

  async actualizarCampana(id: number, data: CampanaActualizarDTO): Promise<Campana> {
    const previa = await this.obtenerCampanaPorId(id);
    if (data.fecha_inicio && data.fecha_fin && data.fecha_fin < data.fecha_inicio) {
      throw new AppError('La fecha de fin no puede ser anterior a la fecha de inicio', 400);
    }
    const actualizada = await campanaRepository.actualizar(id, data);
    if (!actualizada) throw new AppError('Error al actualizar la campaña', 500);
    if (
      ['Planificada', 'Activa'].includes(actualizada.estado) &&
      !['Planificada', 'Activa'].includes(previa.estado)
    ) {
      void notificacionService.notificarRoles(
        {
          voluntariosTodos: true,
          donantes: true,
          beneficiariosVerificados: true,
          excluirUsuarioId: actualizada.id_administrador,
        },
        {
          tipo: 'NUEVA_CAMPANA',
          titulo: `Campaña activa: ${actualizada.nombre}`,
          mensaje: `La campaña "${actualizada.nombre}" se encuentra ${actualizada.estado.toLowerCase()} (inicio: ${actualizada.fecha_inicio}).`,
          entidad: 'campana',
          idEntidad: actualizada.id_campana,
        }
      );
    }
    return actualizada;
  },

  async eliminarCampana(id: number): Promise<void> {
    const eliminada = await campanaRepository.eliminar(id);
    if (!eliminada) throw new AppError('Campaña no encontrada o no se pudo eliminar', 404);
  },

  // Actividades
  async listarActividades(
    filtros: {
      id_campana?: number;
      id_solicitud?: number;
      tipo?: string;
      estado?: string;
      usuario_id?: number;
      q?: string;
      solo_recoleccion?: boolean;
      sin_asociacion?: boolean;
    } = {}
  ): Promise<Actividad[]> {
    return campanaRepository.listarActividades(filtros);
  },

  async obtenerActividadPorId(id: number, usuarioId?: number): Promise<Actividad> {
    const act = await campanaRepository.obtenerActividadPorId(id, usuarioId);
    if (!act) throw new AppError('Actividad no encontrada', 404);
    return act;
  },

  async crearActividad(data: ActividadCrearDTO, creadorId: number): Promise<Actividad> {
    if (!data.nombre || data.nombre.trim() === '') {
      throw new AppError('El nombre de la actividad es obligatorio', 400);
    }
    if (!data.fecha) {
      throw new AppError('La fecha de la actividad es obligatoria', 400);
    }
    if (!data.hora_inicio || !data.hora_fin) {
      throw new AppError('La hora de inicio y de fin son obligatorias', 400);
    }
    if (data.hora_fin <= data.hora_inicio) {
      throw new AppError('La hora de fin debe ser posterior a la hora de inicio', 400);
    }
    if (!data.lugar || data.lugar.trim() === '') {
      throw new AppError('El lugar de la actividad es obligatorio', 400);
    }
    if (!data.max_voluntarios || data.max_voluntarios <= 0) {
      throw new AppError('El cupo máximo de voluntarios debe ser mayor a 0', 400);
    }

    const idCampana = idOpcional(data.id_campana, 'la campaña');
    const idSolicitud = idOpcional(data.solicitud_ayuda_id, 'la solicitud de ayuda');
    const idDonacion = idOpcional(data.id_donacion, 'la donación');
    const esRecoleccion = data.es_recoleccion === true;

    validarCoordenadas(data.latitud, data.longitud);

    let latitud = data.latitud ?? null;
    let longitud = data.longitud ?? null;
    if (esRecoleccion && idDonacion && (latitud === null || longitud === null)) {
      const donacion = await campanaRepository.obtenerDonacionRecojo(idDonacion);
      latitud = donacion?.latitud !== null && donacion?.latitud !== undefined ? Number(donacion.latitud) : null;
      longitud =
        donacion?.longitud !== null && donacion?.longitud !== undefined ? Number(donacion.longitud) : null;
    }

    const tipo =
      normalizarTipo(data.tipo_actividad) ??
      inferirTipo({ id_campana: idCampana, solicitud_ayuda_id: idSolicitud, id_donacion: idDonacion, es_recoleccion: esRecoleccion });

    await validarAsociacion({
      tipo,
      id_campana: idCampana,
      solicitud_ayuda_id: idSolicitud,
      id_donacion: idDonacion,
      es_recoleccion: esRecoleccion,
    });

    const actividad = await campanaRepository.crearActividad(
      {
        ...data,
        tipo_actividad: tipo,
        id_campana: idCampana,
        solicitud_ayuda_id: idSolicitud,
        id_donacion: idDonacion,
        latitud,
        longitud,
        es_recoleccion: esRecoleccion,
      },
      creadorId
    );
    if (['Planificada', 'En_Curso'].includes(actividad.estado)) {
      void notificacionService.notificarRoles(
        { voluntariosTodos: true, excluirUsuarioId: creadorId },
        {
          tipo: 'NUEVA_ACTIVIDAD',
          titulo: `Nueva actividad: ${actividad.nombre}`,
          mensaje: `Hay una nueva actividad "${actividad.nombre}" el ${actividad.fecha} en ${actividad.lugar}. ¡Inscríbete!`,
          entidad: 'actividad',
          idEntidad: actividad.id_actividad,
        }
      );
    }
    return actividad;
  },

  async actualizarActividad(id: number, data: ActividadActualizarDTO): Promise<Actividad> {
    const actual = await this.obtenerActividadPorId(id);

    if (data.hora_inicio && data.hora_fin && data.hora_fin <= data.hora_inicio) {
      throw new AppError('La hora de fin debe ser posterior a la hora de inicio', 400);
    }
    if (data.max_voluntarios !== undefined && data.max_voluntarios <= 0) {
      throw new AppError('El cupo máximo de voluntarios debe ser mayor a 0', 400);
    }

    const tocaAsociacion =
      data.tipo_actividad !== undefined ||
      data.id_campana !== undefined ||
      data.solicitud_ayuda_id !== undefined ||
      data.id_donacion !== undefined ||
      data.es_recoleccion !== undefined ||
      data.latitud !== undefined ||
      data.longitud !== undefined;

    if (!tocaAsociacion) {
      const actualizada = await campanaRepository.actualizarActividad(id, data);
      if (!actualizada) throw new AppError('Error al actualizar la actividad', 500);
      return actualizada;
    }

    const tipo = normalizarTipo(data.tipo_actividad) ?? actual.tipo_actividad;
    const idCampana =
      tipo === 'CAMPANA'
        ? data.id_campana !== undefined
          ? idOpcional(data.id_campana, 'la campaña')
          : actual.campanas_asociadas?.[0]?.id_campana ?? null
        : null;
    const idSolicitud =
      tipo === 'SOLICITUD_AYUDA'
        ? data.solicitud_ayuda_id !== undefined
          ? idOpcional(data.solicitud_ayuda_id, 'la solicitud de ayuda')
          : actual.solicitud_ayuda_id
        : null;
    const idDonacion =
      data.id_donacion !== undefined ? idOpcional(data.id_donacion, 'la donación') : actual.id_donacion;
    const esRecoleccion =
      data.es_recoleccion !== undefined ? data.es_recoleccion === true : actual.es_recoleccion;

    const latitud = data.latitud !== undefined ? data.latitud : actual.latitud;
    const longitud = data.longitud !== undefined ? data.longitud : actual.longitud;
    validarCoordenadas(latitud, longitud);

    await validarAsociacion({
      tipo,
      id_campana: idCampana,
      solicitud_ayuda_id: idSolicitud,
      id_donacion: idDonacion,
      es_recoleccion: esRecoleccion,
    });

    const actualizada = await campanaRepository.actualizarActividad(id, {
      ...data,
      tipo_actividad: tipo,
      // Enviar id_campana explícitamente permite limpiar el vínculo cuando
      // la actividad deja de pertenecer a una campaña.
      id_campana: tipo === 'CAMPANA' ? idCampana : null,
      solicitud_ayuda_id: idSolicitud,
      id_donacion: idDonacion,
      latitud,
      longitud,
      es_recoleccion: esRecoleccion,
    });
    if (!actualizada) throw new AppError('Error al actualizar la actividad', 500);
    return actualizada;
  },

  async eliminarActividad(id: number): Promise<void> {
    const eliminada = await campanaRepository.eliminarActividad(id);
    if (!eliminada) throw new AppError('Actividad no encontrada o no se pudo eliminar', 404);
  },

  // Fotografías de actividades
  async listarFotosActividadPublicas(idActividad: number): Promise<ActividadFoto[]> {
    const act = await this.obtenerActividadPorId(idActividad);
    if (act.estado === 'Cancelada') {
      throw new AppError('Actividad no disponible', 404);
    }
    const fotos = await campanaRepository.listarFotosActividad(idActividad);
    return fotos.map((f) => ({
      ...f,
      url: `/api/campanas/publicas/actividades/${idActividad}/fotos/${f.id_foto}`,
    })) as ActividadFoto[];
  },

  async obtenerFotoActividadPublica(idActividad: number, idFoto: number) {
    const act = await this.obtenerActividadPorId(idActividad);
    if (act.estado === 'Cancelada') {
      throw new AppError('Actividad no disponible', 404);
    }
    return this.obtenerFotoActividad(idActividad, idFoto);
  },

  async listarFotosActividad(idActividad: number): Promise<ActividadFoto[]> {
    await this.obtenerActividadPorId(idActividad);
    const fotos = await campanaRepository.listarFotosActividad(idActividad);
    return fotos.map((f) => ({
      ...f,
      url: `/api/campanas/actividades/${idActividad}/fotos/${f.id_foto}`,
    })) as ActividadFoto[];
  },

  async registrarFotosActividad(
    idActividad: number,
    files: Express.Multer.File[],
    actorId: number
  ): Promise<ActividadFoto[]> {
    await this.obtenerActividadPorId(idActividad);
    if (!files.length) throw new AppError('Selecciona al menos una fotografía.', 400);
    if (files.length > 5) throw new AppError('Puedes adjuntar hasta 5 fotografías por operación.', 400);

    const fs = await import('fs/promises');
    const path = await import('path');
    const base = path.resolve(process.cwd(), 'storage', 'actividades');
    await fs.mkdir(base, { recursive: true });

    const guardadas: ActividadFoto[] = [];
    for (const file of files) {
      const mimeReal = detectarMimeReal(file.buffer);
      if (
        !MIME_PERMITIDOS.includes(mimeReal) ||
        mimeReal !== file.mimetype ||
        file.size > 5 * 1024 * 1024
      ) {
        throw new AppError('Solo se permiten imágenes JPG, PNG o WEBP válidas de hasta 5 MB.', 400);
      }
      const extension = mimeReal === 'image/jpeg' ? '.jpg' : mimeReal === 'image/png' ? '.png' : '.webp';
      const clave = `${randomUUID()}${extension}`;
      await fs.writeFile(path.join(base, clave), file.buffer, { flag: 'wx' });
      const row = await campanaRepository.insertarFotoActividad({
        id_actividad: idActividad,
        nombre_original: file.originalname.slice(0, 255),
        clave_almacenamiento: clave,
        mime_type: mimeReal,
        tamanio_bytes: file.size,
        usuario_id: actorId,
      });
      guardadas.push({
        ...row,
        url: `/api/campanas/actividades/${idActividad}/fotos/${row.id_foto}`,
      } as ActividadFoto);
    }
    return guardadas;
  },

  async obtenerFotoActividad(idActividad: number, idFoto: number) {
    const foto = await campanaRepository.obtenerFotoActividad(idActividad, idFoto);
    if (!foto) throw new AppError('La fotografía no existe.', 404);
    const path = await import('path');
    return {
      ...foto,
      ruta: path.resolve(process.cwd(), 'storage', 'actividades', foto.clave_almacenamiento),
    };
  },

  async eliminarFotoActividad(idActividad: number, idFoto: number): Promise<void> {
    const foto = await campanaRepository.obtenerFotoActividad(idActividad, idFoto);
    if (!foto) throw new AppError('La fotografía no existe.', 404);
    await campanaRepository.eliminarFotoActividad(idActividad, idFoto);
    try {
      const fs = await import('fs/promises');
      const path = await import('path');
      await fs.unlink(path.resolve(process.cwd(), 'storage', 'actividades', foto.clave_almacenamiento));
    } catch {
      // El archivo pudo eliminarse antes; la fila ya no existe.
    }
  },

  // Participaciones
  async inscribirVoluntario(idActividad: number, idUsuario: number, observaciones?: string): Promise<ParticipacionItem> {
    const act = await this.obtenerActividadPorId(idActividad, idUsuario);
    if (act.estado === 'Finalizada' || act.estado === 'Cancelada') {
      throw new AppError(`No es posible inscribirse a una actividad ${act.estado.toLowerCase()}`, 400);
    }
    const campanaInactiva = act.campanas_asociadas?.find(
      (c) => c.estado === 'Finalizada' || c.estado === 'Cancelada'
    );
    if (campanaInactiva && campanaInactiva.estado) {
      throw new AppError(
        `No es posible inscribirse: la campaña "${campanaInactiva.nombre}" se encuentra ${campanaInactiva.estado.toLowerCase()}`,
        400
      );
    }
    if (act.mi_participacion && ['Inscrito', 'Confirmado', 'Pendiente', 'Asistio'].includes(act.mi_participacion.estado)) {
      throw new AppError('Ya estás inscrito en esta actividad', 400);
    }
    if (act.cupos_disponibles !== undefined && act.cupos_disponibles <= 0) {
      throw new AppError('No hay cupos disponibles en esta actividad', 400);
    }
    // Validación: voluntario bloqueado no puede inscribirse
    const vol = await campanaRepository.obtenerVoluntarioBloqueado(idUsuario);
    if (vol && vol.bloqueado) {
      const motivo = vol.motivo_bloqueo || 'sin motivo';
      const tipo = vol.tipo_bloqueo || 'MANUAL';
      throw new AppError(`No se puede inscribir a un voluntario bloqueado (${tipo}: ${motivo})`, 403);
    }
    // Toda postulación (incluyendo recolecciones) entra como 'Pendiente' para que
    // administración o coordinación la acepte o rechace.
    const participacion = await campanaRepository.inscribirVoluntario(
      idActividad,
      idUsuario,
      observaciones,
      'Pendiente'
    );
    const volNombre = participacion.voluntario_nombre || (await notificacionService.nombreUsuario(idUsuario));
    void notificacionService.notificarRoles(
      { admins: true, coordinadores: true, excluirUsuarioId: idUsuario },
      {
        tipo: 'NUEVA_INSCRIPCION_ACTIVIDAD',
        titulo: `Nueva solicitud de inscripción en "${act.nombre}"`,
        mensaje: `${volNombre} solicitó unirse a la actividad "${act.nombre}" (${act.fecha}).`,
        entidad: 'participa',
        idEntidad: participacion.id_participacion,
      }
    );
    void notificacionService.notificarUsuarios({
      destinatarios: [idUsuario],
      tipo: 'INSCRIPCION_ACTIVIDAD_REGISTRADA',
      titulo: `Solicitud enviada: ${act.nombre}`,
      mensaje: `Tu solicitud para la actividad "${act.nombre}" (${act.fecha} en ${act.lugar}) quedó pendiente de aprobación.`,
      entidad: 'actividad',
      idEntidad: idActividad,
    });
    return participacion;
  },

  async listarSolicitudesActividades(): Promise<ParticipacionItem[]> {
    return campanaRepository.listarSolicitudesActividades();
  },

  async revisarSolicitudActividad(
    idParticipacion: number,
    estado: 'Confirmado' | 'Rechazado'
  ): Promise<ParticipacionItem> {
    const resultado = await campanaRepository.revisarSolicitudActividad(idParticipacion, estado);
    if (resultado.tipo === 'no_encontrada') {
      throw new AppError('Solicitud de actividad no encontrada', 404);
    }
    if (resultado.tipo === 'no_pendiente') {
      throw new AppError('La solicitud ya fue revisada', 409);
    }
    if (resultado.tipo === 'sin_cupos') {
      throw new AppError('No hay cupos disponibles para aprobar esta solicitud', 409);
    }
    if (resultado.tipo === 'actividad_cerrada') {
      throw new AppError('No se puede aprobar una solicitud de una actividad o campaña finalizada', 409);
    }

    // Al aceptar o rechazar un voluntario para una actividad de recolección,
    // sincronizamos el voluntario responsable en donacion_recojo.
    const act = await campanaRepository.obtenerActividadPorId(
      resultado.participacion.id_actividad
    );
    if (act?.es_recoleccion && act.id_donacion) {
      if (estado === 'Confirmado') {
        await campanaRepository.sincronizarVoluntarioRecojo(
          act.id_donacion,
          resultado.participacion.id_voluntario
        );
      } else if (estado === 'Rechazado') {
        await campanaRepository.limpiarVoluntarioRecojoSiRechazado(
          act.id_donacion,
          resultado.participacion.id_voluntario
        );
      }
    }

    void notificacionService.notificarUsuarios({
      destinatarios: [resultado.participacion.id_voluntario],
      tipo: estado === 'Confirmado' ? 'SOLICITUD_ACTIVIDAD_ACEPTADA' : 'SOLICITUD_ACTIVIDAD_RECHAZADA',
      titulo:
        estado === 'Confirmado'
          ? 'Tu inscripción a la actividad fue confirmada'
          : 'Tu solicitud a la actividad fue rechazada',
      mensaje:
        estado === 'Confirmado'
          ? `Tu participación en "${resultado.participacion.actividad_nombre || 'la actividad'}" (${resultado.participacion.actividad_fecha || ''}) fue confirmada.`
          : `Tu solicitud para "${resultado.participacion.actividad_nombre || 'la actividad'}" fue rechazada.`,
      entidad: 'participa',
      idEntidad: resultado.participacion.id_participacion,
    });

    return resultado.participacion;
  },

  async desinscribirVoluntario(idActividad: number, idUsuario: number): Promise<void> {
    const act = await this.obtenerActividadPorId(idActividad).catch(() => null);
    const ok = await campanaRepository.desinscribirVoluntario(idActividad, idUsuario);
    if (!ok) throw new AppError('No se encontró una inscripción activa para cancelar o ya se registró asistencia', 400);
    const volNombre = await notificacionService.nombreUsuario(idUsuario);
    void notificacionService.notificarRoles(
      { admins: true, coordinadores: true, excluirUsuarioId: idUsuario },
      {
        tipo: 'CANCELACION_ACTIVIDAD',
        titulo: `Cancelación en "${act?.nombre || `Actividad #${idActividad}`}"`,
        mensaje: `${volNombre} canceló su participación en la actividad "${act?.nombre || `#${idActividad}`}".`,
        entidad: 'actividad',
        idEntidad: idActividad,
      }
    );
  },

  async listarVoluntariosActividad(idActividad: number): Promise<ParticipacionItem[]> {
    await this.obtenerActividadPorId(idActividad);
    return campanaRepository.listarVoluntariosPorActividad(idActividad);
  },

  async listarMisActividades(idUsuario: number): Promise<ParticipacionItem[]> {
    return campanaRepository.listarActividadesPorVoluntario(idUsuario);
  },

  async registrarAsistencia(
    idParticipacion: number,
    data: RegistroAsistenciaDTO,
    marcadoPorId: number
  ): Promise<ParticipacionItem> {
    if (!data || typeof data.asistio !== 'boolean') {
      throw new AppError('El valor de asistencia debe ser verdadero o falso', 400);
    }
    const estadoEsperado = data.asistio ? 'Asistio' : 'No_Asistio';
    if (data.estado && data.estado !== estadoEsperado) {
      throw new AppError('El estado indicado no coincide con el valor de asistencia', 400);
    }
    // Validación de calificación: solo cuando asistió, y debe ser 1-5
    if (data.asistio && data.calificacion !== undefined && data.calificacion !== null) {
      if (data.calificacion < 1 || data.calificacion > 5) {
        throw new AppError('La calificación debe estar entre 1 y 5', 400);
      }
      // Se pasará al repositorio; si no asistió, se ignorará la calificación
    }
    const participacion = await campanaRepository.registrarAsistencia(
      idParticipacion,
      data,
      marcadoPorId
    );
    if (!participacion) {
      throw new AppError('Solo se puede registrar asistencia a una participación aprobada', 409);
    }

    // Notificar al voluntario sobre su registro de asistencia / calificación
    const actNombre = participacion.actividad_nombre || `Actividad #${participacion.id_actividad}`;
    if (data.asistio) {
      const califTexto = participacion.calificacion ? ` · Calificación: ${'★'.repeat(participacion.calificacion)} (${participacion.calificacion}/5)` : '';
      const obsTexto = participacion.observaciones ? ` · Detalle: ${participacion.observaciones}` : '';
      void notificacionService.notificarUsuarios({
        destinatarios: [participacion.id_voluntario],
        tipo: 'ASISTENCIA_ACREDITADA',
        titulo: `Asistencia acreditada en "${actNombre}"`,
        mensaje: `Se acreditaron ${participacion.horas_acreditadas} hrs en "${actNombre}"${califTexto}${obsTexto}.`,
        entidad: 'participa',
        idEntidad: participacion.id_participacion,
        deduplicarSegundos: 0,
      });
    } else {
      void notificacionService.notificarUsuarios({
        destinatarios: [participacion.id_voluntario],
        tipo: 'INASISTENCIA_REGISTRADA',
        titulo: `Inasistencia registrada en "${actNombre}"`,
        mensaje: `Se registró ${data.justificada ? 'ausencia justificada' : 'inasistencia injustificada'} en "${actNombre}".${participacion.observaciones ? ` Motivo: ${participacion.observaciones}` : ''}`,
        entidad: 'participa',
        idEntidad: participacion.id_participacion,
        deduplicarSegundos: 0,
      });
    }

    // Si fue inasistencia injustificada, verificar si amerita bloqueo automático por 3 faltas
    if (!data.asistio && !data.justificada && participacion.id_voluntario) {
      try {
        await this.verificarBloqueoAutomatico(participacion.id_voluntario, marcadoPorId);
      } catch (err) {
        console.warn('⚠️ No se pudo verificar bloqueo automático:', err);
      }
    }
    return participacion;
  },

  /**
   * Calcula el promedio de calificaciones de un voluntario
   * basándose en todas sus participaciones donde calificación IS NOT NULL.
   * @param idUsuario - ID del voluntario
   * @returns Promedio numérico (0 si no tiene calificaciones, o el promedio redondeado a 2 decimales)
   */
  async calcularPromedioCalificaciones(idUsuario: number): Promise<number> {
    const participaciones = await campanaRepository.listarActividadesPorVoluntario(idUsuario);
    const calificaciones = participaciones
      .map((p) => p.calificacion)
      .filter((c): c is number => c !== null && c !== undefined);
    if (calificaciones.length === 0) return 0;
    const suma = calificaciones.reduce((acc, val) => acc + val, 0);
    return Number((suma / calificaciones.length).toFixed(2));
  },

  async bloquearVoluntario(idUsuario: number, motivo: string, tipo: 'MANUAL' | 'AUTOMATICO', administradorId: number): Promise<void> {
    await campanaRepository.bloquearVoluntario(idUsuario, motivo, tipo, administradorId);
    void notificacionService.notificarUsuarios({
      destinatarios: [idUsuario],
      tipo: tipo === 'AUTOMATICO' ? 'BLOQUEO_AUTOMATICO' : 'BLOQUEO_MANUAL',
      titulo: 'Tu cuenta de voluntario fue bloqueada',
      mensaje: `No podrás inscribirte a nuevas actividades temporalmente. Motivo: ${motivo}`,
      entidad: 'voluntario',
      idEntidad: idUsuario,
    });
  },

  async desbloquearVoluntario(idUsuario: number, motivo: string, administradorId: number): Promise<void> {
    await campanaRepository.desbloquearVoluntario(idUsuario, motivo, administradorId);
    void notificacionService.notificarUsuarios({
      destinatarios: [idUsuario],
      tipo: 'DESBLOQUEO_VOLUNTARIO',
      titulo: 'Tu cuenta de voluntario fue desbloqueada',
      mensaje: `Ya puedes volver a inscribirte a actividades. Nota: ${motivo}`,
      entidad: 'voluntario',
      idEntidad: idUsuario,
    });
  },

  async listarVoluntariosBloqueados(): Promise<ParticipacionItem[]> {
    return campanaRepository.listarVoluntariosBloqueados();
  },

  async listarResumenVoluntarios(): Promise<VoluntarioResumen[]> {
    return campanaRepository.listarResumenVoluntarios();
  },

  /**
   * Verifica si un voluntario debe ser bloqueado automáticamente por inasistencias injustificadas.
   * Después de 3 inasistencias injustificadas, se bloquea al voluntario con tipo AUTOMATICO.
   * No bloquea si ya está bloqueado manualmente (respeta el bloqueo manual existente).
   * @param idUsuario - ID del voluntario
   * @param administradorId - ID del administrador que ejecuta la acción (puede ser null para bloqueo puro)
   */
  async verificarBloqueoAutomatico(idUsuario: number, administradorId?: number): Promise<{ bloqueado: boolean; wasBlocked: boolean; reason?: string }> {
    // Si ya está bloqueado, no hacer nada (respeta bloqueo manual)
    const yaBloqueado = await campanaRepository.obtenerVoluntarioBloqueado(idUsuario);
    if (yaBloqueado && yaBloqueado.bloqueado) {
      return { bloqueado: true, wasBlocked: false, reason: 'Voluntario ya estaba bloqueado' };
    }

    // Contar inasistencias injustificadas
    const totalInasistencias = await campanaRepository.contarInasistenciasInjustificadas(idUsuario);

    if (totalInasistencias >= 3) {
      const motivo = `Bloqueo automático por ${totalInasistencias} inasistencias injustificadas`;
      const tipo = 'AUTOMATICO';

      // Bloquear al voluntario (siempre con administradorId si es proporcionado)
      await campanaRepository.bloquearVoluntario(idUsuario, motivo, tipo, administradorId ?? 0);

      // Registrar en historial si es posible
      try {
        await campanaRepository.registrarHistorialBloqueo(idUsuario, motivo, tipo, administradorId ?? null);
      } catch {
        // Ignorar errores de historial si la tabla no tiene la estructura esperada
      }

      // Notificar al voluntario y a los administradores del bloqueo automático
      const volNombre = await notificacionService.nombreUsuario(idUsuario);
      void notificacionService.notificarUsuarios({
        destinatarios: [idUsuario],
        tipo: 'BLOQUEO_AUTOMATICO',
        titulo: 'Bloqueo automático por inasistencias',
        mensaje: motivo,
        entidad: 'voluntario',
        idEntidad: idUsuario,
      });
      void notificacionService.notificarRoles(
        { admins: true },
        {
          tipo: 'VOLUNTARIO_BLOQUEADO_AUTO',
          titulo: `Voluntario bloqueado automáticamente`,
          mensaje: `${volNombre} acumuló ${totalInasistencias} inasistencias injustificadas y fue bloqueado automáticamente.`,
          entidad: 'voluntario',
          idEntidad: idUsuario,
        }
      );

      return { bloqueado: true, wasBlocked: true, reason: motivo };
    }

    return { bloqueado: false, wasBlocked: false, reason: undefined };
  },

  async crearNotificacion(usuarioId: number, tipo: string, titulo: string, mensaje: string, usuarioCreadorId?: number): Promise<void> {
    await campanaRepository.crearNotificacion(usuarioId, tipo, titulo, mensaje, usuarioCreadorId ?? null);
  },

  async obtenerNotificacionesNoLeidas(usuarioId: number): Promise<any[]> {
    return campanaRepository.obtenerNotificacionesNoLeidas(usuarioId);
  },

  async marcarNotificacionLeida(idNotificacion: number): Promise<void> {
    await campanaRepository.marcarNotificacionLeida(idNotificacion);
  },

  async listarNotificaciones(usuarioId: number, soloNoLeidas: boolean = false): Promise<any[]> {
    return campanaRepository.listarNotificaciones(usuarioId, soloNoLeidas);
  },

  async obtenerReporteCampana(idCampana: number): Promise<ReporteCampana> {
    const reporte = await campanaRepository.obtenerReporteCampana(idCampana);
    if (!reporte) throw new AppError('Campaña no encontrada', 404);
    return reporte;
  },

  async obtenerReporteActividad(idActividad: number): Promise<ReporteActividad> {
    const reporte = await campanaRepository.obtenerReporteActividad(idActividad);
    if (!reporte) throw new AppError('Actividad no encontrada', 404);
    return reporte;
  },
};
