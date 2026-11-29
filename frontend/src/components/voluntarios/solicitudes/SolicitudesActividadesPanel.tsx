import { useCallback, useEffect, useState } from 'react';
import { AxiosError } from 'axios';
import { campanaApi } from '../../../api/campana.api';
import { useToast } from '../../../context/ToastContext';
import type { ParticipacionItem } from '../../../types/campana.types';

function mensajeError(error: unknown): string {
  if (error instanceof AxiosError) {
    const respuesta = error.response?.data as { error?: string; mensaje?: string } | undefined;
    return respuesta?.error || respuesta?.mensaje || error.message;
  }
  return 'No se pudo completar la operación. Inténtalo nuevamente.';
}

function fechaCorta(fecha: string): string {
  const date = new Date(fecha);
  return Number.isNaN(date.getTime())
    ? 'Fecha no disponible'
    : date.toLocaleDateString('es-BO', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function SolicitudesActividadesPanel() {
  const { exito } = useToast();
  const [solicitudes, setSolicitudes] = useState<ParticipacionItem[]>([]);
  const [cargando, setCargando] = useState(true);
  const [guardandoId, setGuardandoId] = useState<number | null>(null);
  const [error, setError] = useState('');

  const cargarSolicitudes = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      setSolicitudes(await campanaApi.listarSolicitudesActividades());
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargarSolicitudes();
  }, [cargarSolicitudes]);

  const revisar = async (solicitud: ParticipacionItem, estado: 'Confirmado' | 'Rechazado') => {
    setGuardandoId(solicitud.id_participacion);
    setError('');
    try {
      await campanaApi.revisarSolicitudActividad(solicitud.id_participacion, estado);
      setSolicitudes((actuales) => actuales
        .filter((item) => item.id_participacion !== solicitud.id_participacion)
        .map((item) => item.id_actividad === solicitud.id_actividad && estado === 'Confirmado'
          ? {
              ...item,
              actividad_cupos_disponibles: Math.max(
                (item.actividad_cupos_disponibles ?? 0) - 1,
                0
              ),
            }
          : item
        )
      );
      exito(estado === 'Confirmado' ? 'Solicitud de actividad aprobada.' : 'Solicitud de actividad rechazada.');
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setGuardandoId(null);
    }
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-surface-elevated shadow-sm">
      <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <h3 className="font-semibold text-text">Solicitudes para unirse a actividades</h3>
          <p className="mt-1 text-sm text-text-subtle">
            Aprueba o rechaza las solicitudes. Solo las aprobadas ocupan un cupo.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void cargarSolicitudes()}
          disabled={cargando}
          className="w-fit rounded-lg border border-border px-3 py-2 text-sm font-medium text-text hover:bg-surface-sunken disabled:opacity-50"
        >
          Actualizar
        </button>
      </div>

      {error && (
        <div className="m-4 rounded-xl border border-error/30 bg-error/5 px-4 py-3 text-sm text-error" role="alert">
          {error}
        </div>
      )}

      {cargando ? (
        <p className="px-5 py-12 text-center text-sm text-text-subtle">Cargando solicitudes de actividades…</p>
      ) : solicitudes.length === 0 ? (
        <div className="px-5 py-12 text-center">
          <p className="text-sm font-medium text-text">No hay solicitudes pendientes</p>
          <p className="mt-1 text-xs text-text-subtle">Las nuevas solicitudes de voluntarios aparecerán aquí.</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[850px] text-left">
            <thead className="bg-surface text-xs uppercase tracking-wide text-text-subtle">
              <tr>
                <th scope="col" className="px-5 py-3.5 font-semibold">Voluntario</th>
                <th scope="col" className="px-5 py-3.5 font-semibold">Actividad</th>
                <th scope="col" className="px-5 py-3.5 font-semibold">Fecha de solicitud</th>
                <th scope="col" className="px-5 py-3.5 font-semibold">Cupos disponibles</th>
                <th scope="col" className="px-5 py-3.5 text-right font-semibold">Decisión</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {solicitudes.map((solicitud) => {
                const guardando = guardandoId === solicitud.id_participacion;
                return (
                  <tr key={solicitud.id_participacion} className="transition-colors hover:bg-surface/70">
                    <td className="px-5 py-4">
                      <p className="font-semibold text-text">{solicitud.voluntario_nombre}</p>
                      <p className="mt-0.5 text-sm text-text-subtle">{solicitud.voluntario_correo}</p>
                    </td>
                    <td className="px-5 py-4">
                      <p className="font-semibold text-text">{solicitud.actividad_nombre}</p>
                      <p className="mt-0.5 text-sm text-text-subtle">
                        {solicitud.actividad_fecha} · {solicitud.actividad_hora_inicio}–{solicitud.actividad_hora_fin}
                      </p>
                      <p className="mt-0.5 text-xs text-text-subtle">{solicitud.actividad_lugar}</p>
                    </td>
                    <td className="px-5 py-4 text-sm text-text-subtle">{fechaCorta(solicitud.fecha_inscripcion)}</td>
                    <td className="px-5 py-4 text-sm text-text-subtle">
                      {solicitud.actividad_cupos_disponibles} de {solicitud.actividad_cupo_maximo}
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          disabled={guardando}
                          onClick={() => void revisar(solicitud, 'Confirmado')}
                          className="rounded-lg bg-success px-3 py-2 text-xs font-semibold text-white hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          Aprobar
                        </button>
                        <button
                          type="button"
                          disabled={guardando}
                          onClick={() => void revisar(solicitud, 'Rechazado')}
                          className="rounded-lg border border-error/30 bg-error-soft px-3 py-2 text-xs font-semibold text-error hover:bg-error/10 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          Rechazar
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {!cargando && solicitudes.length > 0 && (
        <div className="border-t border-border px-5 py-3 text-xs text-text-subtle">
          {solicitudes.length} solicitud{solicitudes.length === 1 ? '' : 'es'} pendiente{solicitudes.length === 1 ? '' : 's'}
        </div>
      )}
    </section>
  );
}
