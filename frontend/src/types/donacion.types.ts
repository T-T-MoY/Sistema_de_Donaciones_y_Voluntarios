export type TipoDonacion = 'ALIMENTO' | 'MATERIAL' | 'ECONOMICO';
export type EstadoDonacion = 'REGISTRADA' | 'ASIGNADA_PARCIAL' | 'ASIGNADA_TOTAL' | 'ANULADA';
export type EstadoMaterial = 'NUEVO' | 'USADO_BUEN_ESTADO' | 'REPARABLE';
export type MetodoPago = 'EFECTIVO' | 'TRANSFERENCIA' | 'DEPOSITO' | 'QR';
export type Moneda = 'BOB' | 'USD';
export type Modalidad = 'ONLINE' | 'PRESENCIAL';
export type EstadoAsignacion = 'ACTIVA' | 'CANCELADA';
export type TamanoCarga = 'PEQUENO' | 'MEDIANO' | 'GRANDE_PESADO';
export type TipoTransporteRecojo =
  | 'TRANSPORTE_PROPIO'
  | 'BICICLETA'
  | 'SCOOTER'
  | 'MINIBUS_CORTO'
  | 'MINIBUS_LARGO'
  | 'TRUFI'
  | 'TAXI'
  | 'CAMION'
  | 'OTRO';
export type FinanciadoPor = 'NINGUNO' | 'DONANTE' | 'ASOCIACION';
export type EstadoRecojo = 'PENDIENTE' | 'EN_CAMINO' | 'RECOGIDA' | 'ENTREGADA_ALMACEN';

export type RolDonaciones = 'Administrador' | 'Donante' | 'Voluntario' | 'Beneficiario';

export interface UnidadMedida {
  id_unidad: number;
  codigo: string;
  nombre: string;
  permite_decimales: boolean;
}

export interface CategoriaDonacion {
  id_categoria: number;
  nombre: string;
  tipo: 'ALIMENTO' | 'MATERIAL';
}

export interface EstanteAlmacen {
  id_estante: number;
  codigo: string;
  nombre: string;
  pasillo: string;
  nivel: string;
  tipo_permitido: 'ALIMENTO' | 'MATERIAL' | 'TODOS';
  capacidad_ref: string | null;
  activo: boolean;
}

export interface TarifaTransporteBolivia {
  tipo: TipoTransporteRecojo;
  etiqueta: string;
  tarifa_sugerida_bob: number;
  sin_costo: boolean;
  nota: string;
}

export interface CatalogosDonacion {
  categorias: CategoriaDonacion[];
  unidades: UnidadMedida[];
  estantes: EstanteAlmacen[];
  tarifas_transporte: TarifaTransporteBolivia[];
  monedas: Moneda[];
  metodos_pago: MetodoPago[];
  estados_material: EstadoMaterial[];
  tipos_donacion: TipoDonacion[];
  estados_donacion: EstadoDonacion[];
}

export interface CampanaResumen {
  id_campana: number;
  nombre: string;
  descripcion: string | null;
  fecha_inicio: string;
  fecha_fin: string;
}

export interface RecojoDetalle {
  id_recojo: number;
  id_donacion: number;
  donacion_codigo?: string;
  voluntario_usuario_id: number | null;
  voluntario_nombre: string | null;
  voluntarios_requeridos?: number;
  voluntarios_inscritos?: number;
  direccion_recojo: string;
  latitud: number | null;
  longitud: number | null;
  descripcion_carga: string;
  tamano_carga: TamanoCarga;
  tipo_transporte: TipoTransporteRecojo;
  costo_transporte_bob: number;
  financiado_por: FinanciadoPor;
  estado_recojo: EstadoRecojo;
  fecha_recojo: string | null;
  fecha_programada: string;
  hora_inicio: string;
  hora_fin: string;
  observaciones: string | null;
  donante_nombre?: string | null;
  campana_nombre?: string | null;
  tipo_donacion?: TipoDonacion;
  mi_participacion_estado?: string | null;
}

