import type {
  EstadoAsignacion,
  EstadoDonacion,
  EstadoMaterial,
  EstadoRecojo,
  FinanciadoPor,
  MetodoPago,
  TamanoCarga,
  TipoDonacion,
  TipoTransporteRecojo,
} from '../types/donacion.types';

export const ETIQUETA_TIPO: Record<TipoDonacion, string> = {
  ALIMENTO: 'Alimento',
  MATERIAL: 'Material',
  ECONOMICO: 'Económica',
};

export const ETIQUETA_ESTADO: Record<EstadoDonacion, string> = {
  REGISTRADA: 'Registrada',
  ASIGNADA_PARCIAL: 'Asignada parcial',
  ASIGNADA_TOTAL: 'Asignada total',
  ANULADA: 'Anulada',
};

export const ETIQUETA_ESTADO_ASIGNACION: Record<EstadoAsignacion, string> = {
  ACTIVA: 'Activa',
  CANCELADA: 'Cancelada',
};

export const ETIQUETA_ESTADO_MATERIAL: Record<EstadoMaterial, string> = {
  NUEVO: 'Nuevo',
  USADO_BUEN_ESTADO: 'Usado en buen estado',
  REPARABLE: 'Reparable',
};

export const ETIQUETA_METODO_PAGO: Record<MetodoPago, string> = {
  EFECTIVO: 'Efectivo',
  TRANSFERENCIA: 'Transferencia',
  DEPOSITO: 'Depósito',
  QR: 'QR',
};

export const ETIQUETA_TAMANO_CARGA: Record<TamanoCarga, string> = {
  PEQUENO: 'Pequeño / liviano (mochila, bolsa)',
  MEDIANO: 'Mediano (1–3 cajas o bultos)',
  GRANDE_PESADO: 'Grande / pesado (requiere vehículo o camión)',
};

export const ETIQUETA_TRANSPORTE: Record<TipoTransporteRecojo, string> = {
  TRANSPORTE_PROPIO: 'Transporte propio (sin pasaje)',
  BICICLETA: 'Bicicleta (sin pasaje)',
  SCOOTER: 'Scooter (sin pasaje)',
  MINIBUS_CORTO: 'Minibús tramo corto (3,00 Bs)',
  MINIBUS_LARGO: 'Minibús tramo largo (3,50 Bs)',
  TRUFI: 'Trufi (3,50 Bs)',
  TAXI: 'Taxi / Radiotaxi',
  CAMION: 'Camión / Camioneta de carga',
  OTRO: 'Otro transporte público',
};

export const ETIQUETA_FINANCIADO: Record<FinanciadoPor, string> = {
  NINGUNO: 'Sin costo (voluntario)',
  DONANTE: 'Pagado por el donante al voluntario',
  ASOCIACION: 'Descontado del fondo de la asociación (BOB)',
};

export const ETIQUETA_ESTADO_RECOJO: Record<EstadoRecojo, string> = {
  PENDIENTE: 'Pendiente de recojo',
  EN_CAMINO: 'Voluntario en camino',
  RECOGIDA: 'Recogida',
  ENTREGADA_ALMACEN: 'Entregada en almacén',
};

export const ETIQUETA_ACCION: Record<string, string> = {
  REGISTRAR: 'Registro',
  MODIFICAR: 'Modificación',
  ANULAR: 'Anulación',
  ASIGNAR: 'Asignación',
  CANCELAR_ASIGNACION: 'Cancelación de asignación',
  REGISTRAR_ENTREGA: 'Entrega física',
};

export const formatoNumero = (n: number | null | undefined): string =>
  n === null || n === undefined
    ? '—'
    : n.toLocaleString('es-BO', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

export const formatoCantidad = (n: number | null | undefined, unidad: string | null | undefined): string =>
  n === null || n === undefined ? '—' : `${formatoNumero(n)}${unidad ? ` ${unidad.trim()}` : ''}`;

export const formatoFecha = (iso: string | null | undefined): string => {
  if (!iso) return '—';
  const [a, m, d] = iso.slice(0, 10).split('-');
  return a && m && d ? `${d}/${m}/${a}` : iso;
};

export const formatoFechaHora = (iso: string | null | undefined): string => {
  if (!iso) return '—';
  const hora = iso.length >= 16 ? iso.slice(11, 16) : '';
  return `${formatoFecha(iso)}${hora ? ` ${hora}` : ''}`;
};

export const hoyBolivia = (): string =>
  new Date().toLocaleDateString('en-CA', { timeZone: 'America/La_Paz' });

export const redondear2 = (n: number): number =>
  Math.round(n * 100) / 100;

export const mananaBolivia = (): string => {
  const [a, m, d] = hoyBolivia().split('-').map(Number);
  const f = new Date(Date.UTC(a, m - 1, d + 1));
  return f.toISOString().slice(0, 10);
};
