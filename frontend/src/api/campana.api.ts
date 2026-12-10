// src/api/campana.api.ts
// ============================================================================
// LLAMADAS HTTP: Módulo Gestión de Campañas y Actividades
// ============================================================================
import api, { API_URL } from './client';
import type {
  Campana,
  CampanaFormDTO,
  Actividad,
  ActividadFormDTO,
  ActividadFoto,
  ParticipacionItem,
  ReporteCampana,
  ReporteActividad,
  VoluntarioResumen,
} from '../types/campana.types';

export const campanaApi = {
  // --- Rutas Públicas (Landing) ---
  listarPublicas: async (): Promise<Campana[]> => {
    const res = await api.get('/campanas/publicas');
    return res.data;
  },

  listarActividadesPublicas: async (): Promise<Actividad[]> => {
    const res = await api.get('/campanas/publicas/actividades?sin_asociacion=true');
    return res.data;
  },

  obtenerPublicaPorId: async (id: number): Promise<Campana> => {
    const res = await api.get(`/campanas/publicas/${id}`);
    return res.data;
  },

  // --- Campañas (Autenticado) ---
  listar: async (filtros: { estado?: string; q?: string } = {}): Promise<Campana[]> => {
    const res = await api.get('/campanas', { params: filtros });
    return res.data;
  },

  obtenerPorId: async (id: number): Promise<Campana> => {
    const res = await api.get(`/campanas/${id}`);
    return res.data;
  },

  crear: async (data: CampanaFormDTO): Promise<{ mensaje: string; campana: Campana }> => {
    const res = await api.post('/campanas', data);
    return res.data;
  },

  actualizar: async (id: number, data: Partial<CampanaFormDTO>): Promise<{ mensaje: string; campana: Campana }> => {
    const res = await api.put(`/campanas/${id}`, data);
    return res.data;
  },

  eliminar: async (id: number): Promise<{ mensaje: string }> => {
    const res = await api.delete(`/campanas/${id}`);
    return res.data;
  },

  // --- Actividades (Autenticado) ---
  listarActividades: async (filtros: {
    id_campana?: number;
    id_solicitud?: number;
    tipo?: string;
    estado?: string;
    q?: string;
    solo_recoleccion?: boolean;
    sin_asociacion?: boolean;
  } = {}): Promise<Actividad[]> => {
    const res = await api.get('/campanas/actividades', { params: filtros });
    return res.data;
  },

  obtenerActividadPorId: async (id: number): Promise<Actividad> => {
    const res = await api.get(`/campanas/actividades/${id}`);
    return res.data;
  },

  crearActividad: async (data: ActividadFormDTO): Promise<{ mensaje: string; actividad: Actividad }> => {
    const res = await api.post('/campanas/actividades', data);
    return res.data;
  },

  actualizarActividad: async (id: number, data: Partial<ActividadFormDTO>): Promise<{ mensaje: string; actividad: Actividad }> => {
    const res = await api.put(`/campanas/actividades/${id}`, data);
    return res.data;
  },

  eliminarActividad: async (id: number): Promise<{ mensaje: string }> => {
    const res = await api.delete(`/campanas/actividades/${id}`);
    return res.data;
  },

  // --- Fotografías de actividades ---
  fotoPublicaUrl: (idActividad: number, idFoto: number): string =>
    `${API_URL}/campanas/publicas/actividades/${idActividad}/fotos/${idFoto}`,

  listarFotosActividadPublicas: async (idActividad: number): Promise<ActividadFoto[]> => {
    const res = await api.get(`/campanas/publicas/actividades/${idActividad}/fotos`);
    return res.data;
  },

  listarFotosActividad: async (idActividad: number): Promise<ActividadFoto[]> => {
    const res = await api.get(`/campanas/actividades/${idActividad}/fotos`);
    return res.data;
  },

  subirFotosActividad: async (idActividad: number, files: File[]): Promise<{ mensaje: string; fotos: ActividadFoto[] }> => {
    const data = new FormData();
    files.forEach((file) => data.append('fotos', file));
    const res = await api.post(`/campanas/actividades/${idActividad}/fotos`, data, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },

  fotoActividadBlob: async (idActividad: number, idFoto: number): Promise<Blob> => {
    const res = await api.get(`/campanas/actividades/${idActividad}/fotos/${idFoto}`, {
      responseType: 'blob',
    });
    return res.data;
  },

  eliminarFotoActividad: async (idActividad: number, idFoto: number): Promise<{ mensaje: string }> => {
    const res = await api.delete(`/campanas/actividades/${idActividad}/fotos/${idFoto}`);
    return res.data;
  },

  // --- Voluntariado / Participaciones ---
  inscribirse: async (idActividad: number, observaciones?: string): Promise<{ mensaje: string; participacion: ParticipacionItem }> => {
    const res = await api.post(`/campanas/actividades/${idActividad}/inscribirse`, { observaciones });
    return res.data;
  },

  listarSolicitudesActividades: async (): Promise<ParticipacionItem[]> => {
    const res = await api.get('/campanas/actividades/solicitudes');
    return res.data;
  },

  revisarSolicitudActividad: async (
    idParticipacion: number,
    estado: 'Confirmado' | 'Rechazado'
  ): Promise<{ mensaje: string; participacion: ParticipacionItem }> => {
    const res = await api.patch(`/campanas/actividades/solicitudes/${idParticipacion}`, { estado });
    return res.data;
  },

  desinscribirse: async (idActividad: number): Promise<{ mensaje: string }> => {
    const res = await api.post(`/campanas/actividades/${idActividad}/desinscribirse`);
    return res.data;
  },

  listarMisActividades: async (): Promise<ParticipacionItem[]> => {
    const res = await api.get('/campanas/mis-actividades');
    return res.data;
  },

  listarVoluntariosActividad: async (idActividad: number): Promise<ParticipacionItem[]> => {
    const res = await api.get(`/campanas/actividades/${idActividad}/voluntarios`);
    return res.data;
  },

  registrarAsistencia: async (
    idParticipacion: number,
    data: {
      asistio: boolean;
      horas_acreditadas?: number;
      observaciones?: string;
      calificacion?: number;
      justificada?: boolean;
    }
  ): Promise<{ mensaje: string; participacion: ParticipacionItem }> => {
    const res = await api.post(`/campanas/actividades/participaciones/${idParticipacion}/asistencia`, data);
    return res.data;
  },

  listarResumenVoluntarios: async (): Promise<VoluntarioResumen[]> => {
    const res = await api.get('/campanas/voluntarios/resumen');
    return res.data;
  },

  bloquearVoluntario: async (idUsuario: number, motivo: string, tipo: 'MANUAL' | 'AUTOMATICO' = 'MANUAL'): Promise<{ mensaje: string }> => {
    const res = await api.post(`/campanas/voluntarios/${idUsuario}/bloquear`, { motivo, tipo });
    return res.data;
  },

  desbloquearVoluntario: async (idUsuario: number, motivo: string): Promise<{ mensaje: string }> => {
    const res = await api.post(`/campanas/voluntarios/${idUsuario}/desbloquear`, { motivo });
    return res.data;
  },

  listarVoluntariosBloqueados: async (): Promise<ParticipacionItem[]> => {
    const res = await api.get('/campanas/voluntarios/bloqueados');
    return res.data;
  },

  obtenerReporteCampana: async (idCampana: number): Promise<ReporteCampana> => {
    const res = await api.get(`/campanas/${idCampana}/reporte`);
    return res.data;
  },

  obtenerReporteActividad: async (idActividad: number): Promise<ReporteActividad> => {
    const res = await api.get(`/campanas/actividades/${idActividad}/reporte`);
    return res.data;
  },
};
