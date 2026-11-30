import { useEffect, useState } from 'react';
import api from '../../api/client';
import { exportarReportePdf } from '../../utils/reportePdf';
import { reportesDisponibles, VALORES_INICIALES, type Campo, type Fila, type Opciones, type Perfil, type Reporte, type Seccion } from './filtros';

type Resultado = { titulo: string; reporte: string; desde: string; hasta: string; filtros: string[]; secciones: Seccion[] };
type Rango = { desde: string; hasta: string };

const SIN_OPCIONES: Opciones = { campanas: [], categorias: [], actividades: [], voluntarios: [], responsables: [] };
const fechaLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const RANGOS: Record<'mes' | 'anio' | 'todo', () => Rango> = {
  mes: () => { const h = new Date(); return { desde: fechaLocal(new Date(h.getFullYear(), h.getMonth(), 1)), hasta: fechaLocal(new Date(h.getFullYear(), h.getMonth() + 1, 0)) }; },
  anio: () => { const a = new Date().getFullYear(); return { desde: `${a}-01-01`, hasta: `${a}-12-31` }; },
  todo: () => ({ desde: '2000-01-01', hasta: '2099-12-31' }),
};
const rangoInicial = (r?: Reporte) => RANGOS[r?.rango ?? 'anio']();
const control = 'mt-1 w-full rounded-lg border border-border bg-background p-2';

const opcionesDe = (campo: Campo, opciones: Opciones): [string, string][] => [
  ...(campo.todos ? [['', campo.todos] as [string, string]] : []),
  ...(campo.valores ?? []),
  ...(campo.origen ? opciones[campo.origen].map((o) => [String(o.id), o.nombre] as [string, string]) : []),
];

function TablaResultados({ filas }: { filas: Fila[] }) {
  const columnas = Object.keys(filas[0]);
  return <div className="mt-3 max-h-[480px] overflow-auto rounded-xl border border-border"><table className="min-w-full text-left text-sm"><thead className="sticky top-0 bg-background"><tr>{columnas.map((k) => <th key={k} className="whitespace-nowrap px-3 py-2 font-bold text-text">{k.replace(/_/g, ' ')}</th>)}</tr></thead><tbody>{filas.map((f, i) => <tr key={i} className="border-t border-border">{columnas.map((k) => <td key={k} className="whitespace-nowrap px-3 py-2 text-text-muted">{String(f[k] ?? '—')}</td>)}</tr>)}</tbody></table></div>;
}

