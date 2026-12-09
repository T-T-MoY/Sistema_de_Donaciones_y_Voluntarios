import { useCallback, useEffect, useState } from 'react';
import donacionApi, { leerError } from '../../api/donacion.api';
import MapaRecojosLista from '../../components/donaciones/MapaRecojo';
import type {
  EstadoRecojo,
  FinanciadoPor,
  RecojoDetalle,
  TipoTransporteRecojo,
} from '../../types/donacion.types';
import {
  ETIQUETA_ESTADO_RECOJO,
  ETIQUETA_FINANCIADO,
  ETIQUETA_TAMANO_CARGA,
  ETIQUETA_TIPO,
  ETIQUETA_TRANSPORTE,
  formatoFecha,
} from '../../utils/donacionFormat';
import { TRANSPORTES_SIN_COSTO } from '../../utils/donacionValidaciones';
import { useToast } from '../../context/ToastContext';

const SIGUIENTE: Partial<Record<EstadoRecojo, EstadoRecojo>> = {
  PENDIENTE: 'EN_CAMINO',
  EN_CAMINO: 'RECOGIDA',
  RECOGIDA: 'ENTREGADA_ALMACEN',
};

const TARIFA_DEFAULT: Record<TipoTransporteRecojo, number> = {
  TRANSPORTE_PROPIO: 0,
  BICICLETA: 0,
  SCOOTER: 0,
  MINIBUS_CORTO: 3,
  MINIBUS_LARGO: 3.5,
  TRUFI: 3.5,
  TAXI: 15,
  CAMION: 50,
  OTRO: 3,
};

interface FormTransporte {
  tipo_transporte: TipoTransporteRecojo;
  costo_bob: string;
  financiado_por: FinanciadoPor;
  observaciones: string;
}

const formDesdeRecojo = (r: RecojoDetalle): FormTransporte => ({
  tipo_transporte: r.tipo_transporte,
  costo_bob: String(r.costo_transporte_bob ?? 0),
  financiado_por: r.financiado_por ?? 'NINGUNO',
  observaciones: r.observaciones ?? '',
});

