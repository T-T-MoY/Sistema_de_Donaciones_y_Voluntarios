import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../api/client';

interface Notificacion {
  id_notificacion: number;
  tipo: string;
  titulo: string;
  mensaje: string;
  entidad: string | null;
  id_entidad: number | null;
  leida: boolean;
  fecha_creacion: string;
}

const INTERVALO_MS = 30_000;

/** Campanita con notificaciones internas y navegación contextual del Sprint 6. */
export default function NotificacionesBell() {
  const navigate = useNavigate();
  const [abierto, setAbierto] = useState(false);
  const [items, setItems] = useState<Notificacion[]>([]);
  const [noLeidas, setNoLeidas] = useState(0);
  const contenedor = useRef<HTMLDivElement>(null);

  const cargar = useCallback(async () => {
    try {
      const r = await api.get('/sprint6/mis-notificaciones', { params: { limite: 20 } });
      setItems(r.data.notificaciones || []);
      setNoLeidas(r.data.no_leidas || 0);
    } catch {
      /* Si la migración 15 aún no está aplicada, la campanita queda vacía. */
    }
  }, []);

  useEffect(() => {
    void cargar();
    const t = setInterval(() => void cargar(), INTERVALO_MS);
    return () => clearInterval(t);
  }, [cargar]);

  useEffect(() => {
    const fuera = (e: MouseEvent) => {
      if (contenedor.current && !contenedor.current.contains(e.target as Node)) setAbierto(false);
    };
    document.addEventListener('mousedown', fuera);
    return () => document.removeEventListener('mousedown', fuera);
  }, []);

  const marcar = async (n: Notificacion) => {
    if (n.leida) return;
    try {
      await api.patch(`/sprint6/mis-notificaciones/${n.id_notificacion}/leer`);
      setItems(prev => prev.map(x => (x.id_notificacion === n.id_notificacion ? { ...x, leida: true } : x)));
      setNoLeidas(c => Math.max(0, c - 1));
    } catch {
      /* La navegación no debe bloquearse si falla el marcado como leído. */
    }
  };

  const marcarTodas = async () => {
    try {
      await api.patch('/sprint6/mis-notificaciones/leer-todas');
      setItems(prev => prev.map(x => ({ ...x, leida: true })));
      setNoLeidas(0);
    } catch { /* noop */ }
  };

  const abrirNotificacion = async (n: Notificacion) => {
    await marcar(n);
    setAbierto(false);

    // Nueva postulación de voluntariado: abre la pantalla existente de revisión.
    if (n.tipo === 'SOLICITUD_VOLUNTARIO_PENDIENTE' && n.entidad === 'voluntario') {
      navigate('/voluntarios/solicitudes');
      return;
    }

    // Nueva campaña: abre la vista Sprint 6 de esa campaña y sus actividades.
    if (n.entidad === 'campana' && n.id_entidad) {
      navigate(`/sprint6/campanas/${n.id_entidad}`);
      return;
    }

    // Notificaciones de actividades: lleva a la sección existente de actividades.
    if (n.entidad === 'actividad' || n.entidad === 'participa') {
      navigate('/campanas?seccion=actividades');
    }
  };

  return (
    <div ref={contenedor} className="relative">
      <button
        type="button"
        onClick={() => setAbierto(a => !a)}
        aria-label={`Notificaciones${noLeidas ? `, ${noLeidas} sin leer` : ''}`}
        aria-expanded={abierto}
        className="relative grid h-10 w-10 place-items-center rounded-full border border-border bg-surface text-text"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.7 21a2 2 0 0 1-3.4 0" />
        </svg>
        {noLeidas > 0 && (
          <span className="absolute -right-1 -top-1 min-w-[18px] rounded-full bg-red-600 px-1 text-center text-[11px] font-bold leading-[18px] text-white">
            {noLeidas > 99 ? '99+' : noLeidas}
          </span>
        )}
      </button>

      {abierto && (
        <div className="absolute right-0 z-50 mt-2 w-80 max-w-[90vw] rounded-2xl border border-border bg-surface p-2 shadow-lift">
          <div className="flex items-center justify-between px-2 py-1">
            <p className="text-sm font-bold text-text">Notificaciones</p>
            {noLeidas > 0 && (
              <button type="button" onClick={() => void marcarTodas()} className="text-xs font-semibold text-primary">
                Marcar todas como leídas
              </button>
            )}
          </div>
          <ul className="max-h-96 overflow-auto">
            {items.length === 0 && <li className="px-3 py-6 text-center text-sm text-text-muted">No tienes notificaciones.</li>}
            {items.map(n => {
              const navegable =
                (n.tipo === 'SOLICITUD_VOLUNTARIO_PENDIENTE' && n.entidad === 'voluntario') ||
                (n.entidad === 'campana' && Boolean(n.id_entidad)) ||
                n.entidad === 'actividad' || n.entidad === 'participa';
              return (
                <li key={n.id_notificacion}>
                  <button
                    type="button"
                    onClick={() => void abrirNotificacion(n)}
                    aria-label={`${n.titulo}${n.leida ? '' : ', sin leer'}${navegable ? ', abrir destino' : ''}`}
                    className={`w-full rounded-xl px-3 py-2 text-left hover:bg-background ${n.leida ? 'opacity-70' : ''}`}
                  >
                    <p className="flex items-center gap-2 text-sm font-semibold text-text">
                      {!n.leida && <span className="h-2 w-2 shrink-0 rounded-full bg-primary" aria-hidden="true" />}
                      {n.titulo}
                    </p>
                    <p className="mt-0.5 text-xs text-text-muted">{n.mensaje}</p>
                    <p className="mt-0.5 text-[11px] text-text-muted">
                      {new Date(n.fecha_creacion).toLocaleString('es-BO')}
                      {navegable && <span className="ml-2 font-semibold text-primary">Abrir</span>}
                    </p>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
