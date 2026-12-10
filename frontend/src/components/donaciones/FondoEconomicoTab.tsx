import { useCallback, useEffect, useState } from 'react';
import donacionApi, { leerError } from '../../api/donacion.api';
import { formatoFechaHora, formatoNumero } from '../../utils/donacionFormat';
import type { FondoEconomicoResumen, TipoMovimientoFondo } from '../../types/donacion.types';
import { btnSecundario, tarjeta } from './estilos';

interface Props {
  refreshKey?: number;
}

type FiltroMovimiento = 'TODOS' | TipoMovimientoFondo;

const ETIQUETA_TIPO_MOV: Record<TipoMovimientoFondo, { etiqueta: string; clases: string; signo: '+' | '-' }> = {
  INGRESO: {
    etiqueta: 'Donación recibida',
    clases: 'border-success/30 bg-success-soft text-success',
    signo: '+',
  },
  EGRESO_PASAJE: {
    etiqueta: 'Pasaje / Recojo',
    clases: 'border-warning/35 bg-warning-soft text-warning',
    signo: '-',
  },
  EGRESO_BENEFICIARIO: {
    etiqueta: 'Entrega / Beneficiario',
    clases: 'border-primary/30 bg-primary-soft text-primary',
    signo: '-',
  },
};

const formatoMoneda = (monto: number, moneda: string): string =>
  `${formatoNumero(monto)} ${moneda === 'BOB' ? 'Bs' : moneda}`;