export default function RecojosDisponiblesPage() {
  const [items, setItems] = useState<RecojoDetalle[]>([]);
  const [cargando, setCargando] = useState(true);
  const [procesando, setProcesando] = useState<number | null>(null);
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [forms, setForms] = useState<Record<number, FormTransporte>>({});
  const [error, setError] = useState('');
  const { exito, error: toastError } = useToast();

  const cargar = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      const lista = await donacionApi.listarRecojosMapa();
      setItems(lista);
      setForms((prev) => {
        const next = { ...prev };
        for (const r of lista) {
          next[r.id_donacion] = formDesdeRecojo(r);
        }
        return next;
      });
    } catch (e) {
      setError(leerError(e).mensaje);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const actualizarForm = (idDonacion: number, patch: Partial<FormTransporte>) => {
    setForms((prev) => ({
      ...prev,
      [idDonacion]: {
        ...(prev[idDonacion] ?? {
          tipo_transporte: 'TRANSPORTE_PROPIO',
          costo_bob: '0',
          financiado_por: 'NINGUNO',
          observaciones: '',
        }),
        ...patch,
      },
    }));
  };

  const cambiarTipoTransporte = (idDonacion: number, tipo: TipoTransporteRecojo) => {
    const sinCosto = TRANSPORTES_SIN_COSTO.includes(tipo);
    const actual = forms[idDonacion];
    actualizarForm(idDonacion, {
      tipo_transporte: tipo,
      costo_bob: sinCosto ? '0' : String(TARIFA_DEFAULT[tipo] ?? 3),
      financiado_por: sinCosto
        ? 'NINGUNO'
        : actual?.financiado_por && actual.financiado_por !== 'NINGUNO'
          ? actual.financiado_por
          : 'ASOCIACION',
    });
  };

  const actuar = async (r: RecojoDetalle, estado: EstadoRecojo) => {
    setProcesando(r.id_donacion);
    try {
      await donacionApi.actualizarRecojo(r.id_donacion, { estado_recojo: estado });
      exito(
        estado === 'PENDIENTE'
          ? 'Te sumaste al recojo. Ahora puedes registrar tu transporte y actualizar cada etapa.'
          : `Estado actualizado: ${ETIQUETA_ESTADO_RECOJO[estado]}`
      );
      await cargar();
    } catch (e) {
      toastError(leerError(e).mensaje);
    } finally {
      setProcesando(null);
    }
  };

  const guardarTransporte = async (r: RecojoDetalle) => {
    const f = forms[r.id_donacion] ?? formDesdeRecojo(r);
    const sinCosto = TRANSPORTES_SIN_COSTO.includes(f.tipo_transporte);
    const costoNum = sinCosto ? 0 : Number(f.costo_bob || 0);
    setProcesando(r.id_donacion);
    try {
      await donacionApi.actualizarRecojo(r.id_donacion, {
        estado_recojo: r.estado_recojo,
        tipo_transporte: f.tipo_transporte,
        costo_transporte_bob: costoNum,
        financiado_por: sinCosto || costoNum === 0 ? 'NINGUNO' : f.financiado_por,
        observaciones: f.observaciones.trim() || null,
      });
      exito('Transporte y pasajes guardados correctamente.');
      setEditandoId(null);
      await cargar();
    } catch (e) {
      toastError(leerError(e).mensaje);
    } finally {
      setProcesando(null);
    }
  };

  const soyAceptado = (r: RecojoDetalle) =>
    r.mi_participacion_estado === 'Confirmado' ||
    r.mi_participacion_estado === 'Inscrito' ||
    r.mi_participacion_estado === 'Asistio';

  const asignados = items.filter(
    (r) => (soyAceptado(r) || (r.voluntario_usuario_id !== null && r.mi_participacion_estado !== 'Pendiente' && r.mi_participacion_estado !== 'Rechazado')) && r.estado_recojo !== 'ENTREGADA_ALMACEN'
  );
  const pendientesAprobacion = items.filter(
    (r) => r.mi_participacion_estado === 'Pendiente' && r.estado_recojo !== 'ENTREGADA_ALMACEN'
  );
  const disponibles = items.filter(
    (r) =>
      r.estado_recojo === 'PENDIENTE' &&
      !soyAceptado(r) &&
      r.mi_participacion_estado !== 'Pendiente' &&
      (r.voluntarios_inscritos ?? 0) < (r.voluntarios_requeridos ?? 1)
  );
  const completados = items.filter((r) => r.estado_recojo === 'ENTREGADA_ALMACEN');

  const tarjeta = (r: RecojoDetalle, modo: 'disponible' | 'pendiente_aprobacion' | 'asignado' | 'completado') => {
    const f = forms[r.id_donacion] ?? formDesdeRecojo(r);
    const sinCosto = TRANSPORTES_SIN_COSTO.includes(f.tipo_transporte);
    const editando = editandoId === r.id_donacion;
    const sig = SIGUIENTE[r.estado_recojo];
    const faltan = Math.max(0, (r.voluntarios_requeridos ?? 1) - (r.voluntarios_inscritos ?? 0));

    return (
      <article key={r.id_recojo} className="rounded-2xl border border-border bg-surface p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-text">Donación {r.donacion_codigo || `#${r.id_donacion}`}</h3>
            <p className="text-xs text-text-muted">
              {r.descripcion_carga} · {r.tipo_donacion ? ETIQUETA_TIPO[r.tipo_donacion] : 'Donación'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-surface-elevated border border-border px-2.5 py-1 text-xs font-semibold text-text">
              Equipo: {r.voluntarios_inscritos ?? 0} / {r.voluntarios_requeridos ?? 1}
            </span>
            <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
              {ETIQUETA_ESTADO_RECOJO[r.estado_recojo]}
            </span>
          </div>
        </div>

        <div className="grid gap-2 text-xs text-text-muted sm:grid-cols-2 lg:grid-cols-3 rounded-xl border border-border bg-surface-elevated p-3">
          <p><b className="text-text">Dirección:</b> {r.direccion_recojo}</p>
          <p><b className="text-text">Donante:</b> {r.donante_nombre || 'No especificado'}</p>
          <p><b className="text-text">Destino:</b> {r.campana_nombre || 'Asociación / almacén'}</p>
          <p><b className="text-text">Fecha:</b> {formatoFecha(r.fecha_programada)}</p>
          <p><b className="text-text">Horario donante:</b> {r.hora_inicio} a {r.hora_fin}</p>
          <p><b className="text-text">Carga:</b> {ETIQUETA_TAMANO_CARGA[r.tamano_carga]}</p>
          <p><b className="text-text">Transporte registrado:</b> {ETIQUETA_TRANSPORTE[r.tipo_transporte]}</p>
          <p>
            <b className="text-text">Pasaje / flete:</b> {r.costo_transporte_bob.toFixed(2)} Bs · {ETIQUETA_FINANCIADO[r.financiado_por]}
          </p>
        </div>

        {r.latitud !== null && r.longitud !== null && (
          <div className="space-y-2">
            <MapaRecojosLista recojos={[r]} altura="200px" />
            <a
              className="inline-block text-xs font-semibold text-primary underline"
              target="_blank"
              rel="noreferrer"
              href={`https://www.google.com/maps?q=${r.latitud},${r.longitud}`}
            >
              Abrir punto de recojo en Google Maps →
            </a>
          </div>
        )}

        {modo === 'pendiente_aprobacion' && (
          <p className="rounded-xl border border-warning/40 bg-warning-soft p-3 text-xs font-semibold text-warning">
            ⏳ Tu solicitud para recoger esta donación está pendiente de aceptación por administración o coordinación.
          </p>
        )}

        {modo === 'disponible' && (
          <div className="space-y-2 border-t border-border pt-3">
            <p className="text-xs text-text-muted">
              Al aceptarlo, confirmas tu cupo y podrás registrar tu medio de transporte, pasajes y el avance en tiempo real.
            </p>
            <button
              type="button"
              disabled={procesando === r.id_donacion}
              onClick={() => void actuar(r, 'PENDIENTE')}
              className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {procesando === r.id_donacion ? 'Aceptando…' : 'Aceptar y sumarme'}
            </button>
          </div>
        )}

        {modo === 'asignado' && (
          <div className="space-y-3 border-t border-border pt-3">
            {sig === 'EN_CAMINO' && faltan > 0 && (
              <p role="status" className="rounded-xl border border-warning/40 bg-warning-soft p-3 text-xs font-semibold text-warning">
                ⏳ El recojo continúa pendiente hasta completar el equipo: faltan {faltan} voluntario(s) aceptado(s).
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {sig && (
                <button
                  type="button"
                  disabled={procesando === r.id_donacion || (sig === 'EN_CAMINO' && faltan > 0)}
                  onClick={() => void actuar(r, sig)}
                  className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {procesando === r.id_donacion
                    ? 'Actualizando…'
                    : sig === 'EN_CAMINO'
                      ? 'Estoy en camino'
                      : sig === 'RECOGIDA'
                        ? 'Confirmar donación recogida'
                        : 'Confirmar entrega en almacén'}
                </button>
              )}

              <button
                type="button"
                onClick={() => setEditandoId(editando ? null : r.id_donacion)}
                className="rounded-xl border border-primary/40 bg-primary-soft px-3.5 py-2 text-xs font-bold text-primary hover:bg-primary hover:text-white transition-colors"
              >
                {editando ? 'Cerrar transporte y pasajes' : '🚌 Registrar / editar transporte y pasajes'}
              </button>
            </div>

            {editando && (
              <div className="rounded-xl border border-primary/30 bg-surface-elevated p-4 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-primary">
                  Transporte y gastos de pasaje (registrado por el voluntario)
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-bold text-text-muted">Medio de transporte</label>
                    <select
                      value={f.tipo_transporte}
                      onChange={(e) => cambiarTipoTransporte(r.id_donacion, e.target.value as TipoTransporteRecojo)}
                      className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-xs text-text"
                    >
                      {(Object.keys(ETIQUETA_TRANSPORTE) as TipoTransporteRecojo[]).map((t) => (
                        <option key={t} value={t}>
                          {ETIQUETA_TRANSPORTE[t]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-text-muted">Gasto real (Bs)</label>
                    <div className="flex gap-1.5">
                      <input
                        type="number"
                        min={0}
                        step={0.5}
                        disabled={sinCosto}
                        value={f.costo_bob}
                        onChange={(e) => actualizarForm(r.id_donacion, { costo_bob: e.target.value })}
                        className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-xs text-text disabled:opacity-50"
                      />
                      {!sinCosto && (
                        <button
                          type="button"
                          title="Multiplicar por 2 (ida y vuelta)"
                          onClick={() => {
                            const n = Number(f.costo_bob) || TARIFA_DEFAULT[f.tipo_transporte] || 0;
                            actualizarForm(r.id_donacion, { costo_bob: (n * 2).toFixed(2) });
                          }}
                          className="shrink-0 rounded-xl border border-border bg-surface px-2.5 text-xs font-bold text-primary hover:bg-primary-soft"
                        >
                          ×2
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {!sinCosto && Number(f.costo_bob) > 0 && (
                  <div>
                    <label className="mb-1 block text-xs font-bold text-text-muted">¿Quién cubrió los pasajes / transporte?</label>
                    <select
                      value={f.financiado_por}
                      onChange={(e) => actualizarForm(r.id_donacion, { financiado_por: e.target.value as FinanciadoPor })}
                      className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-xs text-text sm:max-w-md"
                    >
                      <option value="ASOCIACION">La Asociación (descontar del fondo BOB)</option>
                      <option value="DONANTE">El Donante cubrió el pasaje / flete</option>
                    </select>
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs font-bold text-text-muted">Observaciones del traslado (opcional)</label>
                  <input
                    type="text"
                    maxLength={500}
                    value={f.observaciones}
                    onChange={(e) => actualizarForm(r.id_donacion, { observaciones: e.target.value })}
                    placeholder="Ej. Ida y vuelta en minibús, bulto entregado en almacén..."
                    className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-xs text-text"
                  />
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditandoId(null)}
                    className="rounded-xl border border-border px-3.5 py-1.5 text-xs font-semibold text-text-muted"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={procesando === r.id_donacion}
                    onClick={() => void guardarTransporte(r)}
                    className="rounded-xl bg-primary px-4 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                  >
                    {procesando === r.id_donacion ? 'Guardando…' : 'Guardar transporte y pasajes'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </article>
    );
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-text">Recojos de donaciones</h1>
          <p className="mt-1 text-sm text-text-muted">
            Solo el voluntario registra el transporte, el gasto en pasajes y el avance real (En camino → Recogida → Entregada en almacén). El administrador verá estos cambios en tiempo real.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void cargar()}
          className="rounded-xl border border-border bg-surface px-4 py-2 text-sm font-semibold text-text hover:bg-surface-elevated"
        >
          Actualizar lista
        </button>
      </header>

      {error && <p className="rounded-xl bg-error-soft p-3 text-sm text-error">{error}</p>}

      {cargando ? (
        <p className="text-sm text-text-muted">Cargando recojos…</p>
      ) : (
        <>
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-text">Mis recojos activos ({asignados.length})</h2>
            {asignados.length ? (
              asignados.map((r) => tarjeta(r, 'asignado'))
            ) : (
              <p className="rounded-xl border border-border p-4 text-sm text-text-muted">
                Todavía no tienes recojos activos asignados o aceptados.
              </p>
            )}
          </section>

          {pendientesAprobacion.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-lg font-bold text-text">Solicitudes pendientes de aceptación ({pendientesAprobacion.length})</h2>
              {pendientesAprobacion.map((r) => tarjeta(r, 'pendiente_aprobacion'))}
            </section>
          )}

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-text">Disponibles para aceptar ({disponibles.length})</h2>
            {disponibles.length ? (
              disponibles.map((r) => tarjeta(r, 'disponible'))
            ) : (
              <p className="rounded-xl border border-border p-4 text-sm text-text-muted">
                No hay recojos pendientes disponibles en este momento.
              </p>
            )}
          </section>

          {completados.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-lg font-bold text-text">Entregados a la asociación ({completados.length})</h2>
              {completados.map((r) => tarjeta(r, 'completado'))}
            </section>
          )}
        </>
      )}
    </div>
  );
}
