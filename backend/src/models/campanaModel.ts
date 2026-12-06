// src/models/campanaModel.ts
// ============================================================================
// CAPA: Modelo. Tipos e interfaces del módulo Gestión de Campañas y Actividades
// ============================================================================

export const ESTADOS_CAMPANA = ['Planificada', 'Activa', 'Pausada', 'Finalizada', 'Cancelada'] as const;
export type EstadoCampana = (typeof ESTADOS_CAMPANA)[number];

export const TIPOS_ACTIVIDAD = ['CAMPANA', 'SOLICITUD_AYUDA', 'INVENTARIO', 'GENERAL'] as const;
export type TipoActividad = (typeof TIPOS_ACTIVIDAD)[number];

export const ESTADOS_ACTIVIDAD = ['Planificada', 'En_Curso', 'Finalizada', 'Cancelada'] as const;
export type EstadoActividad = (typeof ESTADOS_ACTIVIDAD)[number];

export const ESTADOS_PARTICIPACION = ['Pendiente', 'Inscrito', 'Confirmado', 'Rechazado', 'Asistio', 'No_Asistio', 'Cancelado'] as const;
export type EstadoParticipacion = (typeof ESTADOS_PARTICIPACION)[number];

export interface Campana {
  id_campana: number;
  nombre: string;
  descripcion: string | null;
  portada_url: string | null;
  fecha_inicio: string;
  fecha_fin: string | null;
  objetivo_recaudacion: number | null;
  estado: EstadoCampana;
  id_administrador: number;
  administrador_nombre?: string;
  fecha_creacion: string;
  fecha_actualizacion: string;
  // Métricas agregadas
  total_recaudado?: number;
  total_donaciones?: number;
  total_actividades?: number;
  total_voluntarios?: number;
}

export interface CampanaCrearDTO {
  nombre: string;
  descripcion?: string | null;
  portada_url?: string | null;
  fecha_inicio: string;
  fecha_fin?: string | null;
  objetivo_recaudacion?: number | null;
  estado?: EstadoCampana;
}

export interface CampanaActualizarDTO extends Partial<CampanaCrearDTO> {}

export interface ActividadFoto {
  id_foto: number;
  id_actividad: number;
  nombre_original: string;
  mime_type: string;
  tamanio_bytes: number;
  fecha_subida: string;
  subido_por_nombre?: string | null;
  /** URL relativa servida por el backend (solo en respuestas de la API). */
  url?: string;
}

export interface ActividadSolicitudResumen {
  id_solicitud: number;
  codigo: string;
  estado: string;
  tipo_ayuda: string;
  prioridad: string;
  beneficiario_nombre: string;
}

export interface ActividadRecojoResumen {
  direccion_recojo: string;
  estado_recojo: string;
  fecha_programada: string;
  hora_inicio: string;
  hora_fin: string;
  descripcion_carga: string;
  tamano_carga: string;
  tipo_transporte: string;
  costo_transporte_bob: number;
  financiado_por: string;
  latitud: number | null;
  longitud: number | null;
  voluntario_usuario_id: number | null;
  voluntario_nombre: string | null;
  voluntarios_requeridos: number;
}

export interface ActividadDonacionResumen {
  id_donacion: number;
  codigo: string;
  tipo_donacion: string;
  estado: string;
  descripcion: string | null;
  donante_nombre: string | null;
  recojo: ActividadRecojoResumen | null;
}

export interface Actividad {
  id_actividad: number;
  nombre: string;
  descripcion: string | null;
  fecha: string;
  hora_inicio: string;
  hora_fin: string;
  lugar: string;
  max_voluntarios: number;
  tipo_actividad: TipoActividad;
  solicitud_ayuda_id: number | null;
  id_donacion: number | null;
  latitud: number | null;
  longitud: number | null;
  es_recoleccion: boolean;
  estado: EstadoActividad;
  creado_por_usuario_id: number;
  creador_nombre?: string;
  fecha_creacion: string;
  fecha_actualizacion: string;
  // Campos derivados / relaciones
  campanas_asociadas?: { id_campana: number; nombre: string; estado?: EstadoCampana }[];
  solicitud_ayuda?: ActividadSolicitudResumen | null;
  donacion?: ActividadDonacionResumen | null;
  fotos?: ActividadFoto[];
  total_fotos?: number;
  voluntarios_inscritos?: number;
  cupos_disponibles?: number;
  mi_participacion?: ParticipacionItem | null;
}

export interface ActividadCrearDTO {
  nombre: string;
  descripcion?: string | null;
  fecha: string;
  hora_inicio: string;
  hora_fin: string;
  lugar: string;
  max_voluntarios: number;
  tipo_actividad?: TipoActividad;
  solicitud_ayuda_id?: number | null;
  id_donacion?: number | null;
  id_campana?: number | null; // Atajo para vincular a campaña de una vez
  latitud?: number | null;
  longitud?: number | null;
  es_recoleccion?: boolean;
  estado?: EstadoActividad;
}

export interface ActividadActualizarDTO extends Partial<ActividadCrearDTO> {}

export interface ParticipacionItem {
  id_participacion: number;
  id_voluntario: number;
  voluntario_nombre: string;
  voluntario_correo: string;
  voluntario_telefono: string | null;
  id_actividad: number;
  actividad_nombre?: string;
  actividad_fecha?: string;
  actividad_lugar?: string;
  actividad_hora_inicio?: string;
  actividad_hora_fin?: string;
  actividad_cupo_maximo?: number;
  actividad_cupos_disponibles?: number;
  fecha_inscripcion: string;
  asistio: boolean;
  estado: EstadoParticipacion;
  observaciones: string | null;
  horas_acreditadas: number;
  fecha_asistencia: string | null;
  marcado_por_usuario_id: number | null;
  calificacion: number | null; // 1-5 o null si no fue calificado o no asistió
}

export type ResultadoRevisionSolicitudActividad =
  | { tipo: 'no_encontrada' }
  | { tipo: 'no_pendiente' }
  | { tipo: 'sin_cupos' }
  | { tipo: 'actividad_cerrada' }
  | { tipo: 'actualizada'; participacion: ParticipacionItem };

export interface RegistroAsistenciaDTO {
  asistio: boolean;
  estado?: 'Asistio' | 'No_Asistio';
  horas_acreditadas?: number;
  observaciones?: string;
  calificacion?: number; // 1-5, solo cuando asistio=true; validado en backend
  justificada?: boolean; // TRUE = ausencia justificada, FALSE = injustificada
}
