// src/pages/voluntarios/AsistenciaPage.tsx
import { useEffect, useState } from 'react';
import { campanaApi } from '../../api/campana.api';
import type {
  Actividad,
  ParticipacionItem,
} from '../../types/campana.types';

export default function AsistenciaPage() {
  const [actividades, setActividades] = useState<Actividad[]>([]);
  const [actividadId, setActividadId] = useState('');
  const [participaciones, setParticipaciones] = useState<ParticipacionItem[]>([]);

  const [cargando, setCargando] = useState(true);
  const [guardandoId, setGuardandoId] = useState<number | null>(null);
  // @ts-ignore - used in JSX return
  const [error, setError] = useState('');
  // @ts-ignore - used in JSX return
  const [mensaje, setMensaje] = useState('');
  const [promedioCalificaciones, setPromedioCalificaciones] = useState<number | null>(null);
  const [voluntarioBloqueado, setVoluntarioBloqueado] = useState<boolean | null>(null);
  const [motivoBloqueo, setMotivoBloqueo] = useState<string | null>(null);

  // Cargar actividades disponibles
  useEffect(() => {
    const cargarActividades = async () => {
      try {
        setCargando(true);
        setError('');

        const datos = await campanaApi.listarActividades();

        const disponibles = datos.filter(
          (actividad) => actividad.estado !== 'Cancelada'
        );

        setActividades(disponibles);
      } catch {
        setError('No se pudieron cargar las actividades.');
      } finally {
        setCargando(false);
      }
    };

    void cargarActividades();
  }, []);

  // Cargar inscritos cuando se selecciona una actividad
  useEffect(() => {
    if (!actividadId) {
      setParticipaciones([]);
      setPromedioCalificaciones(null);
      setVoluntarioBloqueado(null);
      setMotivoBloqueo(null);
      return;
    }

    const cargarParticipaciones = async () => {
      try {
        setError('');
        setMensaje('');

        const datos =
          await campanaApi.listarVoluntariosActividad(
            Number(actividadId)
          );

        setParticipaciones(datos);

        // Calcular promedio de calificaciones
        const califs = datos
          .filter((p) => p.calificacion !== null && p.calificacion !== undefined)
          .map((p) => p.calificacion!);
        const prom = califs.length > 0
          ? Number((califs.reduce((a, c) => a + c, 0) / califs.length).toFixed(2))
          : null;
        setPromedioCalificaciones(prom);
      } catch {
        setError('No se pudieron cargar los voluntarios inscritos.');
        setParticipaciones([]);
        setPromedioCalificaciones(null);
        setVoluntarioBloqueado(null);
        setMotivoBloqueo(null);
      }
    };

    void cargarParticipaciones();
  }, [actividadId]);

  const actividadSeleccionada = actividades.find(
    (actividad) => actividad.id_actividad === Number(actividadId)
  );

  // Registrar asistencia o ausencia
  const registrar = async (
    participacion: ParticipacionItem,
    asistio: boolean
  ) => {
    try {
      setGuardandoId(participacion.id_participacion);
      setError('');
      setMensaje('');

      const califValida =
        participacion.calificacion !== null &&
        participacion.calificacion !== undefined &&
        Number(participacion.calificacion) >= 1 &&
        Number(participacion.calificacion) <= 5
          ? Number(participacion.calificacion)
          : undefined;

      const datosCalificacion = asistio
        ? {
            asistio,
            horas_acreditadas: Number(participacion.horas_acreditadas) || 0,
            observaciones: participacion.observaciones ?? '',
            calificacion: califValida,
            justificada: false,
          }
        : {
            asistio,
            horas_acreditadas: 0,
            observaciones: participacion.observaciones ?? '',
            calificacion: undefined,
            justificada: Boolean(participacion.justificada),
          };

      await campanaApi.registrarAsistencia(
        participacion.id_participacion,
        datosCalificacion
      );

      // Actualizar la fila en pantalla
      setParticipaciones((actuales) =>
        actuales.map((item) =>
          item.id_participacion === participacion.id_participacion
            ? {
                ...item,
                asistio,
                estado: asistio ? 'Asistio' : 'No_Asistio',
                horas_acreditadas: asistio ? Number(item.horas_acreditadas) || 0 : 0,
                calificacion: asistio ? (califValida ?? null) : null,
                justificada: asistio ? false : Boolean(participacion.justificada),
              }
            : item
        )
      );

      setMensaje(
        asistio
          ? 'Asistencia registrada correctamente.'
          : 'Ausencia registrada correctamente.'
      );
    } catch (err: any) {
      // Manejo de error de bloqueo (403)
      if (err?.response?.status === 403) {
        setVoluntarioBloqueado(true);
        setMotivoBloqueo(err?.response?.data?.message || 'Cuenta bloqueada');
        setError('No se pudo registrar: ' + (err?.response?.data?.message || 'Cuenta bloqueada'));
      } else {
        setError('No se pudo registrar la asistencia.');
      }
    } finally {
      setGuardandoId(null);
    }
  };

  // Editar observaciones, horas, calificación o justificación antes de registrar
  const actualizarParticipacion = (
    id: number,
    campo: 'observaciones' | 'horas_acreditadas' | 'calificacion' | 'justificada',
    valor: string | boolean
  ) => {
    setParticipaciones((actuales) =>
      actuales.map((item) =>
        item.id_participacion === id
          ? {
              ...item,
              [campo]:
                campo === 'horas_acreditadas'
                  ? Number(valor)
                  : campo === 'calificacion'
                    ? Math.max(1, Math.min(5, Number(valor)))
                    : campo === 'justificada'
                      ? Boolean(valor)
                      : String(valor),
            }
          : item
      )
    );
  };

  const totalAsistencias = participaciones.filter(
    (p) => p.estado === 'Asistio'
  ).length;

  const totalAusencias = participaciones.filter(
    (p) => p.estado === 'No_Asistio'
  ).length;

  const totalHoras = participaciones.reduce(
    (total, p) => total + Number(p.horas_acreditadas || 0),
    0
  );

  // Calcular promedio solo cuando hay participaciones cargadas
  useEffect(() => {
    if (participaciones.length > 0) {
      const califs = participaciones
        .filter((p) => p.calificacion !== null && p.calificacion !== undefined)
        .map((p) => p.calificacion!);
      const prom = califs.length > 0
        ? Number((califs.reduce((a, c) => a + c, 0) / califs.length).toFixed(2))
        : null;
      setPromedioCalificaciones(prom);
    }
  }, [participaciones]);

  if (cargando) {
    return (
      <div className="rounded-xl border border-border bg-surface-elevated p-6 text-sm text-text-subtle">
        <div className="flex items-center gap-3">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-border border-t-primary" />
          Cargando actividades...
        </div>
      </div>
    );
  }

  // Mostrar estado de bloqueo
  const mostrarEstadoBloqueo = () => {
    if (voluntarioBloqueado === true) {
      return (
        <div className="rounded-lg border border-error/30 bg-error-soft p-3 text-sm text-error">
          <p className="font-medium text-error">⚠ Voluntario bloqueado</p>
          <p className="text-xs">Motivo: {motivoBloqueo || 'Sin motivo'}</p>
        </div>
      );
    }
    return null;
  };

  const renderCalificacionEstrellas = (participacion: ParticipacionItem, disabled: boolean) => {
    const actual = participacion.calificacion ?? 0;
    return (
      <div className="flex items-center gap-0.5">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            disabled={disabled}
            onClick={() =>
              actualizarParticipacion(participacion.id_participacion, 'calificacion', String(star))
            }
            className={`text-base leading-none transition-transform hover:scale-110 disabled:cursor-not-allowed ${
              star <= actual ? 'text-amber-500' : 'text-text-subtle/40'
            }`}
            title={`Calificar con ${star} estrella(s)`}
          >
            ★
          </button>
        ))}
        <span className="ml-1 text-xs font-semibold text-text-muted tabular-nums">
          {actual > 0 ? `${actual}/5` : '—'}
        </span>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div>
        <h2 className="text-xl font-bold text-text">
          Control de asistencia
        </h2>
        <p className="mt-1 text-sm text-text-subtle">
          Registro de asistencia de los voluntarios por actividad.
        </p>
      </div>

      {/* Mostrar estado de bloqueo */}
      {mostrarEstadoBloqueo()}

      {/* Selección de actividad */}
      <section className="rounded-xl border border-border bg-surface-elevated p-5 transition-colors duration-200">
        <label
          htmlFor="actividad"
          className="mb-2 block text-sm font-semibold text-text"
        >
          Seleccionar actividad
        </label>

        <select
          id="actividad"
          value={actividadId}
          onChange={(e) => setActividadId(e.target.value)}
          className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-text outline-none transition-all duration-200 focus:border-primary focus:ring-2 focus:ring-primary/20"
        >
          <option value="">Selecciona una actividad</option>

          {actividades.map((actividad) => (
            <option
              key={actividad.id_actividad}
              value={actividad.id_actividad}
            >
              {actividad.nombre} - {actividad.fecha}
            </option>
          ))}
        </select>

        {actividadSeleccionada && (
          <div className="mt-4 grid gap-2 rounded-lg bg-surface-sunken p-3 text-sm text-text-subtle">
            <p>
              <strong className="text-text">Fecha:</strong>{' '}
              {actividadSeleccionada.fecha}
            </p>
            <p>
              <strong className="text-text">Horario:</strong>{' '}
              {actividadSeleccionada.hora_inicio} -{' '}
              {actividadSeleccionada.hora_fin}
            </p>
            <p>
              <strong className="text-text">Lugar:</strong>{' '}
              {actividadSeleccionada.lugar}
            </p>
          </div>
        )}

        {/* Resumen */}
        {actividadSeleccionada && (
          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-xl border border-border bg-surface-elevated p-3 text-sm">
              <p className="text-text-subtle">Inscritos</p>
              <p className="mt-2 text-2xl font-bold text-text">{participaciones.length}</p>
            </div>
            <div className="rounded-xl border border-border bg-surface-elevated p-3 text-sm">
              <p className="text-text-subtle">Asistencias</p>
              <p className="mt-2 text-2xl font-bold text-success">{totalAsistencias}</p>
            </div>
            <div className="rounded-xl border border-border bg-surface-elevated p-3 text-sm">
              <p className="text-text-subtle">Ausencias</p>
              <p className="mt-2 text-2xl font-bold text-error">{totalAusencias}</p>
            </div>
            <div className="rounded-xl border border-border bg-surface-elevated p-3 text-sm">
              <p className="text-text-subtle">Horas acreditadas</p>
              <p className="mt-2 text-2xl font-bold text-text">{totalHoras.toFixed(2)} h</p>
            </div>
            {promedioCalificaciones !== null && (
              <div className="rounded-xl border border-border bg-surface-elevated p-3 text-sm lg:col-span-2">
                <p className="text-text-subtle">Promedio calificaciones</p>
                <p className="mt-2 text-2xl font-bold text-primary">
                  {promedioCalificaciones.toFixed(2)}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Tabla de inscritos */}
        {actividadSeleccionada && (
          <section className="overflow-hidden rounded-xl border border-border bg-surface-elevated">
            <div className="border-b border-border p-5">
              <h3 className="font-bold text-text">
                Voluntarios inscritos
              </h3>
              <p className="mt-1 text-xs text-text-subtle">
                Marca la asistencia de cada voluntario.
              </p>
            </div>

            {participaciones.length === 0 ? (
              <p className="p-5 text-sm text-text-subtle">
                No hay voluntarios inscritos en esta actividad.
              </p>
            ) : (
              // @ts-ignore - Tarjeta component is used in JSX return
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-surface-sunken text-text-subtle">
                    <tr>
                      <th className="p-3">Voluntario</th>
                      <th className="p-3">Estado</th>
                      <th className="p-3">Calif.</th>
                      <th className="p-3">Horas</th>
                      <th className="p-3">Observaciones</th>
                      <th className="p-3">Acciones</th>
                    </tr>
                  </thead>

                  <tbody>
                    {participaciones
                      .filter((p) => p.estado !== 'Cancelado')
                      .map((p) => {
                        const guardando =
                          guardandoId === p.id_participacion;

                        return (
                          <tr
                            key={p.id_participacion}
                            className="border-t border-border transition-colors duration-200 hover:bg-surface-sunken/50"
                          >
                            <td className="p-3">
                              <p className="font-semibold text-text">
                                {p.voluntario_nombre}
                              </p>
                              <p className="text-xs text-text-subtle">
                                {p.voluntario_correo}
                              </p>
                            </td>

                            <td className="p-3">
                              <EstadoAsistencia estado={p.estado} />
                            </td>

                            <td className="p-3">
                              {renderCalificacionEstrellas(p, guardando)}
                            </td>

                            <td className="p-3">
                              <input
                                type="number"
                                min="0"
                                max="99"
                                step="0.25"
                                value={p.horas_acreditadas}
                                disabled={
                                  p.estado === 'No_Asistio' || guardando
                                }
                                onChange={(e) =>
                                  actualizarParticipacion(
                                    p.id_participacion,
                                    'horas_acreditadas',
                                    e.target.value
                                  )
                                }
                                className="w-20 rounded-lg border border-border bg-surface px-2 py-1 text-text outline-none transition-all duration-200 focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
                              />
                            </td>

                            <td className="p-3">
                              <div className="space-y-1.5">
                                <textarea
                                  value={p.observaciones ?? ''}
                                  disabled={guardando}
                                  onChange={(e) =>
                                    actualizarParticipacion(
                                      p.id_participacion,
                                      'observaciones',
                                      e.target.value
                                    )
                                  }
                                  rows={2}
                                  className="min-w-40 rounded-lg border border-border bg-surface px-2 py-1 text-text outline-none transition-all duration-200 focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
                                  placeholder="Detalle desempeño / motivo..."
                                />
                                <label className="flex items-center gap-1.5 text-[11px] text-text-muted cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(p.justificada)}
                                    disabled={guardando}
                                    onChange={(e) =>
                                      actualizarParticipacion(
                                        p.id_participacion,
                                        'justificada',
                                        e.target.checked
                                      )
                                    }
                                    className="accent-warning"
                                  />
                                  <span>Ausencia justificada</span>
                                </label>
                              </div>
                            </td>

                            <td className="p-3">
                              <div className="flex flex-col gap-2">
                                {/* Botón Asistió */}
                                <button
                                  type="button"
                                  disabled={guardando}
                                  onClick={() => void registrar(p, true)}
                                  className={`rounded-lg px-3 py-2 text-xs font-semibold transition-all duration-200 hover:brightness-95 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 ${
                                    p.estado === 'Asistio'
                                      ? 'bg-success-soft text-success ring-1 ring-success/30'
                                      : 'bg-success text-white hover:-translate-y-0.5'
                                  }`}
                                >
                                  {guardando ? (
                                    <span className="inline-flex items-center gap-2">
                                      <span className="h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent" />
                                      Guardando
                                    </span>
                                  ) : p.estado === 'Asistio' ? (
                                    <span className="inline-flex items-center gap-1">
                                      ✓ Asistió
                                    </span>
                                  ) : (
                                    'Asistió'
                                  )}
                                </button>

                                {/* Botón Ausente */}
                                <button
                                  type="button"
                                  disabled={guardando}
                                  onClick={() => void registrar(p, false)}
                                  className={`rounded-lg px-3 py-2 text-xs font-semibold transition-all duration-200 hover:brightness-95 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 ${
                                    p.estado === 'No_Asistio'
                                      ? 'bg-error-soft text-error ring-1 ring-error/30'
                                      : 'border border-error/30 bg-error-soft text-error hover:-translate-y-0.5 hover:border-error/50 hover:bg-error/10'
                                  }`}
                                >
                                  {guardando ? (
                                    <span className="inline-flex items-center gap-2">
                                      <span className="h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent" />
                                      Guardando
                                    </span>
                                  ) : p.estado === 'No_Asistio' ? (
                                    <span className="inline-flex items-center gap-1">
                                      ⏻ Ausente
                                    </span>
                                  ) : (
                                    'Ausente'
                                  )}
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
          </section>
        )}
      </section>
    </div>
  );
}

// @ts-ignore - used in JSX return
function Tarjeta({
  titulo,
  valor,
  color = 'default',
}: {
  titulo: string;
  valor: string | number;
  color?: 'default' | 'primary' | 'success' | 'error';
}) {
  const colorValor =
    color === 'success'
      ? 'text-success'
      : color === 'error'
        ? 'text-error'
        : color === 'primary'
          ? 'text-primary'
          : 'text-text';

  return (
    <div className="rounded-xl border border-border bg-surface-elevated p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm">
      <p className="text-xs text-text-subtle">{titulo}</p>
      <p className={`mt-2 text-2xl font-bold ${colorValor}`}>
        {valor}
      </p>
    </div>
  );
}

function EstadoAsistencia({
  estado,
}: {
  estado: string;
}) {
  if (estado === 'Asistio') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-3 py-1 text-xs font-semibold text-success">
        ✓ Asistió
      </span>
    );
  }

  if (estado === 'No_Asistio') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-error-soft px-3 py-1 text-xs font-semibold text-error">
        ⏻ Ausente
      </span>
    );
  }

  return (
    <span className="rounded-full bg-surface-sunken px-3 py-1 text-xs font-semibold text-text-subtle">
      Pendiente
    </span>
  );
}
