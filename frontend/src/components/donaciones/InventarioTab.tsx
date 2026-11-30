import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { donacionApi, leerError, type InventarioItem } from '../../api/donacion.api';
import type { EstanteAlmacen } from '../../types/donacion.types';
import { useToast } from '../../context/ToastContext';
import ModalBase from './ModalBase';
import { btnPrimario, btnSecundario, claseEtiqueta, claseInput } from './estilos';

const InventarioTab = () => {
  const { exito, error: toastError } = useToast();
  const [items, setItems] = useState<InventarioItem[]>([]);
  const [estantes, setEstantes] = useState<EstanteAlmacen[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  const [busqueda, setBusqueda] = useState('');
  const [filtroEstante, setFiltroEstante] = useState('');

  const [reubicando, setReubicando] = useState<InventarioItem | null>(null);
  const [estanteSel, setEstanteSel] = useState('');
  const [posicionSel, setPosicionSel] = useState('');
  const [guardandoUbic, setGuardandoUbic] = useState(false);

  const [modalEstante, setModalEstante] = useState(false);
  const [estCodigo, setEstCodigo] = useState('');
  const [estNombre, setEstNombre] = useState('');
  const [estPasillo, setEstPasillo] = useState('');
  const [estNivel, setEstNivel] = useState('');
  const [estTipo, setEstTipo] = useState<'ALIMENTO' | 'MATERIAL' | 'TODOS'>('TODOS');
  const [estCapacidad, setEstCapacidad] = useState('');
  const [guardandoEstante, setGuardandoEstante] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      const [inv, est] = await Promise.all([donacionApi.inventario(), donacionApi.estantes()]);
      setItems(inv);
      setEstantes(est);
    } catch {
      setError('No se pudo cargar el inventario ni los estantes. Verifica la conexión.');
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return items.filter((x) => {
      if (filtroEstante === 'SIN_ESTANTE' && x.id_estante !== null) return false;
      if (filtroEstante && filtroEstante !== 'SIN_ESTANTE' && String(x.id_estante ?? '') !== filtroEstante) return false;
      if (!q) return true;
      return (
        x.donacion_codigo.toLowerCase().includes(q) ||
        (x.nombre_item ?? '').toLowerCase().includes(q) ||
        x.ubicacion.toLowerCase().includes(q) ||
        (x.estante_codigo ?? '').toLowerCase().includes(q)
      );
    });
  }, [items, busqueda, filtroEstante]);

  const partidasDisponibles = items.filter((x) => x.cantidad_disponible > 0).length;

  const abrirReubicar = (item: InventarioItem) => {
    setReubicando(item);
    setEstanteSel(item.id_estante ? String(item.id_estante) : '');
    setPosicionSel(item.posicion_detalle ?? '');
  };

  const guardarUbicacion = async (e: FormEvent) => {
    e.preventDefault();
    if (!reubicando) return;
    setGuardandoUbic(true);
    try {
      await donacionApi.reubicarInventario(reubicando.id_inventario, {
        id_estante: estanteSel ? Number(estanteSel) : null,
        posicion_detalle: posicionSel.trim() || null,
      });
      exito('Ubicación del producto actualizada en el almacén.', 'Producto reubicado');
      setReubicando(null);
      void cargar();
    } catch (err) {
      toastError(leerError(err).mensaje, 'No se pudo reubicar');
    } finally {
      setGuardandoUbic(false);
    }
  };

  const guardarEstante = async (e: FormEvent) => {
    e.preventDefault();
    setGuardandoEstante(true);
    try {
      await donacionApi.crearEstante({
        codigo: estCodigo.trim().toUpperCase(),
        nombre: estNombre.trim(),
        pasillo: estPasillo.trim(),
        nivel: estNivel.trim(),
        tipo_permitido: estTipo,
        capacidad_ref: estCapacidad.trim() || undefined,
      });
      exito('Estante creado correctamente en el almacén.', 'Estante agregado');
      setModalEstante(false);
      setEstCodigo('');
      setEstNombre('');
      setEstPasillo('');
      setEstNivel('');
      setEstCapacidad('');
      void cargar();
    } catch (err) {
      toastError(leerError(err).mensaje, 'Error al crear estante');
    } finally {
      setGuardandoEstante(false);
    }
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-text-muted">Almacén de la asociación</p>
          <h2 className="font-display text-xl font-extrabold text-text">Inventario central · Estantes y ubicaciones</h2>
          <p className="mt-1 max-w-2xl text-sm text-text-muted">
            Encuentra rápidamente cada producto por su código de estante, pasillo, nivel y posición exacta.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setModalEstante(true)} className={btnPrimario}>
            + Nuevo estante
          </button>
          <button type="button" onClick={() => void cargar()} className={btnSecundario}>
            Actualizar
          </button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-border bg-surface p-4">
          <p className="text-xs text-text-muted">Partidas ingresadas</p>
          <p className="mt-1 text-2xl font-extrabold text-text">{items.length}</p>
        </div>
        <div className="rounded-2xl border border-border bg-surface p-4">
          <p className="text-xs text-text-muted">Partidas con saldo disponible</p>
          <p className="mt-1 text-2xl font-extrabold text-text">{partidasDisponibles.toLocaleString('es-BO')}</p>
        </div>
        <div className="rounded-2xl border border-border bg-surface p-4">
          <p className="text-xs text-text-muted">Estantes activos configurados</p>
          <p className="mt-1 text-2xl font-extrabold text-primary">{estantes.length}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-border bg-surface p-4 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <label className={claseEtiqueta}>Buscar producto, donación o estante</label>
          <input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Ej. Arroz, frazada, DON-2026, EST-A1..."
            className={claseInput}
          />
        </div>
        <div>
          <label className={claseEtiqueta}>Filtrar por estante</label>
          <select value={filtroEstante} onChange={(e) => setFiltroEstante(e.target.value)} className={claseInput}>
            <option value="">Todos los estantes</option>
            <option value="SIN_ESTANTE">Sin estante asignado</option>
            {estantes.map((e) => (
              <option key={e.id_estante} value={e.id_estante}>
                {e.codigo} · {e.pasillo} ({e.nombre})
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      )}

      <div className="overflow-x-auto rounded-2xl border border-border bg-surface">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead className="bg-surface-elevated text-xs uppercase tracking-wide text-text-muted">
            <tr>
              <th className="px-4 py-3">Donación</th>
              <th className="px-4 py-3">Artículo</th>
              <th className="px-4 py-3">Tipo</th>
              <th className="px-4 py-3">Disponible / Ingresado</th>
              <th className="px-4 py-3">Estante y Ubicación</th>
              <th className="px-4 py-3">Estado</th>
              <th className="px-4 py-3 text-right">Acción</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {!cargando &&
              filtrados.map((x) => (
                <tr key={x.id_inventario} className="hover:bg-surface-elevated/50">
                  <td className="px-4 py-3 font-semibold text-primary">{x.donacion_codigo}</td>
                  <td className="px-4 py-3 font-medium text-text">{x.nombre_item || 'Artículo sin nombre'}</td>
                  <td className="px-4 py-3 text-text-muted">{x.tipo_item === 'ALIMENTO' ? 'Alimento' : 'Material'}</td>
                  <td className="px-4 py-3 tabular-nums">
                    <span className="font-bold text-text">{x.cantidad_disponible} {x.unidad}</span>
                    <span className="text-xs text-text-muted"> / {x.cantidad_ingresada}</span>
                  </td>
                  <td className="px-4 py-3">
                    {x.estante_codigo ? (
                      <div>
                        <span className="inline-flex items-center gap-1 rounded-lg bg-primary-soft px-2 py-0.5 text-xs font-bold text-primary">
                          🗄️ {x.estante_codigo} · {x.estante_pasillo} · {x.estante_nivel}
                        </span>
                        <p className="mt-0.5 text-xs text-text-muted">
                          {x.estante_nombre}
                          {x.posicion_detalle ? ` — ${x.posicion_detalle}` : ''}
                        </p>
                      </div>
                    ) : (
                      <span className="text-xs text-text-muted">{x.ubicacion}</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-primary-soft px-2.5 py-1 text-xs font-semibold text-primary">
                      {x.estado}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button type="button" onClick={() => abrirReubicar(x)} className={btnSecundario}>
                      Reubicar
                    </button>
                  </td>
                </tr>
              ))}
            {!cargando && filtrados.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-text-muted">
                  No se encontraron productos en el inventario con esos filtros.
                </td>
              </tr>
            )}
            {cargando && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-text-muted">
                  Cargando inventario…
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <ModalBase
        isOpen={reubicando !== null}
        titulo={`Reubicar en almacén · ${reubicando?.nombre_item || reubicando?.donacion_codigo || ''}`}
        subtitulo="Asigna el estante y la posición exacta para localizar este producto."
        ancho="md"
        bloqueado={guardandoUbic}
        onClose={() => setReubicando(null)}
        pie={
          <>
            <button type="button" className={btnSecundario} onClick={() => setReubicando(null)} disabled={guardandoUbic}>
              Cancelar
            </button>
            <button type="submit" form="form-reubicar" className={btnPrimario} disabled={guardandoUbic}>
              {guardandoUbic ? 'Guardando…' : 'Guardar ubicación'}
            </button>
          </>
        }
      >
        <form id="form-reubicar" onSubmit={guardarUbicacion} className="space-y-4">
          <div>
            <label className={claseEtiqueta}>Estante</label>
            <select value={estanteSel} onChange={(e) => setEstanteSel(e.target.value)} className={claseInput}>
              <option value="">Almacén general (sin estante)</option>
              {estantes.map((e) => (
                <option key={e.id_estante} value={e.id_estante}>
                  {e.codigo} · {e.pasillo} · {e.nivel} — {e.nombre}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={claseEtiqueta}>Posición / Caja / Referencia (opcional)</label>
            <input
              type="text"
              maxLength={80}
              value={posicionSel}
              onChange={(e) => setPosicionSel(e.target.value)}
              placeholder="Ej. Fila 2, Caja azul"
              className={claseInput}
            />
          </div>
        </form>
      </ModalBase>

      <ModalBase
        isOpen={modalEstante}
        titulo="Crear nuevo estante de almacén"
        subtitulo="Define código, pasillo y nivel para organizar el inventario."
        ancho="md"
        bloqueado={guardandoEstante}
        onClose={() => setModalEstante(false)}
        pie={
          <>
            <button type="button" className={btnSecundario} onClick={() => setModalEstante(false)} disabled={guardandoEstante}>
              Cancelar
            </button>
            <button type="submit" form="form-nuevo-estante" className={btnPrimario} disabled={guardandoEstante}>
              {guardandoEstante ? 'Creando…' : 'Crear estante'}
            </button>
          </>
        }
      >
        <form id="form-nuevo-estante" onSubmit={guardarEstante} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className={claseEtiqueta}>Código *</label>
              <input required maxLength={20} value={estCodigo} onChange={(e) => setEstCodigo(e.target.value)} placeholder="Ej. EST-E1" className={claseInput} />
            </div>
            <div>
              <label className={claseEtiqueta}>Tipo permitido *</label>
              <select value={estTipo} onChange={(e) => setEstTipo(e.target.value as 'ALIMENTO' | 'MATERIAL' | 'TODOS')} className={claseInput}>
                <option value="TODOS">Todos (Alimento y Material)</option>
                <option value="ALIMENTO">Solo Alimentos</option>
                <option value="MATERIAL">Solo Materiales</option>
              </select>
            </div>
          </div>
          <div>
            <label className={claseEtiqueta}>Nombre descriptivo *</label>
            <input required maxLength={100} value={estNombre} onChange={(e) => setEstNombre(e.target.value)} placeholder="Ej. Medicamentos y botiquín" className={claseInput} />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className={claseEtiqueta}>Pasillo / Zona *</label>
              <input required maxLength={40} value={estPasillo} onChange={(e) => setEstPasillo(e.target.value)} placeholder="Ej. Pasillo E" className={claseInput} />
            </div>
            <div>
              <label className={claseEtiqueta}>Nivel *</label>
              <input required maxLength={30} value={estNivel} onChange={(e) => setEstNivel(e.target.value)} placeholder="Ej. Nivel 1" className={claseInput} />
            </div>
          </div>
          <div>
            <label className={claseEtiqueta}>Capacidad / Referencia (opcional)</label>
            <input maxLength={80} value={estCapacidad} onChange={(e) => setEstCapacidad(e.target.value)} placeholder="Ej. Cajas pequeñas y medianas" className={claseInput} />
          </div>
        </form>
      </ModalBase>
    </section>
  );
};

export default InventarioTab;
