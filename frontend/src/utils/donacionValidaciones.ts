import type { CatalogosDonacion, DonacionFormValores, TipoTransporteRecojo } from '../types/donacion.types';
import { hoyBolivia } from './donacionFormat';

export type ErroresForm = Partial<Record<keyof DonacionFormValores, string>>;

export const TRANSPORTES_SIN_COSTO: TipoTransporteRecojo[] = ['TRANSPORTE_PROPIO', 'BICICLETA', 'SCOOTER'];

const numero = (v: string): number | null => {
  const t = v.trim().replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};

const dosDecimales = (n: number): boolean => Math.abs(Math.round(n * 100) - n * 100) < 1e-6;
const voluntariosMinimos = (tamano: DonacionFormValores['recojo_tamano_carga']): number =>
  tamano === 'GRANDE_PESADO' ? 3 : tamano === 'MEDIANO' ? 2 : 1;

export const validarDonacionForm = (
  v: DonacionFormValores,
  cat: CatalogosDonacion,
  opts: { vencimientoOriginal?: string | null; esPresencial?: boolean; incluirTransporte?: boolean } = {}
): ErroresForm => {
  const e: ErroresForm = {};

  if (!v.tipo_donacion) e.tipo_donacion = 'Selecciona el tipo de donación.';
  if (v.descripcion.length > 1000) e.descripcion = 'Máximo 1000 caracteres.';
  if (v.nombre_item.length > 120) e.nombre_item = 'Máximo 120 caracteres.';

  if (v.tipo_donacion === 'ECONOMICO') {
    const m = numero(v.monto);
    if (v.monto.trim() === '') e.monto = 'El monto es obligatorio.';
    else if (m === null) e.monto = 'El monto debe ser un número.';
    else if (m <= 0) e.monto = 'El monto debe ser mayor a cero.';
    else if (!dosDecimales(m)) e.monto = 'Máximo 2 decimales.';
    if (!v.metodo_pago) e.metodo_pago = 'Selecciona el método de pago.';
    if (v.referencia_pago.length > 80) e.referencia_pago = 'Máximo 80 caracteres.';
  }

  if (v.tipo_donacion === 'ALIMENTO' || v.tipo_donacion === 'MATERIAL') {
    const unidad = cat.unidades.find((u) => String(u.id_unidad) === v.unidad_medida_id);
    if (!v.unidad_medida_id) e.unidad_medida_id = 'Selecciona la unidad de medida.';

    const c = numero(v.cantidad);
    if (v.cantidad.trim() === '') e.cantidad = 'La cantidad es obligatoria.';
    else if (c === null) e.cantidad = 'La cantidad debe ser un número.';
    else if (c <= 0) e.cantidad = 'La cantidad debe ser mayor a cero.';
    else if (!dosDecimales(c)) e.cantidad = 'Máximo 2 decimales.';
    else if (unidad && !unidad.permite_decimales && !Number.isInteger(c)) {
      e.cantidad = 'Esta unidad no admite decimales.';
    }

    if (!v.categoria_id) {
      e.categoria_id = v.tipo_donacion === 'ALIMENTO' ? 'Selecciona el tipo de alimento.' : 'Selecciona el tipo de material.';
    }
  }

  if (v.tipo_donacion === 'ALIMENTO') {
    if (!v.fecha_vencimiento) e.fecha_vencimiento = 'La fecha de vencimiento es obligatoria.';
    else if (v.fecha_vencimiento !== opts.vencimientoOriginal && v.fecha_vencimiento <= hoyBolivia()) {
      e.fecha_vencimiento = 'Debe ser posterior a la fecha actual.';
    }
  }

  if (v.tipo_donacion === 'MATERIAL' && !v.estado_material) {
    e.estado_material = 'Selecciona el estado del material.';
  }

  if (v.requiere_recojo) {
    if (!v.recojo_direccion.trim()) e.recojo_direccion = 'Ingresa la dirección donde se recoge la donación.';
    if (!v.recojo_fecha) e.recojo_fecha = 'Indica la fecha en que estarás disponible para entregar la donación.';
    else if (v.recojo_fecha <= hoyBolivia()) e.recojo_fecha = 'La fecha de recojo debe ser posterior a hoy.';
    if (!v.recojo_hora_inicio || !v.recojo_hora_fin) e.recojo_hora_inicio = 'Indica el rango horario en que estarás presente.';
    else if (v.recojo_hora_inicio >= v.recojo_hora_fin) e.recojo_hora_fin = 'La hora de fin debe ser posterior a la hora de inicio.';
    if (!v.recojo_descripcion_carga.trim()) e.recojo_descripcion_carga = 'Describe qué es la donación para definir el transporte.';
    if (!Number.isInteger(v.recojo_voluntarios_requeridos) ||
        v.recojo_voluntarios_requeridos < voluntariosMinimos(v.recojo_tamano_carga) ||
        v.recojo_voluntarios_requeridos > 10) {
      e.recojo_voluntarios_requeridos = `Indica entre ${voluntariosMinimos(v.recojo_tamano_carga)} y 10 voluntarios para esta carga.`;
    }
    if (opts.incluirTransporte) {
      const sinCosto = TRANSPORTES_SIN_COSTO.includes(v.recojo_tipo_transporte);
      if (!sinCosto) {
        const costo = numero(v.recojo_costo_bob);
        if (costo === null || costo < 0) e.recojo_costo_bob = 'Ingresa un monto válido en Bs (0 o mayor).';
        else if (costo > 0 && v.recojo_financiado_por === 'NINGUNO') {
          e.recojo_financiado_por = 'Indica si lo pagará el donante o la asociación.';
        }
      }
    }
  }

  return e;
};

