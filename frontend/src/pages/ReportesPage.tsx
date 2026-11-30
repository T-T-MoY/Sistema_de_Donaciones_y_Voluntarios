import { useEffect, useState, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';

interface FiltrosReporte {
  desde: string;
  hasta: string;
  tipo: string;
  vista: string;
}

interface Seccion {
  id: string;
  titulo: string;
  nota?: string;
  filas: any[];
}

interface ReporteData {
  reporte: string;
  desde: string;
  hasta: string;
  total: number;
  secciones: Seccion[];
}

export default function ReportesPage() {
  const { usuario, isAuthenticated } = useAuth();
  const [filtros, setFiltros] = useState<FiltrosReporte>({
    desde: '',
    hasta: new Date().toISOString().split('T')[0],
    tipo: 'donaciones',
    vista: 'todo',
  });
  const [reportes, setReportes] = useState<ReporteData | null>(null);
  const [cargando, setCargando] = useState(false);

  // Determinar qué tipos de reporte son visibles según el rol
  const reportesDisponibles = useMemo(() => {
    if (!usuario?.id_usuario) return [
      { value: 'donaciones', label: 'Donaciones' },
      { value: 'voluntariado', label: 'Voluntariado' },
      { value: 'solicitudes', label: 'Solicitudes de Ayuda' },
    ];
    const esAdmin = usuario?.roles?.includes('administrador') || usuario?.rol === 'admin';
    const esCoord = usuario?.roles?.includes('coordinador') || Boolean(usuario?.es_coordinador);

    const base: { value: string; label: string }[] = [
      { value: 'donaciones', label: 'Donaciones' },
      { value: 'voluntariado', label: 'Voluntariado' },
      { value: 'solicitudes', label: 'Solicitudes de Ayuda' },
    ];

    if (esAdmin) {
      base.push(
        { value: 'campanas', label: 'Campañas' },
        { value: 'donantes', label: 'Donantes' },
        { value: 'usuarios', label: 'Usuarios' },
        { value: 'ranking_donantes', label: 'Ranking de Donantes' },
        { value: 'ranking_voluntarios', label: 'Ranking de Voluntarios' }
      );
    }

    if (esCoord || esAdmin) {
      base.push(
        { value: 'voluntarios_baja', label: 'Voluntarios dados de Baja' }
      );
      // Agregar campanas solo si es coord o admin
      if (!base.some(r => r.value === 'campanas')) {
        base.push({ value: 'campanas', label: 'Campañas' });
      }
    }

    return base;
  }, [usuario?.id_usuario]);

  useEffect(() => {
    if (isAuthenticated && usuario?.id_usuario) {
      fetch('/api/sprint6/reportes/opciones?id=' + usuario.id_usuario + '&esAdmin=false&esCoord=false')
        .then((r) => r.json())
        .then(() => {/* opciones cargadas */})
        .catch(() => {});
    }
  }, [isAuthenticated, usuario?.id_usuario]);

  const handleGenerarReporte = async () => {
    if (!isAuthenticated || !usuario?.id_usuario) return;
    setCargando(true);
    try {
      const res = await fetch('/api/sprint6/reportes/avanzado', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reporte: filtros.tipo,
          desde: filtros.desde,
          hasta: filtros.hasta,
          vista: filtros.vista,
        }),
      });
      const result = await res.json();
      setReportes(result);
    } catch (err) {
      console.error('Error generando reporte', err);
    } finally {
      setCargando(false);
    }
  };

  return (
    <div className="p-4">
      <div className="rounded-xl border border-border bg-surface-elevated p-6 mb-6">
        <h2 className="text-xl font-bold text-text mb-4">Generador de Reportes</h2>

        <form onSubmit={(e) => { e.preventDefault(); handleGenerarReporte(); }} className="grid grid-cols-2 gap-4 mb-6">
          <div>
            <label className="block text-sm text-text-muted mb-2">Fecha Desde</label>
            <input
              type="date"
              name="desde"
              value={filtros.desde}
              onChange={(e) => setFiltros({ ...filtros, desde: e.target.value })}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>
          <div>
            <label className="block text-sm text-text-muted mb-2">Fecha Hasta</label>
            <input
              type="date"
              name="hasta"
              value={filtros.hasta}
              onChange={(e) => setFiltros({ ...filtros, hasta: e.target.value })}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>
          <div>
            <label className="block text-sm text-text-muted mb-2">Tipo de Reporte</label>
            <select
              name="tipo"
              value={filtros.tipo}
              onChange={(e) => setFiltros({ ...filtros, tipo: e.target.value })}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            >
              {reportesDisponibles.map((opcion: { value: string; label: string }) => (
                <option key={opcion.value} value={opcion.value}>
                  {opcion.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm text-text-muted mb-2">Vista</label>
            <select
              name="vista"
              value={filtros.vista}
              onChange={(e) => setFiltros({ ...filtros, vista: e.target.value })}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            >
              <option value="todo">Todo</option>
              <option value="resumen">Resumen</option>
              <option value="detalle">Detalle</option>
            </select>
          </div>
          <div className="col-span-2">
            <button
              type="submit"
              className="w-full rounded-lg border border-border bg-primary px-4 py-2 text-xs font-bold text-white hover:bg-primary-dark transition-colors"
            >
              Generar Reporte
            </button>
          </div>
        </form>
      </div>

      {cargando && (
        <div className="rounded-xl border border-border bg-surface-elevated p-6 text-sm text-text-subtle">
          <div className="flex items-center gap-3">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-border border-t-primary" /> Cargando reporte...
          </div>
        </div>
      )}

      {reportes && (
        <div className="space-y-6">
          <div className="rounded-xl border border-border bg-surface-elevated p-6">
            <h3 className="text-font font-bold text-text mb-3">Reporte: {reportes.reporte}</h3>
            <p className="text-sm text-text-muted mb-2">
              Período: {filtros.desde} al {filtros.hasta}
            </p>
            <p className="text-sm text-text-muted">
              Total de registros: {reportes.total !== undefined ? String(reportes.total) : 'N/A'}
              {reportes.total !== undefined && Number(reportes.total) >= 5000 && (
                <span className="ml-2 text-xs text-text-subtle">(límite 5000 aplicado, aplica más filtros)</span>
              )}
            </p>
          </div>

          {reportes.secciones.length > 0 && (
            <div className="space-y-4">
              {reportes.secciones.map((seccion: any) => {
                return (
                  <div key={seccion.id} className="rounded-xl border border-border bg-surface-sunken p-4">
                    <h4 className="font-semibold text-text">{seccion.titulo}</h4>
                    {seccion.nota && (
                      <p className="text-xs text-text-muted mb-2">{seccion.nota}</p>
                    )}
                    <div className="overflow-x-auto">
                      <table className="w-full text-left">
                        <thead className="bg-surface-sunken text-text-subtle">
                          <tr>
                            {Object.keys(seccion.filas[0] || {}).map((key: any) => (
                              <th key={key} className="p-2 text-xs font-semibold text-text-secondary">{key}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {seccion.filas.length > 0 && (
                            <tr>
                              {Object.keys(seccion.filas[0] || {}).map((key: any, i: number) => (
                                <td key={i} className="p-1 text-xs text-text-secondary">{String(seccion.filas[0][key])}</td>
                              ))}
                            </tr>
                          )}
                          {seccion.filas.map((fila: any, rowIdx: number) => (
                            <tr key={rowIdx} className="border-b border-border last:border-0 hover:bg-surface-sunken/50 transition-colors">
                              {Object.values(fila).map((cell: any, cellIdx: number) => (
                                <td key={cellIdx} className="p-1 text-xs text-text-secondary">{String(cell)}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {reportes.secciones.length === 0 && (
            <p className="text-center text-text-muted">No hay datos para los filtros aplicados</p>
          )}
        </div>
      )}

      {!isAuthenticated && (
        <p className="mt-4 text-center text-text-muted">Inicia sesión para generar reportes</p>
      )}
    </div>
  );
}