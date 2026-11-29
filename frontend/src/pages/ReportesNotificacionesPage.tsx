import { useCallback, useEffect, useMemo, useState } from 'react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import PanelReportes from '../components/reportes/PanelReportes';

type Destinatario = { id_usuario: number; nombre: string; apellido: string; correo: string; roles: string };
type Notificacion = { id_notificacion: number; asunto: string; estado: string; programada_para: string | null; creada_en: string; total_destinatarios: number };
const fechaLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const fechaHoraLocal = (d: Date) => `${fechaLocal(d)}T${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;

export default function ReportesNotificacionesPage() {
  const { usuario } = useAuth();
  const roles = useMemo(() => (usuario?.roles?.length ? usuario.roles : [usuario?.rol || '']).map(r => String(r).toLowerCase()), [usuario]);
  const esAdmin = roles.some(r => ['admin','administrador'].includes(r));
  const esCoordinacion = esAdmin || roles.includes('coordinador') || Boolean(usuario?.es_coordinador);
  const [error, setError] = useState('');
  const [destinatarios, setDestinatarios] = useState<Destinatario[]>([]);
  const [seleccionados, setSeleccionados] = useState<number[]>([]);
  const [asunto, setAsunto] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [programada, setProgramada] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [notificaciones, setNotificaciones] = useState<Notificacion[]>([]);
  const [aviso, setAviso] = useState('');

  const cargarNotificaciones = useCallback(async () => {
    try { const r = await api.get('/sprint6/notificaciones'); setNotificaciones(r.data); } catch { /* el formulario mostrará el error al operar */ }
  }, []);
  useEffect(() => {
    if (esCoordinacion) {
      api.get('/sprint6/destinatarios').then(r => setDestinatarios(r.data)).catch(e => setError(e.response?.data?.error || 'No se pudieron cargar los destinatarios.'));
      void cargarNotificaciones();
    }
  }, [esCoordinacion, cargarNotificaciones]);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault(); setError(''); setAviso(''); setEnviando(true);
    try {
      const r = await api.post('/sprint6/notificaciones', { asunto, mensaje, destinatarios: seleccionados, programadaPara: programada ? new Date(programada).toISOString() : null });
      setAviso(r.data.estado === 'PROGRAMADA' ? 'Notificación programada correctamente.' : 'Notificación registrada. El envío se está procesando.');
      setAsunto(''); setMensaje(''); setProgramada(''); setSeleccionados([]); await cargarNotificaciones();
    } catch (e: any) { setError(e.response?.data?.error || 'No se pudo registrar la notificación.'); }
    finally { setEnviando(false); }
  };
  const reintentar = async (id: number) => { try { await api.post(`/sprint6/notificaciones/${id}/reintentar`); setAviso('Se inició el reintento de envío.'); await cargarNotificaciones(); } catch (e: any) { setError(e.response?.data?.error || 'No se pudo reintentar.'); } };

  return <main className="mx-auto max-w-7xl space-y-8 p-4 md:p-8">
    <header><p className="text-xs font-bold uppercase tracking-[.18em] text-primary">Sprint 6</p><h1 className="mt-2 text-3xl font-extrabold text-text">Reportes y notificaciones</h1><p className="mt-2 max-w-3xl text-sm text-text-muted">Consulta información según tu perfil, exporta resultados y comunica novedades a destinatarios autorizados.</p></header>
    {error && <div role="alert" className="rounded-xl border border-error/30 bg-error-soft p-3 text-sm text-error">{error}</div>}
    {aviso && <div role="status" className="rounded-xl border border-success/30 bg-success-soft p-3 text-sm text-success">{aviso}</div>}
    <PanelReportes perfil={{ roles, esAdmin, esCoordinacion }} />
    {esCoordinacion && <>
      <section className="rounded-2xl border border-border bg-surface p-5 shadow-sm"><h2 className="text-xl font-bold text-text">Enviar o programar notificación</h2><p className="mt-1 text-sm text-text-muted">Los destinatarios se validan nuevamente en el servidor según tu rol.</p>
        <form onSubmit={e => void enviar(e)} className="mt-4 grid gap-4 lg:grid-cols-2">
          <label className="text-sm font-semibold text-text">Asunto<input required maxLength={180} value={asunto} onChange={e=>setAsunto(e.target.value)} className="mt-1 w-full rounded-lg border border-border bg-background p-2" /></label>
          <label className="text-sm font-semibold text-text">Fecha y hora de envío (opcional)<input type="datetime-local" value={programada} onChange={e=>setProgramada(e.target.value)} min={fechaHoraLocal(new Date(Date.now()+60000))} className="mt-1 w-full rounded-lg border border-border bg-background p-2" /></label>
          <label className="text-sm font-semibold text-text lg:col-span-2">Mensaje<textarea required rows={4} maxLength={10000} value={mensaje} onChange={e=>setMensaje(e.target.value)} className="mt-1 w-full rounded-lg border border-border bg-background p-2" /></label>
          <fieldset className="rounded-xl border border-border p-3 lg:col-span-2"><legend className="px-1 text-sm font-bold text-text">Destinatarios ({seleccionados.length} seleccionados)</legend><div className="max-h-52 space-y-2 overflow-auto">{destinatarios.map(d=><label key={d.id_usuario} className="flex items-center gap-2 text-sm text-text"><input type="checkbox" checked={seleccionados.includes(d.id_usuario)} onChange={e=>setSeleccionados(prev=>e.target.checked?[...prev,d.id_usuario]:prev.filter(x=>x!==d.id_usuario))} /><span>{d.nombre} {d.apellido}</span><span className="text-text-muted">({d.correo})</span></label>)}{!destinatarios.length && <p className="text-sm text-text-muted">No hay destinatarios disponibles.</p>}</div></fieldset>
          <div className="lg:col-span-2"><button type="submit" disabled={enviando || !seleccionados.length} className="rounded-lg bg-primary px-5 py-2.5 font-bold text-white disabled:opacity-50">{enviando ? 'Procesando…' : programada ? 'Programar envío' : 'Enviar notificación'}</button></div>
        </form>
      </section>
      <section className="rounded-2xl border border-border bg-surface p-5 shadow-sm"><div className="flex items-center justify-between"><h2 className="text-xl font-bold text-text">Historial de notificaciones</h2><button onClick={()=>void cargarNotificaciones()} className="text-sm font-semibold text-primary">Actualizar</button></div><div className="mt-3 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-border text-text-muted"><th className="py-2">Asunto</th><th>Estado</th><th>Destinatarios</th><th>Programada para</th><th>Acción</th></tr></thead><tbody>{notificaciones.map(n=><tr key={n.id_notificacion} className="border-b border-border"><td className="py-3 font-semibold text-text">{n.asunto}</td><td>{n.estado}</td><td>{n.total_destinatarios}</td><td>{n.programada_para ? new Date(n.programada_para).toLocaleString() : 'Inmediato'}</td><td>{n.estado !== 'ENVIADA' && <button onClick={()=>void reintentar(n.id_notificacion)} className="font-semibold text-primary">Reintentar</button>}</td></tr>)}</tbody></table>{!notificaciones.length && <p className="py-4 text-sm text-text-muted">Todavía no hay notificaciones registradas.</p>}</div></section>
    </>}
  </main>;
}
