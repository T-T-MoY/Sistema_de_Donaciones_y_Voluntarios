import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';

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

const INTERVALO_MS = 20_000;

const iconoPorTipo = (tipo: string, entidad: string | null): string => {
  if (tipo.includes('BLOQUEO')) return '🚫';
  if (tipo.includes('DESBLOQUEO')) return '🔓';
  if (tipo.includes('ASISTENCIA') || tipo.includes('CALIFICACION')) return '⭐';
  if (tipo.includes('RECHAZAD')) return '❌';
  if (tipo.includes('ACEPTAD') || tipo.includes('APROBAD') || tipo.includes('CONFIRM')) return '✅';
  if (entidad === 'donacion' || tipo.includes('DONACION') || tipo.includes('RECOJO') || tipo.includes('ENTREGA')) return '💝';
  if (entidad === 'campana' || tipo.includes('CAMPANA')) return '📢';
  if (entidad === 'actividad' || entidad === 'participa' || tipo.includes('ACTIVIDAD')) return '🎯';
  if (entidad === 'solicitud_ayuda' || entidad === 'apoyo' || entidad === 'beneficiario') return '🤝';
  if (entidad === 'voluntario') return '🙋';
  return '🔔';
};

/** Campanita con notificaciones internas por rol y navegación contextual. */
export default function NotificacionesBell() {
  const navigate = useNavigate();
  const { usuario } = useAuth();
  const [abierto, setAbierto] = useState(false);
  const [soloNoLeidas, setSoloNoLeidas] = useState(false);
  const [items, setItems] = useState<Notificacion[]>([]);
  const [noLeidas, setNoLeidas] = useState(0);
  const contenedor = useRef<HTMLDivElement>(null);

  const rolesUsuario = [
    ...(usuario?.roles ?? []),
    usuario?.rol ?? '',
  ].map((r) => String(r).toLowerCase().trim());
  const esAdminOCoord =
    rolesUsuario.some((r) => ['admin', 'administrador', 'coordinador'].includes(r)) ||
    Boolean(usuario?.es_coordinador);

  const cargar = useCallback(async () => {
    try {
      const r = await api.get('/sprint6/mis-notificaciones', { params: { limite: 40 } });
      setItems(r.data.notificaciones || []);
      setNoLeidas(r.data.no_leidas || 0);
    } catch {
      /* Si la tabla aún no existe, mantener bandeja vacía sin romper header. */
    }
  }, []);

  useEffect(() => {
    void cargar();
    const t = setInterval(() => void cargar(), INTERVALO_MS);
    const alFoco = () => void cargar();
    window.addEventListener('focus', alFoco);
    return () => {
      clearInterval(t);
      window.removeEventListener('focus', alFoco);
    };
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
      setItems((prev) => prev.map((x) => (x.id_notificacion === n.id_notificacion ? { ...x, leida: true } : x)));
      setNoLeidas((c) => Math.max(0, c - 1));
    } catch {
      /* noop */
    }
  };

  const marcarTodas = async () => {
    try {
      await api.patch('/sprint6/mis-notificaciones/leer-todas');
      setItems((prev) => prev.map((x) => ({ ...x, leida: true })));
      setNoLeidas(0);
    } catch {
      /* noop */
    }
  };

  const rutaDestino = (n: Notificacion): string | null => {
    if (n.entidad === 'voluntario') {
      if (n.tipo === 'SOLICITUD_VOLUNTARIO_PENDIENTE') return '/voluntarios/solicitudes';
      if (n.tipo === 'VOLUNTARIO_BLOQUEADO_AUTO' || n.tipo === 'VOLUNTARIO_BAJA_ADMIN') return '/voluntarios/gestion';
      if (n.tipo.includes('BLOQUEO') || n.tipo.includes('DESBLOQUEO') || n.tipo.includes('VOLUNTARIADO')) {
        return '/campanas?seccion=actividades';
      }
      return esAdminOCoord ? '/voluntarios/solicitudes' : '/campanas';
    }
    if (n.entidad === 'campana' && n.id_entidad) {
      return `/sprint6/campanas/${n.id_entidad}`;
    }
    if (n.entidad === 'participa') {
      if (['SOLICITUD_ACTIVIDAD_PENDIENTE', 'NUEVA_INSCRIPCION_ACTIVIDAD'].includes(n.tipo) && esAdminOCoord) {
        return '/voluntarios/solicitudes';
      }
      if (['ASISTENCIA_ACREDITADA', 'INASISTENCIA_REGISTRADA'].includes(n.tipo)) {
        return '/campanas?seccion=mis-actividades';
      }
      return '/campanas?seccion=actividades';
    }
    if (n.entidad === 'actividad') {
      return '/campanas?seccion=actividades';
    }
    if (n.entidad === 'donacion') {
      return '/donaciones';
    }
    if (n.entidad === 'solicitud_ayuda' || n.entidad === 'apoyo' || n.entidad === 'beneficiario') {
      return '/beneficios';
    }
    return null;
  };

  const abrirNotificacion = async (n: Notificacion) => {
    await marcar(n);
    const destino = rutaDestino(n);
    if (destino) {
      setAbierto(false);
      navigate(destino);
    }
  };

  const visibles = soloNoLeidas ? items.filter((n) => !n.leida) : items;

  return (
    <div ref={contenedor} className="relative">
      <button
        type="button"
        onClick={() => {
          const prox = !abierto;
          setAbierto(prox);
          if (prox) void cargar();
        }}
        aria-label={`Notificaciones${noLeidas ? `, ${noLeidas} sin leer` : ''}`}
        aria-expanded={abierto}
        className="press relative grid h-10 w-10 place-items-center rounded-xl border border-border bg-surface text-text hover:border-accent/50 hover:bg-surface-elevated"
      >
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.7 21a2 2 0 0 1-3.4 0" />
        </svg>
        {noLeidas > 0 && (
          <span className="absolute -right-1 -top-1 min-w-[18px] rounded-full bg-error px-1 text-center text-[10px] font-bold leading-[18px] text-white shadow-xs">
            {noLeidas > 99 ? '99+' : noLeidas}
          </span>
        )}
      </button>

      {abierto && (
        <div className="absolute right-0 z-50 mt-2 w-88 max-w-[92vw] rounded-2xl border border-border bg-surface p-2 shadow-lift">
          <div className="flex items-center justify-between gap-2 px-2 py-1.5 border-b border-border/70">
            <div className="flex items-center gap-2">
              <p className="text-sm font-bold text-text">Notificaciones</p>
              {noLeidas > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-primary-soft text-primary">
                  {noLeidas} nuevas
                </span>
              )}
            </div>
            {noLeidas > 0 && (
              <button
                type="button"
                onClick={() => void marcarTodas()}
                className="text-[11px] font-semibold text-primary hover:underline"
              >
                Marcar todas leídas
              </button>
            )}
          </div>

          <div className="flex gap-1 px-2 py-1.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setSoloNoLeidas(false)}
              className={`px-2.5 py-1 rounded-lg ${!soloNoLeidas ? 'bg-primary-soft text-primary' : 'text-text-muted hover:text-text'}`}
            >
              Todas ({items.length})
            </button>
            <button
              type="button"
              onClick={() => setSoloNoLeidas(true)}
              className={`px-2.5 py-1 rounded-lg ${soloNoLeidas ? 'bg-primary-soft text-primary' : 'text-text-muted hover:text-text'}`}
            >
              Sin leer ({noLeidas})
            </button>
          </div>

          <ul className="max-h-96 overflow-auto divide-y divide-border/50">
            {visibles.length === 0 && (
              <li className="px-3 py-8 text-center text-xs text-text-muted">
                {soloNoLeidas ? 'No tienes notificaciones pendientes por leer.' : 'No tienes notificaciones aún.'}
              </li>
            )}
            {visibles.map((n) => {
              const destino = rutaDestino(n);
              const icono = iconoPorTipo(n.tipo, n.entidad);
              return (
                <li key={n.id_notificacion}>
                  <button
                    type="button"
                    onClick={() => void abrirNotificacion(n)}
                    aria-label={`${n.titulo}${n.leida ? '' : ', sin leer'}${destino ? ', abrir destino' : ''}`}
                    className={`w-full rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-surface-sunken/70 ${
                      n.leida ? 'opacity-70' : 'bg-primary-soft/15'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <span className="text-base leading-none mt-0.5 shrink-0" aria-hidden="true">
                        {icono}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-1.5 text-xs font-bold text-text">
                          {!n.leida && <span className="h-2 w-2 shrink-0 rounded-full bg-primary" aria-hidden="true" />}
                          <span className="truncate">{n.titulo}</span>
                        </p>
                        <p className="mt-0.5 text-xs text-text-muted leading-snug">{n.mensaje}</p>
                        <div className="mt-1 flex items-center justify-between text-[10.5px] text-text-subtle">
                          <span>{new Date(n.fecha_creacion).toLocaleString('es-BO')}</span>
                          {destino && <span className="font-bold text-primary">Ver →</span>}
                        </div>
                      </div>
                    </div>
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