export interface GastoRecojoItem {
  id_gasto: number;
  id_recojo: number;
  id_donacion: number;
  donacion_codigo: string;
  voluntario_usuario_id: number | null;
  voluntario_nombre: string | null;
  monto_bob: number;
  descripcion: string;
  fecha_gasto: string;
}

export interface DonacionListaItem {
  id_donacion: number;
  codigo: string;
  tipo_donacion: TipoDonacion;
  modalidad: Modalidad;
  es_anonima: boolean;
  cantidad: number;
  cantidad_recibida: number;
  unidad: string | null;
  categoria: string | null;
  descripcion: string | null;
  fecha_donacion: string;
  campana_id: number | null;
  campana_nombre?: string | null;
  estado: EstadoDonacion;
  version: number;
  donante_usuario_id: number | null;
  donante_nombre: string | null;
  voluntario_usuario_id: number | null;
  voluntario_nombre?: string | null;
  tiene_recojo?: boolean;
  estado_recojo?: EstadoRecojo | null;
  recojo_tipo_transporte?: TipoTransporteRecojo | null;
  recojo_costo_bob?: number | null;
  recojo_financiado_por?: FinanciadoPor | null;
  cantidad_asignada: number | null;
  saldo: number | null;
  cantidad_beneficiario: number | null;
}

export interface AsignacionItem {
  id_asignacion: number;
  donacion_id: number;
  donacion_codigo: string;
  tipo_donacion: TipoDonacion;
  unidad: string | null;
  beneficiario_usuario_id: number;
  beneficiario_nombre: string;
  solicitud_ayuda_id: number | null;
  cantidad: number;
  fecha_asignacion: string;
  estado: EstadoAsignacion;
  observaciones: string | null;
  motivo_cancelacion: string | null;
  fecha_cancelacion: string | null;
}

export interface ComprobanteItem {
  id_comprobante: number;
  numero_comprobante: string;
  tipo: string;
  fecha_emision: string;
  estado: 'EMITIDO' | 'ANULADO';
}

export interface DonacionDetalle extends DonacionListaItem {
  registrado_por_usuario_id: number | null;
  registrado_por_nombre: string | null;
  voluntario_nombre: string | null;
  motivo_anulacion: string | null;
  fecha_anulacion: string | null;
  categoria_id: number | null;
  nombre_item: string | null;
  unidad_medida_id: number | null;
  unidad_nombre: string | null;
  fecha_vencimiento: string | null;
  estado_material: EstadoMaterial | null;
  monto: number | null;
  moneda_codigo: Moneda | null;
  metodo_pago: MetodoPago | null;
  referencia_pago: string | null;
  recojo: RecojoDetalle | null;
  asignaciones: AsignacionItem[];
  comprobante: ComprobanteItem | null;
}

export interface Paginado<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export interface FiltrosDonacion {
  desde: string;
  hasta: string;
  tipo: TipoDonacion | '';
  estado: EstadoDonacion | '';
  campana_id: string;
  donante_id?: string;
  voluntario_id?: string;
  q: string;
  page: number;
  limit: number;
}

export interface DonanteBusqueda {
  id_usuario: number;
  nombre: string;
  apellido: string;
  correo: string;
  telefono: string | null;
  estado: string;
  direccion: string | null;
  ubi_latitud: number | null;
  ubi_longitud: number | null;
}

export interface VoluntarioRecojo {
  id_usuario: number;
  nombre: string;
  apellido: string;
  correo: string;
  telefono: string | null;
  disponibilidad: string;
}

export interface BeneficiarioAsignable {
  id_usuario: number;
  nombre: string;
  apellido: string;
  tipo_beneficiario: string;
  necesidad: string;
}