export const construirPayload = (v: DonacionFormValores, esPresencial = false, incluirTransporte = false): Record<string, unknown> => {
  const sinCosto = TRANSPORTES_SIN_COSTO.includes(v.recojo_tipo_transporte);
  const costoNum = sinCosto ? 0 : (numero(v.recojo_costo_bob) ?? 0);

  const base: Record<string, unknown> = {
    tipo_donacion: v.tipo_donacion,
    es_anonima: v.es_anonima,
    descripcion: v.descripcion.trim(),
    campana_id: v.campana_id ? Number(v.campana_id) : null,
  };

  if (esPresencial) {
    base.ingresar_almacen = v.ingresar_almacen;
    base.id_estante = v.id_estante ? Number(v.id_estante) : null;
    base.posicion_detalle = v.posicion_detalle.trim() || null;
  }

  if (v.requiere_recojo) {
    base.recojo = {
      voluntario_usuario_id: null,
      direccion_recojo: v.recojo_direccion.trim(),
      fecha_programada: v.recojo_fecha,
      hora_inicio: v.recojo_hora_inicio,
      hora_fin: v.recojo_hora_fin,
      latitud: v.recojo_latitud,
      longitud: v.recojo_longitud,
      descripcion_carga: v.recojo_descripcion_carga.trim(),
      tamano_carga: v.recojo_tamano_carga,
      voluntarios_requeridos: v.recojo_voluntarios_requeridos,
      tipo_transporte: incluirTransporte ? v.recojo_tipo_transporte : 'TRANSPORTE_PROPIO',
      costo_transporte_bob: incluirTransporte ? costoNum : 0,
      financiado_por: incluirTransporte && !sinCosto && costoNum > 0 ? v.recojo_financiado_por : 'NINGUNO',
      estado_recojo: 'PENDIENTE',
      observaciones: v.recojo_observaciones.trim() || null,
    };
  }

  if (v.tipo_donacion === 'ECONOMICO') {
    return {
      ...base,
      monto: numero(v.monto),
      moneda_codigo: v.moneda_codigo,
      metodo_pago: v.metodo_pago,
      referencia_pago: v.referencia_pago.trim(),
    };
  }
  const comunes = {
    ...base,
    cantidad: numero(v.cantidad),
    categoria_id: Number(v.categoria_id),
    unidad_medida_id: Number(v.unidad_medida_id),
  };
  return v.tipo_donacion === 'ALIMENTO'
    ? { ...comunes, nombre_producto: v.nombre_item.trim(), fecha_vencimiento: v.fecha_vencimiento }
    : { ...comunes, nombre_material: v.nombre_item.trim(), estado_material: v.estado_material };
};

export const valoresIniciales = (): DonacionFormValores => ({
  tipo_donacion: '',
  es_anonima: false,
  cantidad: '',
  descripcion: '',
  campana_id: '',
  categoria_id: '',
  unidad_medida_id: '',
  nombre_item: '',
  fecha_vencimiento: '',
  estado_material: '',
  monto: '',
  moneda_codigo: 'BOB',
  metodo_pago: '',
  referencia_pago: '',
  ingresar_almacen: true,
  id_estante: '',
  posicion_detalle: '',
  requiere_recojo: false,
  recojo_direccion: '',
  recojo_fecha: '',
  recojo_hora_inicio: '09:00',
  recojo_hora_fin: '12:00',
  recojo_latitud: null,
  recojo_longitud: null,
  recojo_descripcion_carga: '',
  recojo_tamano_carga: 'PEQUENO',
  recojo_voluntarios_requeridos: 1,
  recojo_tipo_transporte: 'TRANSPORTE_PROPIO',
  recojo_costo_bob: '0',
  recojo_financiado_por: 'NINGUNO',
  recojo_observaciones: '',
});