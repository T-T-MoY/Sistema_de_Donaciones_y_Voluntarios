import api from './client';

export interface ReporteOptions {
  reporte: string;
  desde: string;
  hasta: string;
  [key: string]: any;
}

// Generar un reporte usando el tipo y filtros especificados
export const generarReporte = async (query: ReporteOptions) => {
  const res = await api.post<{ reporte: string; desde: string; hasta: string; secciones: any[] }>('/sprint6/reportes/avanzado', query, {
    params: {
      reporte: query.reporte,
      desde: query.desde,
      hasta: query.hasta,
    },
  });
  return res.data;
};

// Obtener las opciones de filtros disponibles para el usuario actual
export const obtenerOpcionesReporte = async () => {
  const res = await api.get<{ campanas: any[]; categorias: any[]; actividades: any[]; voluntarios: any[]; responsables: any[] }>('/sprint6/reportes/opciones');
  return res.data;
};