export default function PanelReportes({ perfil }: { perfil: Perfil }) {
  const disponibles = reportesDisponibles(perfil);
  const inicial = () => (perfil.esCoordinacion ? 'campanas' : (['voluntariado', 'solicitudes', 'donaciones'].find((id) => disponibles.some((r) => r.id === id && perfil.roles.includes(r.rolPropio!))) ?? 'donaciones'));
  const [tipo, setTipo] = useState(inicial);
  const reporte = disponibles.find((r) => r.id === tipo) ?? disponibles[0];
  const [vista, setVista] = useState('todo');
  const [rango, setRango] = useState<Rango>(() => rangoInicial(reporte));
  const [valores, setValores] = useState<Record<string, string>>(VALORES_INICIALES);
  const [opciones, setOpciones] = useState<Opciones>(SIN_OPCIONES);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/sprint6/reportes/opciones').then((r) => setOpciones({ ...SIN_OPCIONES, ...r.data })).catch((e) => setError(e.response?.data?.error || 'No se pudieron cargar las opciones de los filtros.'));
  }, []);

  if (!reporte) return <section className="rounded-2xl border border-border bg-surface p-5 shadow-sm"><p className="text-sm text-text-muted">Tu perfil no tiene reportes disponibles.</p></section>;

  const campos = reporte.campos.filter((c) => perfil.esCoordinacion || !c.soloCoordinacion);
  const consultas = reporte.consultas.filter((c) => perfil.esCoordinacion || !c.soloCoordinacion);
  const titulo = (r: Reporte) => (perfil.esCoordinacion ? r.titulo : r.tituloPropio ?? r.titulo);

  const limpiar = (r: Reporte) => { setVista('todo'); setValores(VALORES_INICIALES); setRango(rangoInicial(r)); setResultado(null); setError(''); };
  const cambiarTipo = (id: string) => { setTipo(id); const r = disponibles.find((x) => x.id === id); if (r) limpiar(r); };
  const cambiar = (id: string, valor: string) => setValores((v) => ({ ...v, [id]: valor }));

  const generar = async () => {
    setError(''); setResultado(null);
    if (!rango.desde || !rango.hasta || rango.desde > rango.hasta) { setError('Revisa las fechas: "Desde" no puede ser posterior a "Hasta".'); return; }
    const params: Record<string, string> = { reporte: reporte.id, vista, ...rango };
    const filtros: string[] = [];
    campos.forEach((c) => {
      const valor = (valores[c.id] ?? '').trim();
      if (!valor || valor === 'false') return;
      params[c.id] = valor;
      if (c.control === 'casilla') filtros.push(c.etiqueta);
      else filtros.push(`${c.etiqueta}: ${c.control === 'lista' ? opcionesDe(c, opciones).find(([v]) => v === valor)?.[1] ?? valor : valor}`);
    });
    setCargando(true);
    try {
      const r = await api.get('/sprint6/reportes/avanzado', { params });
      setResultado({ titulo: titulo(reporte), reporte: reporte.id, ...rango, filtros, secciones: r.data.secciones || [] });
    } catch (e: any) { setError(e.response?.data?.error || 'No se pudo generar el reporte.'); }
    finally { setCargando(false); }
  };

  const exportar = () => resultado && exportarReportePdf({ ...resultado, titulo: `Reporte: ${resultado.titulo}`, archivo: `reporte-${resultado.reporte}-${resultado.desde}-${resultado.hasta}.pdf` }).catch(() => setError('No se pudo generar el PDF.'));
  const hayDatos = Boolean(resultado?.secciones.some((s) => s.filas.length));

  return <section className="rounded-2xl border border-border bg-surface p-5 shadow-sm">
    <h2 className="text-xl font-bold text-text">Generar reportes</h2>
    <form onSubmit={(e) => { e.preventDefault(); void generar(); }}>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-semibold text-text">Tipo de reporte<select value={reporte.id} onChange={(e) => cambiarTipo(e.target.value)} className={control}>{disponibles.map((r) => <option key={r.id} value={r.id}>{titulo(r)}</option>)}</select></label>
        <label className="text-sm font-semibold text-text">¿Qué quieres ver?<select value={vista} onChange={(e) => setVista(e.target.value)} className={control}><option value="todo">Todo el reporte</option>{consultas.map((c) => <option key={c.id} value={c.id}>{c.titulo}</option>)}</select></label>
      </div>
      <fieldset className="mt-4">
        <legend className="text-xs font-bold uppercase tracking-wider text-text-muted">{reporte.etiquetaFechas ?? 'Período'}</legend>
        <div className="mt-2 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm font-semibold text-text">Desde<input type="date" value={rango.desde} onChange={(e) => setRango((r) => ({ ...r, desde: e.target.value }))} className={control} /></label>
          <label className="text-sm font-semibold text-text">Hasta<input type="date" value={rango.hasta} onChange={(e) => setRango((r) => ({ ...r, hasta: e.target.value }))} className={control} /></label>
          <div className="flex flex-wrap gap-2 lg:col-span-2">{([['mes', 'Este mes'], ['anio', 'Este año'], ['todo', 'Todo el historial']] as const).map(([id, texto]) => <button key={id} type="button" onClick={() => setRango(RANGOS[id]())} className="rounded-lg border border-border px-3 py-2 text-sm font-semibold text-text">{texto}</button>)}</div>
        </div>
      </fieldset>
      <fieldset className="mt-4">
        <legend className="text-xs font-bold uppercase tracking-wider text-text-muted">Filtros</legend>
        <div className="mt-2 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">{campos.map((c) => c.control === 'casilla'
          ? <label key={c.id} className="flex items-center gap-2 py-2 text-sm font-semibold text-text"><input type="checkbox" checked={valores[c.id] === 'true'} onChange={(e) => cambiar(c.id, e.target.checked ? 'true' : '')} />{c.etiqueta}</label>
          : <label key={c.id} className="text-sm font-semibold text-text">{c.etiqueta}{c.control === 'lista'
            ? <select value={valores[c.id] ?? ''} onChange={(e) => cambiar(c.id, e.target.value)} className={control}>{opcionesDe(c, opciones).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
            : <input value={valores[c.id] ?? ''} maxLength={100} placeholder={c.ayuda} onChange={(e) => cambiar(c.id, e.target.value)} className={control} />}</label>)}</div>
      </fieldset>
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="submit" disabled={cargando} className="rounded-lg bg-primary px-5 py-2.5 font-bold text-white disabled:opacity-50">{cargando ? 'Generando…' : 'Generar reporte'}</button>
        <button type="button" onClick={() => limpiar(reporte)} className="rounded-lg border border-border px-4 py-2.5 text-sm font-semibold text-text">Limpiar filtros</button>
        {resultado && <button type="button" onClick={() => void exportar()} disabled={!hayDatos} className="rounded-lg border border-border px-4 py-2.5 text-sm font-semibold text-text disabled:opacity-50">Exportar PDF</button>}
      </div>
    </form>
    {error && <div role="alert" className="mt-4 rounded-xl border border-error/30 bg-error-soft p-3 text-sm text-error">{error}</div>}
    {!resultado && !error && <p className="mt-4 text-sm text-text-muted">Selecciona los filtros y genera un reporte para visualizar los resultados.</p>}
    {resultado && <div className="mt-6 space-y-6 border-t border-border pt-5">
      <p className="text-sm text-text-muted">{resultado.titulo} del {resultado.desde} al {resultado.hasta}. {resultado.filtros.length ? `Filtros aplicados: ${resultado.filtros.join(' · ')}` : 'Sin filtros adicionales.'}</p>
      {resultado.secciones.map((s) => <div key={s.id}><h3 className="font-bold text-text">{s.titulo} <span className="font-normal text-text-muted">({s.filas.length})</span></h3>{s.nota && <p className="mt-1 text-xs text-text-muted">{s.nota}</p>}{s.filas.length ? <TablaResultados filas={s.filas} /> : <p className="mt-2 text-sm text-text-muted">Sin datos para los filtros seleccionados.</p>}</div>)}
    </div>}
  </section>;
}
