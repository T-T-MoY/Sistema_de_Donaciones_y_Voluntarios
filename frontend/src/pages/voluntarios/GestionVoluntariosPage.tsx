import { useEffect, useState } from 'react';
import { campanaApi } from '../../api/campana.api';

export default function GestionVoluntarios() {
  const [tab, setTab] = useState<'todos' | 'activos' | 'bloqueados'>('todos');
  const [busqueda, setBusqueda] = useState('');
  const [filtroCalificacion, setFiltroCalificacion] = useState<'todos' | 'con_calificacion' | 'sin_calificacion'>('todos');
  const [filtroEstado, setFiltroEstado] = useState<'todos' | 'activo' | 'bloqueado'>('todos');
  const [filtroBloqueo, setFiltroBloqueo] = useState<'todos' | 'manual' | 'automatico'>('todos');

  const [voluntarios, setVoluntarios] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const cargarVoluntarios = async () => {
      try {
        const data = await campanaApi.listarVoluntariosActividad(1);
        setVoluntarios(data);
        setLoading(false);
      } catch (e) {
        setLoading(false);
      }
    };
    cargarVoluntarios();
  }, []);

  const filtrados = voluntarios.filter((v: any) => {
    const coincideBusqueda = v.nombre.toLowerCase().includes(busqueda.toLowerCase());
    const coincideEstado = tab === 'todos' || (tab === 'activos' ? !v.bloqueado : tab === 'bloqueados' ? v.bloqueado : true);
    const coincideCalificacion = filtroCalificacion === 'todos' || (filtroCalificacion === 'con_calificacion' && (v.calificacion !== null && v.calificacion !== undefined)) || (filtroCalificacion === 'sin_calificacion' && (v.calificacion === null || v.calificacion === undefined));
    const coincideBloqueo = filtroBloqueo === 'todos' || (filtroBloqueo === 'manual' && v.tipo_bloqueo === 'MANUAL') || (filtroBloqueo === 'automatico' && v.tipo_bloqueo === 'AUTOMATICO');
    return coincideBusqueda && coincideEstado && coincideCalificacion && coincideBloqueo;
  });

  const handleBloquear = async (id: number, motivo: string) => {
    if (!motivo) {
      alert('El motivo es obligatorio');
      return;
    }
    try {
      await campanaApi.bloquearVoluntario(id, motivo, 'MANUAL');
      setTab('todos');
    } catch (e: any) {
      alert('Error al bloquear: ' + (e?.response?.data?.message || 'Error desconocido'));
    }
  };

  const handleDesbloquear = async (id: number, motivo: string) => {
    if (!confirm('¿Está seguro de desbloquear este voluntario?')) return;
    try {
      await campanaApi.desbloquearVoluntario(id, motivo);
      setTab('todos');
    } catch (e: any) {
      alert('Error al desbloquear: ' + (e?.response?.data?.message || 'Error desconocido'));
    }
  };

  if (loading) return (
    <div className="rounded-xl border border-border bg-surface-elevated p-6 text-sm text-text-subtle">
      <div className="flex items-center gap-3">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-border border-t-primary" /> Cargando actividades...
      </div>
    </div>
  );

  return (
    <div>
      <div>
        <h2 className="text-xl font-bold text-text">Gestión de Voluntarios</h2>
        <p className="mt-1 text-sm text-text-subtle">Registro y control de voluntarios</p>
      </div>

      <div className="rounded-xl border border-border bg-surface-elevated p-6">
        <div className="grid grid-cols-2 gap-2 mb-4">
          <select
            value={tab}
            onChange={(e) => setTab(e.target.value as 'todos' | 'activos' | 'bloqueados')}
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-text outline-none transition-all duration-200 focus:border-primary focus:ring-2 focus:ring-primary/20"
          >
            <option value="">Selecciona una pestaña</option>
            <option value="todos">Todos</option>
            <option value="activos">Activos</option>
            <option value="bloqueados">Bloqueados</option>
          </select>

          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar voluntario..."
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-text outline-none transition-all duration-200 focus:border-primary focus:ring-2 focus:ring-primary/20"
          />

          <select
            value={filtroCalificacion}
            onChange={(e) => setFiltroCalificacion(e.target.value as any)}
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-text outline-none transition-all duration-200 focus:border-primary focus:ring-2 focus:ring-primary/20"
          >
            <option value="todos">Calificación</option>
            <option value="con_calificacion">Con calificación</option>
            <option value="sin_calificacion">Sin evaluar</option>
          </select>

          <select
            value={filtroEstado}
            onChange={(e) => setFiltroEstado(e.target.value as any)}
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-text outline-none transition-all duration-200 focus:border-primary focus:ring-2 focus:ring-primary/20"
          >
            <option value="todos">Estado</option>
            <option value="activo">Activo</option>
            <option value="bloqueado">Bloqueado</option>
          </select>

          <select
            value={filtroBloqueo}
            onChange={(e) => setFiltroBloqueo(e.target.value as any)}
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-text outline-none transition-all duration-200 focus:border-primary focus:ring-2 focus:ring-primary/20"
          >
            <option value="todos">Bloqueo</option>
            <option value="manual">Manual</option>
            <option value="automatico">Automático</option>
          </select>
        </div>

        <div className="mt-4 overflow-x-auto rounded-lg bg-surface-sunken p-4">
          <table className="w-full text-left">
            <thead className="bg-surface-sunken text-text-subtle">
              <tr>
                <th className="p-3">Nombre</th>
                <th className="p-3">Promedio</th>
                <th className="p-3">Actividades</th>
                <th className="p-3">Inasistencias</th>
                <th className="p-3">Estado</th>
                <th className="p-3">Bloqueo</th>
                <th className="p-3">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filtrados.map((v: any) => {
                const tieneBloqueo = v.bloqueado;
                const tipoBloqueo = v.tipo_bloqueo;
                return (
                  <tr key={v.id_participacion} className="border-b border-border">
                    <td className="p-3">
                      <p className="font-semibold text-text">{v.nombre}</p>
                      <p className="text-xs text-text-subtle">{v.correo}</p>
                    </td>

                    <td className="p-3">
                      {v.calificacion !== null && v.calificacion !== undefined ? (
                        <span className="text-yellow-500">
                          {Array(v.calificacion).fill('★').join('')}
                        </span>
                      ) : (
                        <span className="text-text-subtle">Sin evaluar</span>
                      )}
                    </td>

                    <td className="p-3">{v.total_actividades || 0}</td>

                    <td className="p-3">{v.inasistencias_injustificadas || 0}</td>

                    <td className="p-3">
                      <span className={tieneBloqueo ? 'text-error' : 'text-text'}>
                        {tieneBloqueo ? 'Bloqueado' : 'Activo'}
                      </span>
                    </td>

                    <td className="p-3">
                      {tipoBloqueo ? (
                        <span className={tipoBloqueo === 'AUTOMATICO' ? 'text-primary' : 'text-text'}>{tipoBloqueo}</span>
                      ) : (
                        <span className="text-text-subtle">Ninguno</span>
                      )}
                    </td>

                    <td className="p-3">
                      {!tieneBloqueo && (
                        <button
                          onClick={() => handleBloquear(v.id_participacion, 'Nueva inasistencia')}
                          className="rounded-lg px-3 py-2 text-xs font-semibold bg-success text-white"
                        >
                          Bloquear
                        </button>
                      )}
                      {tieneBloqueo && (
                        <button
                          onClick={() => handleDesbloquear(v.id_participacion, 'Solicitud de desbloqueo')}
                          className="rounded-lg px-3 py-2 text-xs font-semibold bg-error text-white"
                        >
                          Desbloquear
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}