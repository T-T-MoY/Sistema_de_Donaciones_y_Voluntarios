import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';

interface Notificacion {
  id_notificacion: number;
  tipo: string;
  titulo: string;
  mensaje: string;
  leida: boolean;
  fecha_creacion: string;
  usuario_creador_nombre?: string | null;
}

export default function NotificacionesBell() {
  const { usuario, isAuthenticated } = useAuth();
  const usuarioId = usuario?.id || 0;

  const [notificaciones, setNotificaciones] = useState<Notificacion[]>([]);
  const [contador, setContador] = useState(0);

  useEffect(() => {
    // Cargar notificaciones no leídas del usuario autenticado
    if (isAuthenticated && usuarioId > 0) {
      // Usar la API client directa para obtener notificaciones
      // Los endpoints reales están en sprint6Routes GET /mis-notificaciones
      fetch('/api/mis-notificaciones', {
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
      })
        .then((res) => res.json())
        .then((data: any) => {
          setNotificaciones(data.notificaciones || []);
          setContador(data.no_leidas || 0);
        })
        .catch((err) => {
          console.error('Error al cargar notificaciones:', err);
          setNotificaciones([]);
          setContador(0);
        });
    }
  }, [isAuthenticated, usuarioId]);

  const marcarComoLeida = async (id: number) => {
    try {
      await fetch(`/api/mis-notificaciones/${id}/leer`, {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
      });
      // Actualizar estado local
      setNotificaciones(prev => prev.map(n => n.id_notificacion === id ? { ...n, leida: true } : n));
      setContador(prev => Math.max(0, prev - 1));
    } catch (err) {
      console.error('Error al marcar notificación como leída:', err);
    }
  };

  return (
    <div className="relative">
      <button
        aria-label="Notificaciones"
        className="rounded-full p-2 text-text-subtle hover:bg-surface-sunken focus:outline-none focus:ring-2 focus:ring-primary/20"
      >
        <span className="text-2xl">🔔</span>
        {contador > 0 && (
          <span className="absolute -top-1 -right-1 rounded-full bg-error text-xs text-white flex items-center justify-center w-3 h-3">
            {contador}
          </span>
        )}
      </button>

      <div
        id="notificaciones-panel"
        className="absolute right-0 mt-2 w-64 bg-white rounded-lg shadow-lg z-10 min-w"
        style={{ display: 'block' }}
      >
        <div className="p-4 border-b border-border">
          <h3 className="font-bold text-text text-sm">Notificaciones</h3>
          <button
            onClick={() => setNotificaciones([])}
            className="text-xs text-text-subtle float-right cursor-pointer"
            aria-label="Cerrar"
          >
            ✕
          </button>
        </div>

        {notificaciones.length === 0 ? (
          <div className="p-4 text-center text-text-subtle">
            No hay notificaciones nuevas
          </div>
        ) : (
          <div className="max-h-80 overflow-y-auto p-2">
            {notificaciones.map((notif: Notificacion) => (
              <div
                key={notif.id_notificacion}
                className="p-3 rounded border-b border-border last:border-0 hover:bg-surface-sunken/50 transition-colors"
              >
                <div className="flex justify-between items-start">
                  <span className="font-medium text-text">{notif.titulo}</span>
                  <span className="text-xs text-text-subtle capitalize">
                    {notif.leida ? 'Leída' : 'No leída'}
                  </span>
                </div>
                <p className="mt-1 text-xs text-text-subtle">{notif.mensaje}</p>
                <p className="text-xs text-text-subtle">
                  {notif.fecha_creacion ? new Date(notif.fecha_creacion).toLocaleDateString() : 'Fecha desconocida'}
                </p>
                <button
                  onClick={() => marcarComoLeida(notif.id_notificacion)}
                  className="text-xs text-primary mt-1"
                  style={{ float: 'right' }}
                >
                  Marcar como leída
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}