import axios from 'axios';
import api, { API_URL } from './client';
import type {
  AsignacionItem,
  AuditoriaItem,
  BeneficiarioAsignable,
  CampanaResumen,
  CatalogosDonacion,
  ComprobanteItem,
  DonacionDetalle,
  DonacionListaItem,
  DonanteBusqueda,
  EntregaPendienteItem,
  EntregaHistorialItem,
  EstadoRecojo,
  EstanteAlmacen,
  FiltrosDonacion,
  FondoEconomicoResumen,
  GastoRecojoItem,
  Paginado,
  RecojoDetalle,
  ReporteDonaciones,
  VoluntarioRecojo,
} from '../types/donacion.types';

const limpiar = (obj: object): Record<string, string | number> => {
  const salida: Record<string, string | number> = {};
  Object.entries(obj).forEach(([k, v]) => {
    if (v !== '' && v !== undefined && v !== null) salida[k] = v as string | number;
  });
  return salida;
};

export interface ErrorApi {
  mensaje: string;
  errores: string[];
  status?: number;
}

export const leerError = (err: unknown): ErrorApi => {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { error?: string; errores?: string[] } | undefined;
    const errores = Array.isArray(data?.errores) ? data!.errores! : [];
    return {
      mensaje: data?.error || (err.response ? 'No se pudo completar la operación.' : 'No hay conexión con el servidor.'),
      errores,
      status: err.response?.status,
    };
  }
  return { mensaje: 'Ocurrió un error inesperado.', errores: [] };
};

export interface InventarioItem {
  id_inventario: number;
  id_donacion: number;
  donacion_codigo: string;
  id_recepcion: number;
  tipo_item: string;
  nombre_item: string | null;
  cantidad_ingresada: number;
  cantidad_disponible: number;
  unidad: string;
  ubicacion: string;
  id_estante: number | null;
  posicion_detalle: string | null;
  estante_codigo: string | null;
  estante_nombre: string | null;
  estante_pasillo: string | null;
  estante_nivel: string | null;
  estado: string;
  fecha_ingreso: string;
  destinado: number;
}

