import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AxiosError } from 'axios';
import { campanaApi } from '../../api/campana.api';
import { useAuth } from '../../context/AuthContext';
import type { Actividad, Campana } from '../../types/campana.types';

const fecha = (valor?: string | null) => {
  if (!valor) return 'Sin fecha definida';
  const d = new Date(`${valor.slice(0, 10)}T00:00:00`);
  return Number.isNaN(d.getTime()) ? valor : d.toLocaleDateString('es-BO', { day: '2-digit', month: 'long', year: 'numeric' });
};

export default function CampanaNotificacionPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { usuario } = useAuth();
  const [campana, setCampana] = useState<Campana | null>(null);
  const [actividades, setActividades] = useState<Actividad[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState<number | null>(null);
  const [mensaje, setMensaje] = useState('');

  const idCampana = Number(id);
  const roles = (usuario?.roles ?? []).map(r => r.toLowerCase());
  const esVoluntarioAprobado =
    usuario?.estado_voluntario === 'Aprobado' ||
    usuario?.es_coordinador === true ||
    roles.includes('coordinador');

  const cargar = useCallback(async () => {
    if (!Number.isInteger(idCampana) || idCampana <= 0) {
      setError('El identificador de la campaña no es válido.');
      setCargando(false);
      return;
    }
    setCargando(true);
    setError('');
    try {
      const [detalle, lista] = await Promise.all([
        campanaApi.obtenerPorId(idCampana),
        campanaApi.listarActividades({ id_campana: idCampana }),
      ]);
      setCampana(detalle);
      setActividades(lista);
    } catch (e) {
      const err = e as AxiosError<{ error?: string; mensaje?: string }>;
      setError(err.response?.data?.error || err.response?.data?.mensaje || 'No se pudo cargar la campaña. Puede que ya no esté disponible.');
    } finally {
      setCargando(false);
    }
  }, [idCampana]);

  useEffect(() => { void cargar(); }, [cargar]);

  const campañaCerrada = useMemo(
    () => !campana || ['Finalizada', 'Cancelada', 'Pausada'].includes(campana.estado),
    [campana]
  );

  const solicitarUnirme = async (actividad: Actividad) => {
    setEnviando(actividad.id_actividad);
    setMensaje('');
    try {
      await campanaApi.inscribirse(actividad.id_actividad);
      setMensaje(`Tu solicitud para «${actividad.nombre}» fue enviada y quedó pendiente de aprobación.`);
      await cargar();
    } catch (e) {
      const err = e as AxiosError<{ error?: string; mensaje?: string }>;
      setMensaje(err.response?.data?.error || err.response?.data?.mensaje || 'No se pudo enviar la solicitud.');
    } finally {
      setEnviando(null);
    }
  };

  if (cargando) {
    return <div className="mx-auto max-w-4xl py-16 text-center text-sm text-text-muted">Cargando campaña y actividades…</div>;
  }

  if (error || !campana) {
    return (
      <section className="mx-auto max-w-3xl rounded-2xl border border-border bg-surface p-6">
        <h1 className="text-xl font-bold text-text">Campaña no disponible</h1>
        <p className="mt-2 text-sm text-text-muted">{error || 'No se encontró la campaña solicitada.'}</p>
        <Link to="/campanas" className="mt-5 inline-flex rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-on-primary">Ver campañas</Link>
      </section>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-primary">Sprint 6 · Notificación de campaña</p>
          <h1 className="mt-1 text-2xl font-bold text-text">Detalles de la campaña</h1>
        </div>
        <button onClick={() => navigate('/campanas')} className="rounded-xl border border-border px-4 py-2 text-sm font-semibold text-text hover:bg-surface-elevated">
          Ver todas las campañas
        </button>
      </div>

      <article className="overflow-hidden rounded-2xl border border-border bg-surface shadow-soft">
        {campana.portada_url && <img src={campana.portada_url} alt={`Imagen de ${campana.nombre}`} className="h-52 w-full object-cover" />}
        <div className="p-5 sm:p-7">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-primary-soft px-3 py-1 text-xs font-bold text-primary">{campana.estado}</span>
            <span className="text-xs text-text-muted">{fecha(campana.fecha_inicio)}{campana.fecha_fin ? ` – ${fecha(campana.fecha_fin)}` : ''}</span>
          </div>
          <h2 className="mt-3 text-2xl font-bold text-text">{campana.nombre}</h2>
          <p className="mt-3 whitespace-pre-line text-sm leading-6 text-text-muted">{campana.descripcion || 'Esta campaña no tiene una descripción adicional.'}</p>
        </div>
      </article>

      <section className="space-y-3">
        <div>
          <h2 className="text-xl font-bold text-text">Actividades de esta campaña</h2>
          <p className="mt-1 text-sm text-text-muted">Revisa las actividades disponibles y solicita participar en la que te interese.</p>
        </div>

        {mensaje && <div role="status" className="rounded-xl border border-border bg-surface p-3 text-sm text-text">{mensaje}</div>}

        {actividades.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-surface p-6 text-center text-sm text-text-muted">
            Esta campaña todavía no tiene actividades disponibles para inscripción.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {actividades.map(a => {
              const participacion = a.mi_participacion;
              const pendiente = participacion?.estado === 'Pendiente';
              const inscrito = ['Inscrito', 'Confirmado', 'Asistio', 'No_Asistio'].includes(participacion?.estado || '');
              const actividadCerrada = campañaCerrada || (a.estado !== 'Planificada' && a.estado !== 'En_Curso');
              const sinCupos = (a.cupos_disponibles ?? 0) <= 0;
              return (
                <article key={a.id_actividad} className="rounded-2xl border border-border bg-surface p-5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-bold text-text">{a.nombre}</h3>
                    <span className="shrink-0 rounded-full bg-surface-elevated px-2 py-1 text-[11px] font-semibold text-text-muted">{a.estado}</span>
                  </div>
                  <p className="mt-2 text-sm text-text-muted">{a.descripcion || 'Sin descripción adicional.'}</p>
                  <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
                    <div><dt className="text-text-muted">Fecha</dt><dd className="mt-1 font-semibold text-text">{fecha(a.fecha)}</dd></div>
                    <div><dt className="text-text-muted">Horario</dt><dd className="mt-1 font-semibold text-text">{a.hora_inicio} – {a.hora_fin}</dd></div>
                    <div><dt className="text-text-muted">Lugar</dt><dd className="mt-1 font-semibold text-text">{a.lugar}</dd></div>
                    <div><dt className="text-text-muted">Cupos disponibles</dt><dd className="mt-1 font-semibold text-text">{a.cupos_disponibles ?? 0}</dd></div>
                  </dl>

                  {!esVoluntarioAprobado ? (
                    <p className="mt-4 rounded-lg bg-surface-elevated p-3 text-xs text-text-muted">
                      Para solicitar unirte necesitas tener una solicitud de voluntariado aprobada.
                    </p>
                  ) : pendiente ? (
                    <p className="mt-4 rounded-lg bg-warning-soft p-3 text-xs font-semibold text-warning">Tu solicitud está pendiente de revisión.</p>
                  ) : inscrito ? (
                    <p className="mt-4 rounded-lg bg-success-soft p-3 text-xs font-semibold text-success">Ya tienes una participación registrada.</p>
                  ) : (
                    <button
                      disabled={actividadCerrada || sinCupos || enviando === a.id_actividad}
                      onClick={() => void solicitarUnirme(a)}
                      className="mt-4 w-full rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {enviando === a.id_actividad ? 'Enviando…' : actividadCerrada ? 'Inscripción cerrada' : sinCupos ? 'Cupos agotados' : 'Solicitar unirme como voluntario'}
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
