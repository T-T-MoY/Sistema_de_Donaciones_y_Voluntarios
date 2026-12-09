// src/types/campana.types.ts
// ============================================================================
// Tipos para el módulo Gestión de Campañas y Actividades
// ============================================================================

export type EstadoCampana = 'Planificada' | 'Activa' | 'Pausada' | 'Finalizada' | 'Cancelada';
export type TipoActividad = 'CAMPANA' | 'SOLICITUD_AYUDA' | 'INVENTARIO' | 'GENERAL';
export type EstadoActividad = 'Planificada' | 'En_Curso' | 'Finalizada' | 'Cancelada';
export type EstadoParticipacion = 'Pendiente' | 'Inscrito' | 'Confirmado' | 'Rechazado' | 'Asistio' | 'No_Asistio' | 'Cancelado';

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
  total_recaudado?: number;
  total_donaciones?: number;
  total_actividades?: number;
  total_voluntarios?: number;
}

export interface CampanaFormDTO {
  nombre: string;
  descripcion?: string;
  portada_url?: string;
  fecha_inicio: string;
  fecha_fin?: string;
  objetivo_recaudacion?: number | '';
  estado?: EstadoCampana;
}

export interface ActividadFoto {
  id_foto: number;
  id_actividad: number;
  nombre_original: string;
  mime_type: string;
  tamanio_bytes: number;
  fecha_subida: string;
  subido_por_nombre?: string | null;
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
  campanas_asociadas?: { id_campana: number; nombre: string; estado?: EstadoCampana }[];
  solicitud_ayuda?: ActividadSolicitudResumen | null;
  donacion?: ActividadDonacionResumen | null;
  fotos?: ActividadFoto[];
  total_fotos?: number;
  voluntarios_inscritos?: number;
  cupos_disponibles?: number;
  mi_participacion?: ParticipacionItem | null;
}

export interface ActividadFormDTO {
  nombre: string;
  descripcion?: string;
  fecha: string;
  hora_inicio: string;
  hora_fin: string;
  lugar: string;
  max_voluntarios: number;
  tipo_actividad?: TipoActividad;
  id_campana?: number | '' | null;
  solicitud_ayuda_id?: number | '' | null;
  id_donacion?: number | '' | null;
  latitud?: number | null;
  longitud?: number | null;
  es_recoleccion?: boolean;
  estado?: EstadoActividad;
}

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
  calificacion: number | null; // 1-5 o null si no fue calificado
}