export const donacionApi = {
  inventario: async (): Promise<InventarioItem[]> => (await api.get('/donaciones/inventario')).data,

  estantes: async (): Promise<EstanteAlmacen[]> => (await api.get('/donaciones/almacen/estantes')).data,

  crearEstante: async (payload: {
    codigo: string;
    nombre: string;
    pasillo: string;
    nivel: string;
    tipo_permitido: 'ALIMENTO' | 'MATERIAL' | 'TODOS';
    capacidad_ref?: string;
  }): Promise<EstanteAlmacen> => (await api.post('/donaciones/almacen/estantes', payload)).data,

  reubicarInventario: async (
    idInventario: number,
    payload: { id_estante: number | null; posicion_detalle?: string | null }
  ) => (await api.patch(`/donaciones/inventario/${idInventario}/ubicacion`, payload)).data,

  catalogos: async (): Promise<CatalogosDonacion> => (await api.get('/donaciones/catalogos')).data,

  campanasActivas: async (): Promise<CampanaResumen[]> => (await api.get('/donaciones/campanas-activas')).data,

  buscarDonantes: async (q: string): Promise<DonanteBusqueda[]> =>
    (await api.get('/donaciones/donantes/buscar', { params: { q } })).data,

  crearDonanteRapido: async (payload: {
    nombre: string;
    apellido: string;
    correo: string;
    telefono?: string;
    direccion?: string;
    ubi_latitud?: number | null;
    ubi_longitud?: number | null;
  }): Promise<{ mensaje: string; donante: DonanteBusqueda }> =>
    (await api.post('/donaciones/donantes/rapido', payload)).data,

  voluntariosRecojo: async (): Promise<VoluntarioRecojo[]> =>
    (await api.get('/donaciones/voluntarios-recojo')).data,

  listarRecojosMapa: async (): Promise<RecojoDetalle[]> =>
    (await api.get('/donaciones/recojos')).data,

  actualizarRecojo: async (
    idDonacion: number,
    payload: {
      estado_recojo: EstadoRecojo;
      tipo_transporte?: string | null;
      costo_transporte_bob?: number | null;
      financiado_por?: string | null;
      observaciones?: string | null;
    }
  ): Promise<{ mensaje: string; recojo: RecojoDetalle }> =>
    (await api.patch(`/donaciones/${idDonacion}/recojo`, payload)).data,
    
  gastosRecojo: async (filtros?: { desde?: string; hasta?: string }): Promise<GastoRecojoItem[]> =>
    (await api.get('/donaciones/gastos-recojo', { params: filtros ? limpiar(filtros) : {} })).data,

  fondoEconomico: async (): Promise<FondoEconomicoResumen> =>
    (await api.get('/donaciones/fondo-economico')).data,

  beneficiariosAsignables: async (): Promise<BeneficiarioAsignable[]> =>
    (await api.get('/donaciones/beneficiarios-asignables')).data,

  listar: async (filtros: Partial<FiltrosDonacion>): Promise<Paginado<DonacionListaItem>> =>
    (await api.get('/donaciones', { params: limpiar(filtros) })).data,

  obtener: async (id: number): Promise<DonacionDetalle> => (await api.get(`/donaciones/${id}`)).data,

  registrar: async (payload: Record<string, unknown>) =>
    (await api.post<{ mensaje: string; donacion: { id_donacion: number; codigo: string }; comprobante: ComprobanteItem }>(
      '/donaciones',
      payload
    )).data,

  registrarPresencial: async (payload: Record<string, unknown>) =>
    (await api.post<{ mensaje: string; donacion: { id_donacion: number; codigo: string }; comprobante: ComprobanteItem }>(
      '/donaciones/presencial',
      payload
    )).data,

  subirFotos: async (id: number, files: File[]) => {
    const data = new FormData();
    files.forEach((file) => data.append('fotos', file));
    return (await api.post(`/donaciones/${id}/fotos`, data, { headers: { 'Content-Type': 'multipart/form-data' } })).data;
  },

  fotos: async (id: number) => (await api.get(`/donaciones/${id}/fotos`)).data,

  modificar: async (id: number, payload: Record<string, unknown>) =>
    (await api.patch<{ mensaje: string }>(`/donaciones/${id}`, payload)).data,

  anular: async (id: number, motivo: string) =>
    (await api.post<{ mensaje: string }>(`/donaciones/${id}/anular`, { motivo })).data,

  auditoria: async (id: number): Promise<AuditoriaItem[]> => (await api.get(`/donaciones/${id}/auditoria`)).data,

  asignables: async (filtros: Partial<FiltrosDonacion>): Promise<Paginado<DonacionListaItem>> =>
    (await api.get('/donaciones/asignables', { params: limpiar(filtros) })).data,

  registrarRecepcion: async (id: number, payload: Record<string, unknown>) =>
    (await api.post<{ mensaje: string; id_recepcion: number; cantidad_recibida: number; cantidad_disponible: number; estado: 'ACEPTADA' | 'PARCIAL' | 'RECHAZADA' }>(
      `/donaciones/${id}/recepciones`,
      payload
    )).data,

  asignar: async (id: number, payload: Record<string, unknown>) =>
    (await api.post<{ mensaje: string; estado_donacion: string; saldo_restante: number }>(
      `/donaciones/${id}/asignaciones`,
      payload
    )).data,

  cancelarAsignacion: async (idAsignacion: number, motivo: string) =>
    (await api.post<{ mensaje: string }>(`/donaciones/asignaciones/${idAsignacion}/cancelar`, { motivo })).data,

  listarAsignaciones: async (params: {
    estado?: string;
    q?: string;
    page?: number;
    limit?: number;
  }): Promise<Paginado<AsignacionItem>> => (await api.get('/donaciones/asignaciones', { params: limpiar(params) })).data,

  entregasPendientes: async (): Promise<EntregaPendienteItem[]> =>
    (await api.get('/donaciones/entregas/pendientes')).data,

  historialEntregas: async (): Promise<EntregaHistorialItem[]> =>
    (await api.get('/donaciones/entregas')).data,

  registrarEntrega: async (payload: {
    id_asignacion: number;
    cantidad: number;
    lugar_entrega: string;
    observaciones?: string;
  }): Promise<{ mensaje: string; id_entrega: number }> =>
    (await api.post('/donaciones/entregas', payload)).data,

  reporte: async (filtros: Partial<FiltrosDonacion>): Promise<ReporteDonaciones> =>
    (await api.get('/donaciones/reportes', { params: limpiar(filtros) })).data,

  campanasPublicas: async (): Promise<CampanaResumen[]> =>
    (await axios.get<CampanaResumen[]>(`${API_URL}/donaciones/publicas/campanas`)).data,

  miUbicacion: async (): Promise<{
    direccion: string | null;
    ubi_latitud: number | null;
    ubi_longitud: number | null;
  }> => (await api.get('/donaciones/mi-ubicacion')).data,
  registrarPublica: async (payload: {
    monto: number;
    moneda_codigo: 'BOB' | 'USD';
    metodo_pago: 'QR' | 'TRANSFERENCIA' | 'DEPOSITO';
    referencia_pago: string;
    campana_id?: number | null;
    descripcion?: string;
    comprobante: File;
  }) => {
    const data = new FormData();
    data.append('monto', String(payload.monto));
    data.append('moneda_codigo', payload.moneda_codigo);
    data.append('metodo_pago', payload.metodo_pago);
    data.append('referencia_pago', payload.referencia_pago);
    if (payload.campana_id) data.append('campana_id', String(payload.campana_id));
    if (payload.descripcion) data.append('descripcion', payload.descripcion);
    data.append('comprobante', payload.comprobante);
    return (
      await axios.post<{
        mensaje: string;
        donacion: {
          id_donacion: number;
          codigo: string;
          tipo_donacion: 'ECONOMICO';
          modalidad: 'ONLINE';
          es_anonima: boolean;
          cantidad: number;
          monto: number;
          moneda_codigo: 'BOB' | 'USD';
          metodo_pago: 'QR' | 'TRANSFERENCIA' | 'DEPOSITO' | null;
          referencia_pago: string | null;
          descripcion: string | null;
          fecha_donacion: string;
          estado: 'REGISTRADA';
          donante_nombre: string;
        };
        comprobante: ComprobanteItem;
      }>(`${API_URL}/donaciones/publicas`, data, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
    ).data;
  },
};

export default donacionApi;