export interface AuditoriaItem {
  id_auditoria: number;
  entidad_tipo: string;
  entidad_id: number;
  usuario_id: number;
  usuario_nombre: string;
  accion: string;
  datos_anteriores: Record<string, unknown> | null;
  datos_nuevos: Record<string, unknown> | null;
  motivo: string | null;
  fecha_hora: string;
}

export interface ResumenReporte {
  total_donaciones: number;
  por_tipo: { tipo: TipoDonacion; cantidad_donaciones: number }[];
  por_estado: { estado: EstadoDonacion; cantidad_donaciones: number }[];
  economico: { moneda: string; registrado: number; asignado: number; saldo: number }[];
  bienes: { tipo: 'ALIMENTO' | 'MATERIAL'; unidad: string; registrado: number; asignado: number; saldo: number }[];
  gastos_recojo_bob?: number;
  gastos_recojo?: GastoRecojoItem[];
}

export interface ReporteDonaciones {
  filas: DonacionListaItem[];
  resumen: ResumenReporte;
  truncado: boolean;
  generado_en: string;
}

export interface DonacionFormValores {
  tipo_donacion: TipoDonacion | '';
  es_anonima: boolean;
  cantidad: string;
  descripcion: string;
  campana_id: string;
  categoria_id: string;
  unidad_medida_id: string;
  nombre_item: string;
  fecha_vencimiento: string;
  estado_material: EstadoMaterial | '';
  monto: string;
  moneda_codigo: Moneda;
  metodo_pago: MetodoPago | '';
  referencia_pago: string;
  ingresar_almacen: boolean;
  id_estante: string;
  posicion_detalle: string;
  requiere_recojo: boolean;
  recojo_direccion: string;
  recojo_fecha: string;
  recojo_hora_inicio: string;
  recojo_hora_fin: string;
  recojo_latitud: number | null;
  recojo_longitud: number | null;
  recojo_descripcion_carga: string;
  recojo_tamano_carga: TamanoCarga;
  recojo_voluntarios_requeridos: number;
  recojo_tipo_transporte: TipoTransporteRecojo;
  recojo_costo_bob: string;
  recojo_financiado_por: FinanciadoPor;
  recojo_observaciones: string;
}

export interface EntregaPendienteItem {
  cantidad_reservada: number;
  id_asignacion: number;
  donacion_id: number;
  donacion_codigo: string;
  beneficiario_usuario_id: number;
  beneficiario_nombre: string;
  tipo_donacion: 'ALIMENTO' | 'MATERIAL';
  nombre_item: string | null;
  cantidad_asignada: number;
  cantidad_entregada: number;
  cantidad_pendiente: number;
  cantidad_disponible: number;
  unidad: string;
}

export interface EntregaHistorialItem {
  id_entrega: number;
  fecha_entrega: string;
  beneficiario_nombre: string;
  lugar_entrega: string;
  responsable_nombre: string;
  productos: string;
  cantidad_total: number;
  estado: string;
  observaciones: string | null;
}

export interface FondoMonedaResumen {
  moneda: string;
  total_donado: number;
  total_recibido: number;
  pendiente_confirmar: number;
  descontado_pasajes: number;
  descontado_beneficiarios: number;
  saldo_disponible: number;
  cantidad_donaciones: number;
  cantidad_pasajes: number;
  cantidad_beneficiarios: number;
}

export type TipoMovimientoFondo = 'INGRESO' | 'EGRESO_PASAJE' | 'EGRESO_BENEFICIARIO';

export interface FondoMovimientoItem {
  id_movimiento: string;
  tipo: TipoMovimientoFondo;
  fecha: string;
  donacion_id: number;
  donacion_codigo: string;
  moneda: string;
  monto: number;
  concepto: string;
  actor_nombre: string | null;
  referencia: string | null;
}

export interface FondoEconomicoResumen {
  resumen_monedas: FondoMonedaResumen[];
  movimientos: FondoMovimientoItem[];
  actualizado_en: string;
}
