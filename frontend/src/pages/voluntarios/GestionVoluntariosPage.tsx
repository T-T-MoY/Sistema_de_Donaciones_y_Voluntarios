import { useCallback, useEffect, useState } from 'react';
import { campanaApi } from '../../api/campana.api';
import type { VoluntarioResumen } from '../../types/campana.types';

export default function GestionVoluntariosPage() {
  const [tab, setTab] = useState<'todos' | 'activos' | 'bloqueados'>('todos');
  const [busqueda, setBusqueda] = useState('');
  const [filtroCalificacion, setFiltroCalificacion] = useState<'todos' | 'con_calificacion' | 'sin_calificacion'>('todos');
  const [filtroBloqueo, setFiltroBloqueo] = useState<'todos' | 'MANUAL' | 'AUTOMATICO'>('todos');

  const [voluntarios, setVoluntarios] = useState<VoluntarioResumen[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [procesandoId, setProcesandoId] = useState<number | null>(null);

  const cargarVoluntarios = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await campanaApi.listarResumenVoluntarios();
      setVoluntarios(Array.isArray(data) ? data : []);
    } catch (e: any) {
      setError(e?.response?.data?.error || 'No se pudo cargar la lista de voluntarios.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void cargarVoluntarios();
  }, [cargarVoluntarios]);

  const filtrados = voluntarios.filter((v) => {
    const term = busqueda.trim().toLowerCase();
    const coincideBusqueda =
      !term ||
      v.nombre_completo.toLowerCase().includes(term) ||
      v.correo.toLowerCase().includes(term);

    const coincideEstado =
      tab === 'todos' ||
      (tab === 'activos' ? !v.bloqueado : v.bloqueado);

    const coincideCalificacion =
      filtroCalificacion === 'todos' ||
      (filtroCalificacion === 'con_calificacion' && v.calificacion_promedio !== null) ||
      (filtroCalificacion === 'sin_calificacion' && v.calificacion_promedio === null);

    const coincideBloqueo =
      filtroBloqueo === 'todos' ||
      v.tipo_bloqueo === filtroBloqueo;

    return coincideBusqueda && coincideEstado && coincideCalificacion && coincideBloqueo;
  });

  const handleBloquear = async (v: VoluntarioResumen) => {
    const sugerido =
      v.inasistencias_injustificadas > 0
        ? `Acumuló ${v.inasistencias_injustificadas} inasistencia(s) injustificada(s)`
        : 'Incumplimiento de compromiso en actividades';
    const motivo = window.prompt(
      `Motivo para bloquear a ${v.nombre_completo} (impedirá nuevas inscripciones):`,
      sugerido
    );
    if (!motivo || !motivo.trim()) return;

    try {
      setProcesandoId(v.id_usuario);
      setError(null);
      await campanaApi.bloquearVoluntario(v.id_usuario, motivo.trim(), 'MANUAL');
      setMensaje(`Voluntario ${v.nombre_completo} bloqueado correctamente.`);
      await cargarVoluntarios();
    } catch (e: any) {
      setError(e?.response?.data?.error || 'Error al bloquear al voluntario.');
    } finally {
      setProcesandoId(null);
    }
  };

  const handleDesbloquear = async (v: VoluntarioResumen) => {
    const motivo = window.prompt(
      `Motivo para desbloquear a ${v.nombre_completo}:`,
      'Habilitado nuevamente tras revisión de coordinación'
    );
    if (!motivo || !motivo.trim()) return;

    try {
      setProcesandoId(v.id_usuario);
      setError(null);
      await campanaApi.desbloquearVoluntario(v.id_usuario, motivo.trim());
      setMensaje(`Voluntario ${v.nombre_completo} desbloqueado correctamente.`);
      await cargarVoluntarios();
    } catch (e: any) {
      setError(e?.response?.data?.error || 'Error al desbloquear al voluntario.');
    } finally {
      setProcesandoId(null);
    }
  };

  const totalBloqueados = voluntarios.filter((v) => v.bloqueado).length;
  const conCalificacion = voluntarios.filter((v) => v.calificacion_promedio !== null);
  const promedioGlobal =
    conCalificacion.length > 0
      ? (
          conCalificacion.reduce((acc, v) => acc + Number(v.calificacion_promedio || 0), 0) /
          conCalificacion.length
        ).toFixed(2)
      : '—';

  if (loading) {
    return (
      <div className="rounded-xl border border-border bg-surface-elevated p-6 text-sm text-text-subtle">
        <div className="flex items-center gap-3">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-border border-t-primary" />
          Cargando desempeño y bloqueos de voluntarios...
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-text">Desempeño, Calificaciones y Bloqueos</h2>
          <p className="mt-1 text-sm text-text-subtle">
            Supervisa calificaciones promedio, horas acreditadas, inasistencias injustificadas y bloqueos de inscripción.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void cargarVoluntarios()}
          className="w-fit rounded-lg border border-border bg-surface-elevated px-3 py-2 text-xs font-semibold text-text hover:bg-surface-sunken"
        >
          Actualizar lista
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-border bg-surface-elevated p-4">
          <p className="text-xs text-text-subtle">Total Voluntarios</p>
          <p className="mt-1 text-2xl font-bold text-text tabular-nums">{voluntarios.length}</p>
        </div>
        <div className="rounded-xl border border-border bg-surface-elevated p-4">
          <p className="text-xs text-text-subtle">Habilitados</p>
          <p className="mt-1 text-2xl font-bold text-success tabular-nums">{voluntarios.length - totalBloqueados}</p>
        </div>
        <div className="rounded-xl border border-border bg-surface-elevated p-4">
          <p className="text-xs text-text-subtle">Bloqueados</p>
          <p className="mt-1 text-2xl font-bold text-error tabular-nums">{totalBloqueados}</p>
        </div>
        <div className="rounded-xl border border-border bg-surface-elevated p-4">
          <p className="text-xs text-text-subtle">Calificación Global</p>
          <p className="mt-1 text-2xl font-bold text-amber-500 tabular-nums">
            {promedioGlobal === '—' ? '—' : `★ ${promedioGlobal}`}
          </p>
        </div>
      </div>

      {mensaje && (
        <div className="rounded-xl border border-success/30 bg-success-soft p-3 text-sm font-medium text-success flex justify-between items-center">
          <span>{mensaje}</span>
          <button type="button" onClick={() => setMensaje(null)} className="text-xs font-bold">✕</button>
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-error/30 bg-error-soft p-3 text-sm font-medium text-error">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-border bg-surface-elevated p-5 space-y-4">
        {/* Filtros */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar nombre o correo..."
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          />

          <select
            value={tab}
            onChange={(e) => setTab(e.target.value as 'todos' | 'activos' | 'bloqueados')}
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text outline-none focus:border-primary"
          >
            <option value="todos">Estado: Todos</option>
            <option value="activos">Habilitados (sin bloqueo)</option>
            <option value="bloqueados">Solo bloqueados</option>
          </select>

          <select
            value={filtroCalificacion}
            onChange={(e) => setFiltroCalificacion(e.target.value as any)}
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text outline-none focus:border-primary"
          >
            <option value="todos">Calificación: Todas</option>
            <option value="con_calificacion">Con calificación</option>
            <option value="sin_calificacion">Sin evaluar aún</option>
          </select>

          <select
            value={filtroBloqueo}
            onChange={(e) => setFiltroBloqueo(e.target.value as any)}
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text outline-none focus:border-primary"
          >
            <option value="todos">Tipo bloqueo: Todos</option>
            <option value="MANUAL">Bloqueo Manual</option>
            <option value="AUTOMATICO">Bloqueo Automático (3 faltas)</option>
          </select>
        </div>

        {/* Tabla */}
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-sunken text-xs uppercase text-text-subtle">
              <tr>
                <th className="p-3.5">Voluntario</th>
                <th className="p-3.5 text-center">Calificación Prom.</th>
                <th className="p-3.5 text-center">Actividades / Horas</th>
                <th className="p-3.5 text-center">Faltas Injustif.</th>
                <th className="p-3.5">Estado Bloqueo</th>
                <th className="p-3.5 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtrados.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-text-muted text-xs">
                    No se encontraron voluntarios con los filtros aplicados.
                  </td>
                </tr>
              ) : (
                filtrados.map((v) => {
                  const ocupado = procesandoId === v.id_usuario;
                  return (
                    <tr key={v.id_usuario} className="hover:bg-surface-sunken/40">
                      <td className="p-3.5">
                        <div className="flex items-center gap-2">
                          <p className="font-semibold text-text">{v.nombre_completo}</p>
                          {v.es_coordinador && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary-soft text-primary">
                              Coordinador
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-text-subtle">{v.correo}</p>
                        {v.ultima_observacion && (
                          <p className="text-[11px] text-text-muted italic mt-0.5 truncate max-w-xs">
                            "{v.ultima_observacion}"
                          </p>
                        )}
                      </td>

                      <td className="p-3.5 text-center">
                        {v.calificacion_promedio !== null ? (
                          <div>
                            <span className="text-amber-500 text-sm">
                              {'★'.repeat(Math.round(v.calificacion_promedio))}
                              {'☆'.repeat(5 - Math.round(v.calificacion_promedio))}
                            </span>
                            <span className="block text-[11px] font-bold text-text tabular-nums">
                              {v.calificacion_promedio.toFixed(2)} / 5
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-text-subtle">Sin evaluar</span>
                        )}
                      </td>

                      <td className="p-3.5 text-center tabular-nums">
                        <span className="font-semibold text-text">
                          {v.total_asistencias} / {v.total_actividades}
                        </span>
                        <span className="block text-[11px] text-text-muted">
                          {v.horas_totales} hrs acreditadas
                        </span>
                      </td>

                      <td className="p-3.5 text-center tabular-nums">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                            v.inasistencias_injustificadas >= 3
                              ? 'bg-error-soft text-error'
                              : v.inasistencias_injustificadas > 0
                                ? 'bg-warning-soft text-warning'
                                : 'bg-surface-sunken text-text-muted'
                          }`}
                        >
                          {v.inasistencias_injustificadas}
                        </span>
                      </td>

                      <td className="p-3.5">
                        {v.bloqueado ? (
                          <div>
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-error-soft text-error">
                              🚫 Bloqueado ({v.tipo_bloqueo || 'MANUAL'})
                            </span>
                            {v.motivo_bloqueo && (
                              <p className="text-[11px] text-text-muted mt-1 max-w-xs">
                                {v.motivo_bloqueo}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-success-soft text-success">
                            ✓ Habilitado
                          </span>
                        )}
                      </td>

                      <td className="p-3.5 text-right">
                        {v.bloqueado ? (
                          <button
                            type="button"
                            disabled={ocupado}
                            onClick={() => void handleDesbloquear(v)}
                            className="press rounded-lg px-3 py-1.5 text-xs font-semibold bg-success text-white hover:brightness-95 disabled:opacity-50"
                          >
                            {ocupado ? '...' : '🔓 Desbloquear'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={ocupado}
                            onClick={() => void handleBloquear(v)}
                            className="press rounded-lg px-3 py-1.5 text-xs font-semibold border border-error/30 bg-error-soft text-error hover:bg-error/10 disabled:opacity-50"
                          >
                            {ocupado ? '...' : '🚫 Bloquear'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
