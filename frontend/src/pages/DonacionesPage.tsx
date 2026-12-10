import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useSearchParams } from 'react-router-dom';
import DonacionesTab from '../components/donaciones/DonacionesTab';
import AsignacionesTab from '../components/donaciones/AsignacionesTab';
import ReportesTab from '../components/donaciones/ReportesTab';
import InventarioTab from '../components/donaciones/InventarioTab';
import EntregasTab from '../components/donaciones/EntregasTab';
import MapaRecojosLista from '../components/donaciones/MapaRecojo';
import RecepcionModal from '../components/donaciones/RecepcionModal';
import FondoEconomicoTab from '../components/donaciones/FondoEconomicoTab';
import donacionApi from '../api/donacion.api';
import {
  ETIQUETA_ESTADO_RECOJO,
  ETIQUETA_FINANCIADO,
  ETIQUETA_TAMANO_CARGA,
  ETIQUETA_TRANSPORTE,
  formatoNumero,
} from '../utils/donacionFormat';
import type { FondoEconomicoResumen, RecojoDetalle, RolDonaciones } from '../types/donacion.types';

type Pestana = 'donaciones' | 'fondo_economico' | 'mapa_recojos' | 'inventario' | 'reportes';

const DonacionesPage = () => {
  const { usuario } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const campanaIdDesdeUrl = searchParams.get('campanaId');
  const donacionMapaId = searchParams.get('donacionId') ? Number(searchParams.get('donacionId')) : null;
  const [campanaIdInicial, setCampanaIdInicial] = useState<number | undefined>(
    campanaIdDesdeUrl ? Number(campanaIdDesdeUrl) : undefined
  );

  const roles = (usuario?.roles?.length ? usuario.roles : [usuario?.rol || '']).map((r) => r.trim());
  const rolesLower = roles.map((r) => r.toLowerCase());
  const esAdmin = rolesLower.includes('administrador') || rolesLower.includes('admin');
  const esCoordinador = Boolean(usuario?.es_coordinador) || rolesLower.includes('coordinador');
  const puedeVerFondo = esAdmin || esCoordinador;
  const esVoluntario = rolesLower.includes('voluntario') || esCoordinador;
  const esBeneficiario = rolesLower.includes('beneficiario');

  const rol: RolDonaciones = esAdmin
    ? 'Administrador'
    : esVoluntario
      ? 'Voluntario'
      : esBeneficiario && !rolesLower.includes('donante')
        ? 'Beneficiario'
        : 'Donante';

  const pestanasDisponibles: { id: Pestana; etiqueta: string }[] = [
    { id: 'donaciones', etiqueta: 'Donaciones' },
    ...(puedeVerFondo ? [{ id: 'fondo_economico' as Pestana, etiqueta: 'Fondo económico' }] : []),
    ...(esAdmin || esVoluntario ? [{ id: 'mapa_recojos' as Pestana, etiqueta: 'Mapa de recojos' }] : []),
    ...(esAdmin ? [{ id: 'inventario' as Pestana, etiqueta: 'Inventario y asignaciones' }] : []),
    ...(esAdmin ? [{ id: 'reportes' as Pestana, etiqueta: 'Reportes' }] : []),
  ];

  const [pestana, setPestana] = useState<Pestana>(() => {
    const solicitada = searchParams.get('seccion') as Pestana | null;
    if (solicitada && pestanasDisponibles.some((p) => p.id === solicitada)) return solicitada;
    return 'donaciones';
  });

  const [recojos, setRecojos] = useState<RecojoDetalle[]>([]);
  const [cargandoRecojos, setCargandoRecojos] = useState(false);
  const [fondo, setFondo] = useState<FondoEconomicoResumen | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  // Reception modal state (Phase 3)
  const [abreRecepcion, setAbreRecepcion] = useState(false);
  const [recepcionDonacionId, setRecepcionDonacionId] = useState<number | null>(null);
  const [recepcionTipo, setRecepcionTipo] = useState<'ALIMENTO' | 'MATERIAL' | 'ECONOMICO'>('ECONOMICO');
  const [recepcionPendiente, setRecepcionPendiente] = useState(0);
  const [recepcionUnidad, setRecepcionUnidad] = useState<string | null>(null);

  const onConfirmRecepcion = useCallback((donacionId: number, tipo: 'ALIMENTO' | 'MATERIAL' | 'ECONOMICO', pendiente: number, unidad: string | null) => {
    setRecepcionDonacionId(donacionId);
    setRecepcionTipo(tipo);
    setRecepcionPendiente(pendiente);
    setRecepcionUnidad(unidad);
    setAbreRecepcion(true);
  }, []);

  const cargarFondo = useCallback(async () => {
    if (!puedeVerFondo) return;
    try {
      setFondo(await donacionApi.fondoEconomico());
    } catch {
      // Mantiene último valor si hay error temporal
    }
  }, [puedeVerFondo]);

  const notificarCambioFondo = useCallback(() => {
    setRefreshKey((k) => k + 1);
    void cargarFondo();
  }, [cargarFondo]);

  const cargarRecojos = useCallback(async () => {
    if (!esAdmin && !esVoluntario) return;
    setCargandoRecojos(true);
    try {
      setRecojos(await donacionApi.listarRecojosMapa());
    } catch {
      setRecojos([]);
    } finally {
      setCargandoRecojos(false);
    }
  }, [esAdmin, esVoluntario]);

  useEffect(() => {
    if (campanaIdDesdeUrl) setSearchParams({}, { replace: true });
  }, []);

  useEffect(() => {
    const solicitada = searchParams.get('seccion') as Pestana | null;
    if (solicitada && pestanasDisponibles.some((p) => p.id === solicitada)) {
      setPestana(solicitada);
    }
  }, [searchParams]);

  useEffect(() => {
    if (!puedeVerFondo) return;
    void cargarFondo();
    const intervalo = window.setInterval(() => {
      if (document.visibilityState === 'visible') void cargarFondo();
    }, 10_000);
    return () => window.clearInterval(intervalo);
  }, [puedeVerFondo, cargarFondo]);

  useEffect(() => {
    if (pestana !== 'mapa_recojos') return;
    void cargarRecojos();
    const intervalo = window.setInterval(() => {
      if (document.visibilityState === 'visible') void cargarRecojos();
    }, 12_000);
    return () => window.clearInterval(intervalo);
  }, [pestana, cargarRecojos]);

  return (
    <div className="mx-auto -mt-2 w-full max-w-7xl space-y-6 px-4 pb-6 pt-0 sm:px-6 md:-mt-4 md:pb-10">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-text-muted">Módulo</p>
          <h1 className="font-display text-2xl font-extrabold tracking-[-0.04em] text-text md:text-3xl">Gestión de donaciones</h1>
        </div>

        {puedeVerFondo && fondo && (
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-primary/25 bg-surface px-4 py-3 shadow-soft">
            {fondo.resumen_monedas.map((m) => (
              <div key={m.moneda} className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                <div>
                  <span className="block text-[10px] font-bold uppercase tracking-[0.12em] text-primary">
                    Fondo disponible ({m.moneda})
                  </span>
                  <span className="font-display text-lg font-extrabold tabular-nums text-text">
                    {formatoNumero(m.saldo_disponible)} {m.moneda === 'BOB' ? 'Bs' : m.moneda}
                  </span>
                </div>
                <div className="hidden h-7 w-px bg-border sm:block" />
                <div className="flex flex-wrap gap-3 text-[11px] tabular-nums text-text-muted">
                  <span>
                    Donado: <strong className="text-success">{formatoNumero(m.total_recibido)}</strong>
                  </span>
                  {m.moneda === 'BOB' && (
                    <span>
                      Pasajes: <strong className="text-warning">−{formatoNumero(m.descontado_pasajes)}</strong>
                    </span>
                  )}
                  <span>
                    Beneficiarios: <strong className="text-text">−{formatoNumero(m.descontado_beneficiarios)}</strong>
                  </span>
                </div>
              </div>
            ))}
            {pestana !== 'fondo_economico' && (
              <button
                type="button"
                onClick={() => setPestana('fondo_economico')}
                className="press ml-auto rounded-xl border border-primary/35 bg-primary-soft px-3 py-1.5 text-xs font-bold text-primary hover:bg-primary hover:text-on-primary transition-colors"
              >
                Ver movimientos
              </button>
            )}
          </div>
        )}
      </header>

      {pestanasDisponibles.length > 1 && (
        <div role="tablist" aria-label="Secciones de donaciones" className="flex gap-1 overflow-x-auto rounded-2xl border border-border bg-surface p-1">
          {pestanasDisponibles.map((p) => {
            const activa = pestana === p.id;
            return (
              <button
                key={p.id}
                role="tab"
                id={`tab-${p.id}`}
                aria-selected={activa}
                aria-controls={`panel-${p.id}`}
                type="button"
                onClick={() => setPestana(p.id)}
                className={`press flex-1 whitespace-nowrap rounded-xl px-4 py-2.5 text-[12px] font-bold uppercase tracking-[0.1em] transition-colors ${
                  activa ? 'bg-primary text-on-primary shadow-soft' : 'text-text-muted hover:bg-surface-elevated hover:text-text'
                }`}
              >
                {p.etiqueta}
              </button>
            );
          })}
        </div>
      )}

      <div role="tabpanel" id={`panel-${pestana}`}>
        {pestana === 'donaciones' && (
          <DonacionesTab
            rol={rol}
            campanaIdInicial={campanaIdInicial}
            onCampanaIdConsumido={() => setCampanaIdInicial(undefined)}
            onConfirmRecepcion={onConfirmRecepcion}
            onFondoCambio={notificarCambioFondo}
            refreshKey={refreshKey}
          />
        )}

        {puedeVerFondo && pestana === 'fondo_economico' && (
          <FondoEconomicoTab refreshKey={refreshKey} />
        )}

        {(esAdmin || esVoluntario) && pestana === 'mapa_recojos' && (
          <section className="space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-extrabold text-text">Mapa de recojos presenciales</h2>
                <p className="mt-1 text-sm text-text-muted">
                  Visualiza dónde recoger cada donación, el voluntario asignado, el tamaño de la carga y el medio de transporte.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void cargarRecojos()}
                className="press rounded-xl border border-border bg-surface px-4 py-2 text-xs font-bold uppercase tracking-[0.08em] text-text hover:bg-surface-elevated"
              >
                {cargandoRecojos ? 'Actualizando…' : 'Actualizar mapa'}
              </button>
            </div>

            <MapaRecojosLista recojos={recojos} altura="430px" donacionDestacadaId={donacionMapaId} />

            <div className="overflow-x-auto rounded-2xl border border-border bg-surface">
              <table className="w-full min-w-[780px] text-left text-sm">
                <thead className="bg-surface-elevated text-xs uppercase tracking-wide text-text-muted">
                  <tr>
                    <th className="px-4 py-3">Donación</th>
                    <th className="px-4 py-3">Dirección</th>
                    <th className="px-4 py-3">Carga y tamaño</th>
                    <th className="px-4 py-3">Voluntario</th>
                    <th className="px-4 py-3">Transporte y pasaje</th>
                    <th className="px-4 py-3">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {recojos.map((r) => (
                    <tr
                      key={r.id_recojo}
                      className={
                        r.id_donacion === donacionMapaId
                          ? 'bg-primary-soft/50 ring-1 ring-inset ring-primary/40'
                          : 'hover:bg-surface-elevated/40'
                      }
                    >
                      <td className="px-4 py-3 font-semibold text-primary">{r.donacion_codigo}</td>
                      <td className="px-4 py-3 text-text">{r.direccion_recojo}</td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-text">{r.descripcion_carga}</p>
                        <p className="text-xs text-text-muted">{ETIQUETA_TAMANO_CARGA[r.tamano_carga]}</p>
                      </td>
                      <td className="px-4 py-3 text-text-muted">{r.voluntario_nombre ?? 'Sin asignar'}</td>
                      <td className="px-4 py-3">
                        <p className="text-text">{ETIQUETA_TRANSPORTE[r.tipo_transporte]}</p>
                        <p className="text-xs text-text-muted">
                          {r.costo_transporte_bob.toFixed(2)} Bs · {ETIQUETA_FINANCIADO[r.financiado_por]}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-full bg-primary-soft px-2.5 py-1 text-xs font-semibold text-primary">
                          {ETIQUETA_ESTADO_RECOJO[r.estado_recojo]}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {!cargandoRecojos && recojos.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-text-muted">
                        Aún no hay recojos presenciales registrados.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {esAdmin && pestana === 'inventario' && (
          <div className="space-y-8">
            <InventarioTab />
            <div className="border-t border-border pt-7">
              <h2 className="mb-4 font-display text-xl font-extrabold text-text">Asignaciones registradas</h2>
              <AsignacionesTab />
            </div>
            <EntregasTab />
          </div>
        )}

        {esAdmin && pestana === 'reportes' && <ReportesTab />}
        {/* Recepcion Modal (Phase 3) - solo para admin/voluntario */}
        {abreRecepcion && (
          <RecepcionModal
            isOpen={abreRecepcion}
            donacionId={recepcionDonacionId!}
            tipo={recepcionTipo}
            pendiente={recepcionPendiente}
            unidad={recepcionUnidad}
            onClose={() => setAbreRecepcion(false)}
            onSuccess={() => {
              void cargarRecojos();
              notificarCambioFondo();
              setAbreRecepcion(false);
            }}
          />
        )}
      </div>
    </div>
  );
};

export default DonacionesPage;
