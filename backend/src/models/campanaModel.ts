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
  portada_foto_id?: number | null;
  voluntarios_inscritos?: number;
  cupos_disponibles?: number;
  mi_participacion?: ParticipacionItem | null;
}

export interface VoluntarioResumen {
  id_usuario: number;
  nombre: string;
  apellido: string;
  nombre_completo: string;
  correo: string;
  telefono: string | null;
  estado: string;
  es_coordinador: boolean;
  bloqueado: boolean;
  tipo_bloqueo: 'MANUAL' | 'AUTOMATICO' | null;
  motivo_bloqueo: string | null;
  calificacion_promedio: number | null;
  total_actividades: number;
  total_asistencias: number;
  inasistencias_injustificadas: number;
  horas_totales: number;
  ultima_observacion: string | null;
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
  justificada?: boolean;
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

export interface DonacionEconomicaItem {
  id_donacion: number;
  codigo: string;
  tipo_donacion: string;
  donante_nombre: string;
  monto_o_cantidad: number;
  moneda?: string;
  metodo_pago?: string;
  referencia_pago?: string | null;
  fecha_donacion: string;
  descripcion?: string | null;
}

export interface DonacionAlimentoItem {
  id_donacion: number;
  codigo: string;
  donante_nombre: string;
  producto: string;
  categoria: string;
  cantidad: number;
  unidad: string;
  fecha_vencimiento?: string | null;
  fecha_donacion: string;
}

export interface DonacionMaterialItem {
  id_donacion: number;
  codigo: string;
  donante_nombre: string;
  material: string;
  categoria: string;
  cantidad: number;
  unidad: string;
  estado_material: string;
  fecha_donacion: string;
}

export interface SolicitudAyudaResumenItem {
  id_solicitud: number;
  codigo?: string;
  beneficiario_nombre: string;
  beneficiario_tipo: string;
  beneficiario_telefono?: string | null;
  beneficiario_documento?: string | null;
  direccion?: string | null;
  tipo_ayuda: string;
  prioridad: string;
  estado: string;
  descripcion: string;
  actividad_nombre?: string | null;
  estado_apoyo?: string | null;
}

export interface ReporteCampana {
  campana: Campana;
  recaudacion: {
    meta: number;
    total_recaudado: number;
    porcentaje_cumplimiento: number;
    total_donaciones: number;
    desglose_por_tipo: Array<{
      tipo: string;
      cantidad: number;
      total: number;
    }>;
    desglose_por_metodo: Array<{
      metodo_pago: string;
      cantidad: number;
      total: number;
    }>;
    desglose_por_moneda: Array<{
      moneda: string;
      cantidad: number;
      total: number;
    }>;
    ultimas_donaciones: DonacionEconomicaItem[];
  };
  bienes_donados: {
    alimentos: DonacionAlimentoItem[];
    materiales: DonacionMaterialItem[];
    totales: {
      total_alimentos_items: number;
      total_materiales_items: number;
      total_bienes: number;
      categorias_principales: Array<{
        categoria: string;
        tipo: string;
        cantidad: number;
      }>;
    };
  };
  solicitudes_ayuda: {
    total_solicitudes: number;
    total_beneficiarios: number;
    desglose_por_tipo: Array<{
      tipo_ayuda: string;
      cantidad: number;
    }>;
    desglose_por_prioridad: Array<{
      prioridad: string;
      cantidad: number;
    }>;
    lista: SolicitudAyudaResumenItem[];
  };
  actividades: {
    total: number;
    finalizadas: number;
    en_curso: number;
    planificadas: number;
    canceladas: number;
    lista: Array<{
      id_actividad: number;
      nombre: string;
      fecha: string;
      lugar: string;
      estado: string;
      max_voluntarios: number;
      voluntarios_inscritos: number;
      asistencias?: number;
      inasistencias?: number;
    }>;
  };
  voluntariado: {
    total_voluntarios_unicos: number;
    total_inscripciones: number;
    total_asistencias: number;
    total_inasistencias: number;
    total_justificadas: number;
    total_injustificadas: number;
    tasa_asistencia_porcentaje: number;
    total_horas_acreditadas: number;
    calificacion_promedio: number;
  };
}

export interface ReporteActividad {
  actividad: Actividad;
  metricas: {
    cupo_maximo: number;
    total_inscritos: number;
    cupos_disponibles: number;
    porcentaje_ocupacion: number;
    total_asistieron: number;
    total_no_asistieron: number;
    total_justificadas: number;
    total_injustificadas: number;
    total_pendientes: number;
    tasa_asistencia_porcentaje: number;
    total_horas_acreditadas: number;
    calificacion_promedio: number;
  };
  solicitud_ayuda?: {
    id_solicitud: number;
    codigo?: string;
    beneficiario_nombre: string;
    beneficiario_tipo: string;
    beneficiario_telefono?: string | null;
    beneficiario_documento?: string | null;
    direccion?: string | null;
    tipo_ayuda: string;
    prioridad: string;
    estado: string;
    descripcion: string;
  } | null;
  donacion_asociada?: {
    id_donacion: number;
    codigo: string;
    donante_nombre: string;
    tipo_donacion: string;
    modalidad: string;
    cantidad: number;
    direccion_recojo?: string | null;
    descripcion_carga?: string | null;
    tamano_carga?: string | null;
    tipo_transporte?: string | null;
    gasto_recojo_bob?: number | null;
  } | null;
  campana_asociada?: {
    id_campana: number;
    nombre: string;
    estado: string;
    fecha_inicio: string;
    fecha_fin?: string | null;
  } | null;
  voluntarios: ParticipacionItem[];
  fotos?: ActividadFoto[];
}