const FondoEconomicoTab = ({ refreshKey = 0 }: Props) => {
  const [datos, setDatos] = useState<FondoEconomicoResumen | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [filtro, setFiltro] = useState<FiltroMovimiento>('TODOS');

  const cargar = useCallback(async (silencioso = false) => {
    if (!silencioso) setCargando(true);
    setError('');
    try {
      setDatos(await donacionApi.fondoEconomico());
    } catch (e) {
      if (!silencioso) setError(leerError(e).mensaje);
    } finally {
      if (!silencioso) setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar, refreshKey]);

  // Actualización automática en tiempo real cada 10s
  useEffect(() => {
    const intervalo = window.setInterval(() => {
      if (document.visibilityState === 'visible') void cargar(true);
    }, 10_000);
    const alVolver = () => {
      if (document.visibilityState === 'visible') void cargar(true);
    };
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      window.clearInterval(intervalo);
      document.removeEventListener('visibilitychange', alVolver);
    };
  }, [cargar]);

  const movimientosFiltrados = (datos?.movimientos ?? []).filter(
    (m) => filtro === 'TODOS' || m.tipo === filtro
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-xl font-extrabold tracking-[-0.03em] text-text md:text-2xl">
            Fondo económico de la asociación
          </h2>
          <p className="mt-1 text-sm text-text-muted">
            Visible solo para Administración y Coordinación. Descuenta automáticamente los pasajes de recojo cubiertos por la asociación y el dinero asignado a beneficiarios.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2 text-xs font-semibold text-text-muted">
            <span className="h-2 w-2 rounded-full bg-success animate-pulse" aria-hidden="true" />
            Actualización automática
          </span>
          <button type="button" className={btnSecundario} onClick={() => void cargar()}>
            {cargando ? 'Actualizando…' : 'Actualizar'}
          </button>
        </div>
      </div>

      {error && (
        <div className={`${tarjeta} flex items-center justify-between gap-3 border-error/30 bg-error-soft px-4 py-3 text-sm text-error`}>
          <span>{error}</span>
          <button type="button" className={btnSecundario} onClick={() => void cargar()}>
            Reintentar
          </button>
        </div>
      )}

      {cargando && !datos ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={`${tarjeta} h-28 animate-pulse bg-surface-sunken`} />
          ))}
        </div>
      ) : datos ? (
        <>
          {/* Resumen por moneda */}
          <div className="space-y-5">
            {datos.resumen_monedas.map((m) => {
              const base = m.total_recibido > 0 ? m.total_recibido : 1;
              const pctDisp = Math.max(0, Math.min(100, (m.saldo_disponible / base) * 100));
              const pctBenef = Math.max(0, Math.min(100, (m.descontado_beneficiarios / base) * 100));
              const pctPasajes = Math.max(0, Math.min(100, (m.descontado_pasajes / base) * 100));

              return (
                <section key={m.moneda} className={`${tarjeta} p-5 space-y-4`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-primary-soft px-2.5 py-1 text-xs font-extrabold tracking-wider text-primary">
                        CAJA {m.moneda}
                      </span>
                      <span className="text-xs text-text-muted">
                        {m.cantidad_donaciones} {m.cantidad_donaciones === 1 ? 'donación económica' : 'donaciones económicas'}
                      </span>
                    </div>
                    {m.pendiente_confirmar > 0 && (
                      <span className="rounded-full border border-warning/35 bg-warning-soft px-3 py-1 text-xs font-semibold text-warning">
                        Pendiente de confirmar recepción: {formatoMoneda(m.pendiente_confirmar, m.moneda)}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {/* Saldo neto disponible */}
                    <div className="rounded-2xl border border-primary/35 bg-primary-soft/50 p-4">
                      <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-primary">
                        Saldo disponible actual
                      </p>
                      <p className="mt-1.5 font-display text-2xl font-extrabold tabular-nums text-text">
                        {formatoMoneda(m.saldo_disponible, m.moneda)}
                      </p>
                      <p className="mt-1 text-[11px] text-text-muted">
                        Disponible en caja tras descontar pasajes y beneficiarios
                      </p>
                    </div>

                    {/* Total donado recibido */}
                    <div className="rounded-2xl border border-border bg-surface-elevated p-4">
                      <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-success">
                        + Total donado recibido
                      </p>
                      <p className="mt-1.5 font-display text-2xl font-extrabold tabular-nums text-text">
                        {formatoMoneda(m.total_recibido, m.moneda)}
                      </p>
                      <p className="mt-1 text-[11px] text-text-muted">
                        Comprometido total: {formatoMoneda(m.total_donado, m.moneda)}
                      </p>
                    </div>

                    {/* Descontado en pasajes */}
                    <div className="rounded-2xl border border-border bg-surface-elevated p-4">
                      <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-warning">
                        − Descontado en pasajes
                      </p>
                      <p className="mt-1.5 font-display text-2xl font-extrabold tabular-nums text-text">
                        {formatoMoneda(m.descontado_pasajes, m.moneda)}
                      </p>
                      <p className="mt-1 text-[11px] text-text-muted">
                        {m.moneda === 'BOB'
                          ? `${m.cantidad_pasajes} recojo(s) cubierto(s) por la asociación`
                          : 'Los pasajes se descuentan del fondo en BOB'}
                      </p>
                    </div>

                    {/* Descontado a beneficiarios */}
                    <div className="rounded-2xl border border-border bg-surface-elevated p-4">
                      <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-text-muted">
                        − Asignado a beneficiarios
                      </p>
                      <p className="mt-1.5 font-display text-2xl font-extrabold tabular-nums text-text">
                        {formatoMoneda(m.descontado_beneficiarios, m.moneda)}
                      </p>
                      <p className="mt-1 text-[11px] text-text-muted">
                        {m.cantidad_beneficiarios} entrega(s) / asignación(es) activa(s)
                      </p>
                    </div>
                  </div>

                  {/* Barra visual de distribución del fondo */}
                  {m.total_recibido > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-surface-sunken">
                        <div
                          className="h-full bg-success transition-all"
                          style={{ width: `${pctDisp}%` }}
                          title={`Disponible: ${formatoMoneda(m.saldo_disponible, m.moneda)}`}
                        />
                        <div
                          className="h-full bg-primary transition-all"
                          style={{ width: `${pctBenef}%` }}
                          title={`Beneficiarios: ${formatoMoneda(m.descontado_beneficiarios, m.moneda)}`}
                        />
                        <div
                          className="h-full bg-warning transition-all"
                          style={{ width: `${pctPasajes}%` }}
                          title={`Pasajes: ${formatoMoneda(m.descontado_pasajes, m.moneda)}`}
                        />
                      </div>
                      <div className="flex flex-wrap gap-4 text-[11px] text-text-muted">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-full bg-success" />
                          Disponible ({pctDisp.toFixed(1)}%)
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-full bg-primary" />
                          Beneficiarios ({pctBenef.toFixed(1)}%)
                        </span>
                        {m.moneda === 'BOB' && (
                          <span className="inline-flex items-center gap-1.5">
                            <span className="h-2.5 w-2.5 rounded-full bg-warning" />
                            Pasajes de recojos ({pctPasajes.toFixed(1)}%)
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </section>
              );
            })}
          </div>

          {/* Historial de movimientos */}
          <section className={`${tarjeta} overflow-hidden`}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface px-5 py-4">
              <div>
                <h3 className="font-display text-base font-extrabold text-text">
                  Movimientos del fondo económico
                </h3>
                <p className="text-xs text-text-muted">
                  Registro automático de ingresos recibidos, descuentos por pasajes de voluntarios y dinero entregado a beneficiarios.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['TODOS', 'Todos'],
                    ['INGRESO', 'Ingresos'],
                    ['EGRESO_PASAJE', 'Pasajes'],
                    ['EGRESO_BENEFICIARIO', 'Beneficiarios'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setFiltro(id)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
                      filtro === id
                        ? 'bg-primary text-on-primary shadow-soft'
                        : 'border border-border bg-surface-elevated text-text-muted hover:text-text'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {movimientosFiltrados.length === 0 ? (
              <p className="px-6 py-10 text-center text-sm text-text-muted">
                No hay movimientos registrados para este filtro.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border bg-surface-elevated/70 text-[11px] font-bold uppercase tracking-[0.08em] text-text-muted">
                      <th className="px-5 py-3">Fecha</th>
                      <th className="px-3 py-3">Movimiento</th>
                      <th className="px-3 py-3">Donación</th>
                      <th className="px-3 py-3">Detalle / Persona</th>
                      <th className="px-5 py-3 text-right">Monto</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/80">
                    {movimientosFiltrados.map((mov) => {
                      const meta = ETIQUETA_TIPO_MOV[mov.tipo];
                      return (
                        <tr key={mov.id_movimiento} className="hover:bg-surface-elevated/40">
                          <td className="whitespace-nowrap px-5 py-3 text-xs tabular-nums text-text-muted">
                            {formatoFechaHora(mov.fecha)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-3">
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${meta.clases}`}
                            >
                              {meta.etiqueta}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 font-semibold tabular-nums text-text">
                            {mov.donacion_codigo}
                          </td>
                          <td className="px-3 py-3">
                            <p className="font-medium text-text">{mov.actor_nombre || '—'}</p>
                            <p className="text-xs text-text-muted">
                              {mov.concepto}
                              {mov.referencia ? ` · Ref: ${mov.referencia}` : ''}
                            </p>
                          </td>
                          <td
                            className={`whitespace-nowrap px-5 py-3 text-right font-extrabold tabular-nums ${
                              mov.tipo === 'INGRESO' ? 'text-success' : 'text-error'
                            }`}
                          >
                            {meta.signo} {formatoMoneda(mov.monto, mov.moneda)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
};

export default FondoEconomicoTab;
