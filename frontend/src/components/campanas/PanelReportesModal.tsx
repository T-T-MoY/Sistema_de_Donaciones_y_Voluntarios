import { useState } from 'react';
import { createPortal } from 'react-dom';
import type { ReporteCampana, ReporteActividad } from '../../types/campana.types';
import { FotoActividadBlob } from './FotosActividad';

// ============================================================================
// MODAL DE REPORTE DE CAMPAÑA
// ============================================================================

interface PropsCampana {
  reporte: ReporteCampana | null;
  cargando: boolean;
  onClose: () => void;
}

type TabCampana = 'general' | 'finanzas' | 'bienes' | 'ayudas' | 'actividades';

export function PanelReporteCampanaModal({ reporte, cargando, onClose }: PropsCampana) {
  const [tabActiva, setTabActiva] = useState<TabCampana>('general');

  if (!cargando && !reporte) return null;

  const totalBienes = reporte?.bienes_donados?.totales?.total_bienes ?? 0;
  const totalSolicitudes = reporte?.solicitudes_ayuda?.total_solicitudes ?? 0;
  const totalActividades = reporte?.actividades?.total ?? 0;

  return createPortal(
    <div className="fixed inset-0 z-50 bg-neutral-950/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto print:bg-white print:p-0 print:static">
      <div className="bg-surface dark:bg-surface rounded-2xl border border-border shadow-lift w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden my-auto print:max-h-none print:shadow-none print:border-none print:w-full">
        {/* Header */}
        <div className="px-6 py-4 border-b border-border flex items-center justify-between bg-surface-sunken/60 print:bg-white">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-primary">
                Reporte Integral de Impacto y Rendición
              </span>
              {reporte?.campana?.estado && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase border ${
                    reporte.campana.estado === 'Finalizada'
                      ? 'bg-success-soft text-success border-success/30'
                      : reporte.campana.estado === 'Activa'
                      ? 'bg-primary-soft text-primary border-primary/30'
                      : 'bg-surface-elevated text-text border-border'
                  }`}
                >
                  {reporte.campana.estado}
                </span>
              )}
            </div>
            <h3 className="text-lg sm:text-xl font-bold text-text mt-0.5">
              {cargando ? 'Cargando reporte...' : reporte?.campana.nombre}
            </h3>
            {!cargando && reporte && (
              <p className="text-xs text-text-muted mt-0.5">
                📅 Período: {reporte.campana.fecha_inicio}{' '}
                {reporte.campana.fecha_fin ? `al ${reporte.campana.fecha_fin}` : '(en desarrollo)'}
                {reporte.campana.administrador_nombre && ` • Responsable: ${reporte.campana.administrador_nombre}`}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2 print:hidden">
            {!cargando && reporte && (
              <button
                onClick={() => window.print()}
                className="press px-3 py-1.5 rounded-lg text-xs font-semibold border border-border bg-surface-elevated hover:bg-surface-inset/70 text-text flex items-center gap-1.5 shadow-sm"
              >
                <span>🖨️</span>
                <span>Imprimir / PDF</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="press p-2 rounded-lg text-text-subtle hover:text-text hover:bg-surface-elevated"
              aria-label="Cerrar"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Navigation Tabs - Hidden on print */}
        {!cargando && reporte && (
          <div className="flex border-b border-border px-6 gap-2 overflow-x-auto print:hidden bg-surface-sunken/40 scrollbar-thin">
            <button
              onClick={() => setTabActiva('general')}
              className={`py-3 px-3.5 text-xs font-bold border-b-2 whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                tabActiva === 'general'
                  ? 'border-primary text-primary bg-surface/50'
                  : 'border-transparent text-text-muted hover:text-text hover:border-border'
              }`}
            >
              <span>📊</span>
              <span>Resumen General</span>
            </button>
            <button
              onClick={() => setTabActiva('finanzas')}
              className={`py-3 px-3.5 text-xs font-bold border-b-2 whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                tabActiva === 'finanzas'
                  ? 'border-primary text-primary bg-surface/50'
                  : 'border-transparent text-text-muted hover:text-text hover:border-border'
              }`}
            >
              <span>💰</span>
              <span>Recaudación & Métodos</span>
            </button>
            <button
              onClick={() => setTabActiva('bienes')}
              className={`py-3 px-3.5 text-xs font-bold border-b-2 whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                tabActiva === 'bienes'
                  ? 'border-primary text-primary bg-surface/50'
                  : 'border-transparent text-text-muted hover:text-text hover:border-border'
              }`}
            >
              <span>📦</span>
              <span>Bienes & Víveres</span>
              {totalBienes > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-primary-soft text-primary font-bold">
                  {totalBienes}
                </span>
              )}
            </button>
            <button
              onClick={() => setTabActiva('ayudas')}
              className={`py-3 px-3.5 text-xs font-bold border-b-2 whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                tabActiva === 'ayudas'
                  ? 'border-primary text-primary bg-surface/50'
                  : 'border-transparent text-text-muted hover:text-text hover:border-border'
              }`}
            >
              <span>🤝</span>
              <span>Solicitudes Atendidas</span>
              {totalSolicitudes > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-success-soft text-success font-bold">
                  {totalSolicitudes}
                </span>
              )}
            </button>
            <button
              onClick={() => setTabActiva('actividades')}
              className={`py-3 px-3.5 text-xs font-bold border-b-2 whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                tabActiva === 'actividades'
                  ? 'border-primary text-primary bg-surface/50'
                  : 'border-transparent text-text-muted hover:text-text hover:border-border'
              }`}
            >
              <span>🎯</span>
              <span>Actividades & Voluntariado</span>
              {totalActividades > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-surface-elevated text-text font-bold border border-border">
                  {totalActividades}
                </span>
              )}
            </button>
          </div>
        )}

        {/* Body Content */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {cargando ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3">
              <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary" />
              <p className="text-sm text-text-muted">Consolidando estadísticas y donaciones...</p>
            </div>
          ) : reporte ? (
            <>
              {/* TAB 1: RESUMEN GENERAL */}
              <div className={tabActiva === 'general' ? 'space-y-6' : 'hidden print:block space-y-6'}>
                {reporte.campana.descripcion && (
                  <p className="text-sm text-text-muted leading-relaxed bg-surface-sunken/40 p-4 rounded-xl border border-border">
                    {reporte.campana.descripcion}
                  </p>
                )}

                {/* 4 KPIs de Alto Nivel */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="p-4 rounded-xl bg-surface-sunken/50 border border-border">
                    <p className="text-[11px] font-bold uppercase text-text-subtle">Recaudación Total</p>
                    <p className="text-2xl font-extrabold text-primary mt-1 tabular-nums">
                      Bs. {reporte.recaudacion.total_recaudado.toLocaleString()}
                    </p>
                    {reporte.recaudacion.meta > 0 ? (
                      <div className="mt-2">
                        <div className="flex justify-between text-[11px] text-text-muted mb-1">
                          <span>Meta: Bs. {reporte.recaudacion.meta.toLocaleString()}</span>
                          <span className="font-bold">{reporte.recaudacion.porcentaje_cumplimiento}%</span>
                        </div>
                        <div className="w-full h-2 bg-surface-inset rounded-full overflow-hidden">
                          <div
                            className="h-full bg-primary rounded-full transition-all"
                            style={{ width: `${Math.min(reporte.recaudacion.porcentaje_cumplimiento, 100)}%` }}
                          />
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-text-muted mt-1">{reporte.recaudacion.total_donaciones} donaciones</p>
                    )}
                  </div>

                  <div className="p-4 rounded-xl bg-surface-sunken/50 border border-border">
                    <p className="text-[11px] font-bold uppercase text-text-subtle">Bienes y Alimentos</p>
                    <p className="text-2xl font-extrabold text-text mt-1 tabular-nums">
                      {reporte.bienes_donados?.totales?.total_bienes ?? 0} registros
                    </p>
                    <p className="text-xs text-text-muted mt-1">
                      {reporte.bienes_donados?.totales?.total_alimentos_items ?? 0} u/kg víveres • {reporte.bienes_donados?.totales?.total_materiales_items ?? 0} u materiales
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-surface-sunken/50 border border-border">
                    <p className="text-[11px] font-bold uppercase text-text-subtle">Ayuda Comunitaria</p>
                    <p className="text-2xl font-extrabold text-success mt-1 tabular-nums">
                      {reporte.solicitudes_ayuda?.total_solicitudes ?? 0}
                    </p>
                    <p className="text-xs text-text-muted mt-1">
                      {reporte.solicitudes_ayuda?.total_beneficiarios ?? 0} beneficiarios asistidos
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-surface-sunken/50 border border-border">
                    <p className="text-[11px] font-bold uppercase text-text-subtle">Voluntariado e Impacto</p>
                    <p className="text-2xl font-extrabold text-text mt-1 tabular-nums">
                      {reporte.voluntariado.total_horas_acreditadas} hrs
                    </p>
                    <p className="text-xs text-text-muted mt-1">
                      {reporte.voluntariado.total_asistencias} asistencias ({reporte.voluntariado.tasa_asistencia_porcentaje}%)
                      {reporte.voluntariado.calificacion_promedio > 0 && ` • ⭐ ${reporte.voluntariado.calificacion_promedio}`}
                    </p>
                  </div>
                </div>

                {/* Resumen de donaciones por modalidad */}
                {reporte.recaudacion.desglose_por_tipo.length > 0 && (
                  <div>
                    <h4 className="text-sm font-bold text-text mb-3">Distribución de Aportes por Tipo</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {reporte.recaudacion.desglose_por_tipo.map((d) => (
                        <div key={d.tipo} className="p-3.5 rounded-xl border border-border bg-surface-elevated/40 flex items-center justify-between">
                          <div>
                            <span className="text-xs font-bold text-text uppercase">
                              {d.tipo === 'ALIMENTO' ? '🥫 Alimentos' : d.tipo === 'MATERIAL' ? '📦 Materiales' : '💵 Económico'}
                            </span>
                            <p className="text-[11px] text-text-muted">{d.cantidad} registros</p>
                          </div>
                          <span className="text-sm font-bold text-primary tabular-nums">
                            {d.tipo === 'ECONOMICO' ? `Bs. ${d.total.toLocaleString()}` : `${d.total} u/kg`}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* TAB 2: RECAUDACIÓN Y MÉTODOS */}
              <div className={tabActiva === 'finanzas' ? 'space-y-6' : 'hidden print:block space-y-6'}>
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-text">Desglose Financiero por Método de Pago</h4>
                  <span className="text-xs text-text-muted">
                    Total Recaudado: <strong className="text-primary font-bold">Bs. {reporte.recaudacion.total_recaudado.toLocaleString()}</strong>
                  </span>
                </div>

                {/* Desglose por método de pago */}
                {reporte.recaudacion.desglose_por_metodo && reporte.recaudacion.desglose_por_metodo.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {reporte.recaudacion.desglose_por_metodo.map((m) => (
                      <div key={m.metodo_pago} className="p-3.5 rounded-xl border border-border bg-surface-elevated/30">
                        <span className="text-xs font-bold text-text-muted uppercase">
                          {m.metodo_pago === 'QR' ? '📱 QR Simple' : m.metodo_pago === 'TRANSFERENCIA' ? '🏦 Transferencia' : m.metodo_pago === 'DEPOSITO' ? '📑 Depósito' : '💵 Efectivo'}
                        </span>
                        <p className="text-lg font-bold text-text mt-1 tabular-nums">
                          Bs. {m.total.toLocaleString()}
                        </p>
                        <p className="text-[11px] text-text-muted">{m.cantidad} transacciones</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-text-muted italic bg-surface-sunken/40 p-4 rounded-xl text-center">
                    No se registran pagos electrónicos o detallados en esta campaña.
                  </p>
                )}

                {/* Tabla de Donaciones Económicas */}
                <div>
                  <h4 className="text-sm font-bold text-text mb-3">Detalle de Aportes Monetarios Recibidos</h4>
                  {reporte.recaudacion.ultimas_donaciones.length === 0 ? (
                    <p className="text-xs text-text-muted italic bg-surface-sunken/40 p-4 rounded-xl text-center">
                      No hay donaciones monetarias registradas aún.
                    </p>
                  ) : (
                    <div className="overflow-x-auto border border-border rounded-xl">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-surface-sunken text-text-subtle uppercase font-bold">
                          <tr>
                            <th className="px-4 py-2.5">Código</th>
                            <th className="px-4 py-2.5">Donante</th>
                            <th className="px-4 py-2.5">Método / Ref.</th>
                            <th className="px-4 py-2.5">Fecha</th>
                            <th className="px-4 py-2.5 text-right">Monto</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {reporte.recaudacion.ultimas_donaciones.map((don) => (
                            <tr key={don.id_donacion} className="hover:bg-surface-sunken/30">
                              <td className="px-4 py-2.5 font-mono text-text-muted">{don.codigo}</td>
                              <td className="px-4 py-2.5 font-medium text-text">{don.donante_nombre}</td>
                              <td className="px-4 py-2.5 text-text-muted">
                                <span className="font-semibold text-text">{don.metodo_pago || 'EFECTIVO'}</span>
                                {don.referencia_pago && (
                                  <span className="block text-[10px] text-text-subtle font-mono truncate max-w-[150px]">
                                    Ref: {don.referencia_pago}
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-2.5 text-text-muted tabular-nums">
                                {don.fecha_donacion.split('T')[0]}
                              </td>
                              <td className="px-4 py-2.5 text-right font-bold text-primary tabular-nums">
                                {don.moneda || 'BOB'} {don.monto_o_cantidad.toLocaleString()}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>

              {/* TAB 3: BIENES & VÍVERES */}
              <div className={tabActiva === 'bienes' ? 'space-y-6' : 'hidden print:block space-y-6'}>
                {/* Resumen de Categorías de Bienes */}
                {reporte.bienes_donados?.totales?.categorias_principales && reporte.bienes_donados.totales.categorias_principales.length > 0 && (
                  <div>
                    <h4 className="text-sm font-bold text-text mb-3">Categorías de Bienes Acopiados</h4>
                    <div className="flex flex-wrap gap-2">
                      {reporte.bienes_donados.totales.categorias_principales.map((c) => (
                        <span
                          key={`${c.tipo}-${c.categoria}`}
                          className="px-3 py-1 rounded-lg text-xs border border-border bg-surface-elevated text-text font-medium flex items-center gap-2"
                        >
                          <span className="text-text-muted">{c.tipo === 'ALIMENTO' ? '🥫' : '📦'}</span>
                          <span className="font-bold">{c.categoria}</span>
                          <span className="text-primary font-bold tabular-nums">({c.cantidad})</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Tabla de Alimentos */}
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="text-sm font-bold text-text flex items-center gap-2">
                      <span>🥫</span>
                      <span>Alimentos y Víveres Recibidos ({reporte.bienes_donados?.alimentos?.length ?? 0})</span>
                    </h4>
                  </div>
                  {!reporte.bienes_donados?.alimentos || reporte.bienes_donados.alimentos.length === 0 ? (
                    <p className="text-xs text-text-muted italic bg-surface-sunken/40 p-4 rounded-xl text-center">
                      No hay donaciones de alimentos registradas en esta campaña.
                    </p>
                  ) : (
                    <div className="overflow-x-auto border border-border rounded-xl">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-surface-sunken text-text-subtle uppercase font-bold">
                          <tr>
                            <th className="px-4 py-2.5">Producto</th>
                            <th className="px-4 py-2.5">Categoría</th>
                            <th className="px-4 py-2.5 text-center">Cantidad</th>
                            <th className="px-4 py-2.5">Vencimiento</th>
                            <th className="px-4 py-2.5">Donante</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {reporte.bienes_donados.alimentos.map((a, idx) => (
                            <tr key={`${a.id_donacion}-${idx}`} className="hover:bg-surface-sunken/30">
                              <td className="px-4 py-2.5 font-bold text-text">{a.producto}</td>
                              <td className="px-4 py-2.5 text-text-muted">
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-surface-elevated border border-border">
                                  {a.categoria}
                                </span>
                              </td>
                              <td className="px-4 py-2.5 text-center font-bold text-text tabular-nums">
                                {a.cantidad} {a.unidad}
                              </td>
                              <td className="px-4 py-2.5 text-text-muted tabular-nums">
                                {a.fecha_vencimiento ? a.fecha_vencimiento : 'No especificado'}
                              </td>
                              <td className="px-4 py-2.5 text-text-muted">{a.donante_nombre}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Tabla de Materiales */}
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="text-sm font-bold text-text flex items-center gap-2">
                      <span>📦</span>
                      <span>Materiales, Ropa y Suministros ({reporte.bienes_donados?.materiales?.length ?? 0})</span>
                    </h4>
                  </div>
                  {!reporte.bienes_donados?.materiales || reporte.bienes_donados.materiales.length === 0 ? (
                    <p className="text-xs text-text-muted italic bg-surface-sunken/40 p-4 rounded-xl text-center">
                      No hay donaciones de materiales registradas en esta campaña.
                    </p>
                  ) : (
                    <div className="overflow-x-auto border border-border rounded-xl">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-surface-sunken text-text-subtle uppercase font-bold">
                          <tr>
                            <th className="px-4 py-2.5">Material / Artículo</th>
                            <th className="px-4 py-2.5">Categoría</th>
                            <th className="px-4 py-2.5 text-center">Cantidad</th>
                            <th className="px-4 py-2.5">Estado</th>
                            <th className="px-4 py-2.5">Donante</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {reporte.bienes_donados.materiales.map((m, idx) => (
                            <tr key={`${m.id_donacion}-${idx}`} className="hover:bg-surface-sunken/30">
                              <td className="px-4 py-2.5 font-bold text-text">{m.material}</td>
                              <td className="px-4 py-2.5 text-text-muted">
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-surface-elevated border border-border">
                                  {m.categoria}
                                </span>
                              </td>
                              <td className="px-4 py-2.5 text-center font-bold text-text tabular-nums">
                                {m.cantidad} {m.unidad}
                              </td>
                              <td className="px-4 py-2.5 text-text-muted">
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-success-soft text-success">
                                  {m.estado_material}
                                </span>
                              </td>
                              <td className="px-4 py-2.5 text-text-muted">{m.donante_nombre}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>

              {/* TAB 4: SOLICITUDES DE AYUDA ATENDIDAS */}
              <div className={tabActiva === 'ayudas' ? 'space-y-6' : 'hidden print:block space-y-6'}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-text">
                    Solicitudes de Ayuda y Familias Beneficiadas ({totalSolicitudes})
                  </h4>
                  {reporte.solicitudes_ayuda?.desglose_por_tipo && reporte.solicitudes_ayuda.desglose_por_tipo.length > 0 && (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {reporte.solicitudes_ayuda.desglose_por_tipo.map((t) => (
                        <span key={t.tipo_ayuda} className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-surface-elevated border border-border text-text">
                          {t.tipo_ayuda}: {t.cantidad}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {!reporte.solicitudes_ayuda?.lista || reporte.solicitudes_ayuda.lista.length === 0 ? (
                  <p className="text-xs text-text-muted italic bg-surface-sunken/40 p-6 rounded-xl text-center">
                    Esta campaña no tiene solicitudes de ayuda vinculadas directamente aún.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {reporte.solicitudes_ayuda.lista.map((s) => (
                      <div
                        key={s.id_solicitud}
                        className="p-4 rounded-xl border border-border bg-surface-elevated/40 space-y-2 hover:border-primary/40 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="font-mono text-[10px] text-primary font-bold uppercase tracking-wider">
                              {s.codigo || `SOL-${s.id_solicitud}`}
                            </span>
                            <h5 className="text-sm font-bold text-text mt-0.5">
                              {s.beneficiario_nombre}
                            </h5>
                            <p className="text-[11px] text-text-muted">
                              Tipo: {s.beneficiario_tipo}
                              {s.beneficiario_telefono && ` • Tel: ${s.beneficiario_telefono}`}
                            </p>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              s.prioridad === 'Alta'
                                ? 'bg-error-soft text-error'
                                : s.prioridad === 'Media'
                                ? 'bg-warning-soft text-warning'
                                : 'bg-surface-elevated text-text border border-border'
                            }`}
                          >
                            Prioridad {s.prioridad}
                          </span>
                        </div>

                        <p className="text-xs text-text-muted bg-surface-sunken/60 p-2.5 rounded-lg border border-border/60 line-clamp-2">
                          "{s.descripcion}"
                        </p>

                        <div className="flex items-center justify-between text-[11px] pt-1 text-text-subtle">
                          <span>📍 {s.direccion || 'Dirección en trámite'}</span>
                          {s.actividad_nombre && (
                            <span className="font-semibold text-primary truncate max-w-[150px]">
                              Actividad: {s.actividad_nombre}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* TAB 5: ACTIVIDADES & VOLUNTARIADO */}
              <div className={tabActiva === 'actividades' ? 'space-y-6' : 'hidden print:block space-y-6'}>
                {/* Métricas de Asistencia y Compromiso */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3.5 rounded-xl border border-border bg-surface-elevated/30">
                    <p className="text-[11px] font-bold uppercase text-text-subtle">Asistencias Confirmadas</p>
                    <p className="text-xl font-extrabold text-success mt-1 tabular-nums">
                      {reporte.voluntariado.total_asistencias}
                    </p>
                    <p className="text-[11px] text-text-muted">{reporte.voluntariado.tasa_asistencia_porcentaje}% de efectividad</p>
                  </div>

                  <div className="p-3.5 rounded-xl border border-border bg-surface-elevated/30">
                    <p className="text-[11px] font-bold uppercase text-text-subtle">Faltas Injustificadas</p>
                    <p className="text-xl font-extrabold text-error mt-1 tabular-nums">
                      {reporte.voluntariado.total_injustificadas ?? (reporte.voluntariado.total_inasistencias - (reporte.voluntariado.total_justificadas ?? 0))}
                    </p>
                    <p className="text-[11px] text-text-muted">Afectan límite de bloqueo</p>
                  </div>

                  <div className="p-3.5 rounded-xl border border-border bg-surface-elevated/30">
                    <p className="text-[11px] font-bold uppercase text-text-subtle">Faltas Justificadas</p>
                    <p className="text-xl font-extrabold text-warning mt-1 tabular-nums">
                      {reporte.voluntariado.total_justificadas ?? 0}
                    </p>
                    <p className="text-[11px] text-text-muted">Con aviso previo</p>
                  </div>

                  <div className="p-3.5 rounded-xl border border-border bg-surface-elevated/30">
                    <p className="text-[11px] font-bold uppercase text-text-subtle">Calificación Promedio</p>
                    <p className="text-xl font-extrabold text-text mt-1 tabular-nums">
                      {reporte.voluntariado.calificacion_promedio > 0 ? `⭐ ${reporte.voluntariado.calificacion_promedio}` : '—'}
                    </p>
                    <p className="text-[11px] text-text-muted">Sobre 5 estrellas</p>
                  </div>
                </div>

                {/* Lista de Actividades */}
                <div>
                  <h4 className="text-sm font-bold text-text mb-3">
                    Actividades de la Campaña ({reporte.actividades.lista.length})
                  </h4>
                  {reporte.actividades.lista.length === 0 ? (
                    <p className="text-xs text-text-muted italic py-4 bg-surface-sunken/40 rounded-xl text-center">
                      No hay actividades vinculadas a esta campaña.
                    </p>
                  ) : (
                    <div className="overflow-x-auto border border-border rounded-xl">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-surface-sunken text-text-subtle uppercase font-bold">
                          <tr>
                            <th className="px-4 py-2.5">Actividad</th>
                            <th className="px-4 py-2.5">Fecha</th>
                            <th className="px-4 py-2.5">Lugar</th>
                            <th className="px-4 py-2.5 text-center">Voluntarios</th>
                            <th className="px-4 py-2.5 text-right">Estado</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {reporte.actividades.lista.map((a) => (
                            <tr key={a.id_actividad} className="hover:bg-surface-sunken/30">
                              <td className="px-4 py-2.5 font-semibold text-text">{a.nombre}</td>
                              <td className="px-4 py-2.5 text-text-muted tabular-nums">{a.fecha}</td>
                              <td className="px-4 py-2.5 text-text-muted">{a.lugar}</td>
                              <td className="px-4 py-2.5 text-center tabular-nums font-bold">
                                {a.voluntarios_inscritos} / {a.max_voluntarios}
                              </td>
                              <td className="px-4 py-2.5 text-right">
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-surface-elevated border border-border">
                                  {a.estado.replace('_', ' ')}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : null}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-border bg-surface-sunken/50 flex justify-between items-center print:hidden">
          <p className="text-[11px] text-text-muted">
            Reporte generado en tiempo real con datos de base de datos.
          </p>
          <button
            onClick={onClose}
            className="press px-5 py-2 rounded-xl text-xs font-semibold bg-surface-elevated hover:bg-surface-inset text-text border border-border shadow-sm"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

// ============================================================================
// MODAL DE REPORTE DE ACTIVIDAD
// ============================================================================

interface PropsActividad {
  reporte: ReporteActividad | null;
  cargando: boolean;
  onClose: () => void;
}

type TabActividad = 'participantes' | 'metricas' | 'vinculaciones' | 'fotos';

export function PanelReporteActividadModal({ reporte, cargando, onClose }: PropsActividad) {
  const [tabActiva, setTabActiva] = useState<TabActividad>('participantes');

  if (!cargando && !reporte) return null;

  const totalVoluntarios = reporte?.voluntarios?.length ?? 0;
  const tieneVinculaciones = Boolean(reporte?.solicitud_ayuda || reporte?.donacion_asociada || reporte?.campana_asociada);
  const totalFotos = reporte?.fotos?.length ?? 0;

  return createPortal(
    <div className="fixed inset-0 z-50 bg-neutral-950/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto print:bg-white print:p-0 print:static">
      <div className="bg-surface dark:bg-surface rounded-2xl border border-border shadow-lift w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden my-auto print:max-h-none print:shadow-none print:border-none print:w-full">
        {/* Header */}
        <div className="px-6 py-4 border-b border-border flex items-center justify-between bg-surface-sunken/60 print:bg-white">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-primary">
                Informe de Ejecución de Actividad
              </span>
              {reporte?.actividad?.estado && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-surface-elevated border border-border text-text">
                  {reporte.actividad.estado.replace('_', ' ')}
                </span>
              )}
            </div>
            <h3 className="text-lg sm:text-xl font-bold text-text mt-0.5">
              {cargando ? 'Cargando reporte...' : reporte?.actividad.nombre}
            </h3>
            {!cargando && reporte && (
              <p className="text-xs text-text-muted mt-0.5 tabular-nums">
                📅 {reporte.actividad.fecha} • ⏰ {reporte.actividad.hora_inicio} a {reporte.actividad.hora_fin} • 📍 {reporte.actividad.lugar}
                {reporte.campana_asociada && (
                  <span className="ml-2 font-semibold text-primary">
                    • Campaña: {reporte.campana_asociada.nombre}
                  </span>
                )}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2 print:hidden">
            {!cargando && reporte && (
              <button
                onClick={() => window.print()}
                className="press px-3 py-1.5 rounded-lg text-xs font-semibold border border-border bg-surface-elevated hover:bg-surface-inset/70 text-text flex items-center gap-1.5 shadow-sm"
              >
                <span>🖨️</span>
                <span>Imprimir / PDF</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="press p-2 rounded-lg text-text-subtle hover:text-text hover:bg-surface-elevated"
              aria-label="Cerrar"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Navigation Tabs - Hidden on print */}
        {!cargando && reporte && (
          <div className="flex border-b border-border px-6 gap-2 overflow-x-auto print:hidden bg-surface-sunken/40 scrollbar-thin">
            <button
              onClick={() => setTabActiva('participantes')}
              className={`py-3 px-3.5 text-xs font-bold border-b-2 whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                tabActiva === 'participantes'
                  ? 'border-primary text-primary bg-surface/50'
                  : 'border-transparent text-text-muted hover:text-text hover:border-border'
              }`}
            >
              <span>👥</span>
              <span>Lista de Participantes ({totalVoluntarios})</span>
            </button>
            <button
              onClick={() => setTabActiva('metricas')}
              className={`py-3 px-3.5 text-xs font-bold border-b-2 whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                tabActiva === 'metricas'
                  ? 'border-primary text-primary bg-surface/50'
                  : 'border-transparent text-text-muted hover:text-text hover:border-border'
              }`}
            >
              <span>📊</span>
              <span>Estadísticas de Asistencia</span>
            </button>
            {tieneVinculaciones && (
              <button
                onClick={() => setTabActiva('vinculaciones')}
                className={`py-3 px-3.5 text-xs font-bold border-b-2 whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                  tabActiva === 'vinculaciones'
                    ? 'border-primary text-primary bg-surface/50'
                    : 'border-transparent text-text-muted hover:text-text hover:border-border'
                }`}
              >
                <span>🔗</span>
                <span>Solicitud / Donación Vinculada</span>
              </button>
            )}
            {totalFotos > 0 && (
              <button
                onClick={() => setTabActiva('fotos')}
                className={`py-3 px-3.5 text-xs font-bold border-b-2 whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                  tabActiva === 'fotos'
                    ? 'border-primary text-primary bg-surface/50'
                    : 'border-transparent text-text-muted hover:text-text hover:border-border'
                }`}
              >
                <span>📸</span>
                <span>Evidencia Fotográfica ({totalFotos})</span>
              </button>
            )}
          </div>
        )}

        {/* Body Content */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {cargando ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3">
              <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary" />
              <p className="text-sm text-text-muted">Cargando datos de la actividad...</p>
            </div>
          ) : reporte ? (
            <>
              {/* KPIs Principales de la actividad (siempre visibles) */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-surface-sunken/50 border border-border">
                  <p className="text-[11px] font-bold uppercase text-text-subtle">Ocupación</p>
                  <p className="text-xl font-extrabold text-text mt-1 tabular-nums">
                    {reporte.metricas.total_inscritos} / {reporte.metricas.cupo_maximo}
                  </p>
                  <p className="text-[11px] text-text-muted tabular-nums">
                    {reporte.metricas.porcentaje_ocupacion}% ({reporte.metricas.cupos_disponibles} libres)
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-surface-sunken/50 border border-border">
                  <p className="text-[11px] font-bold uppercase text-text-subtle">Asistencia Efectiva</p>
                  <p className="text-xl font-extrabold text-success mt-1 tabular-nums">
                    {reporte.metricas.total_asistieron}
                  </p>
                  <p className="text-[11px] text-text-muted tabular-nums">
                    {reporte.metricas.tasa_asistencia_porcentaje}% efectividad
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-surface-sunken/50 border border-border">
                  <p className="text-[11px] font-bold uppercase text-text-subtle">Inasistencias</p>
                  <p className="text-xl font-extrabold text-error mt-1 tabular-nums">
                    {reporte.metricas.total_no_asistieron}
                  </p>
                  <p className="text-[11px] text-text-muted tabular-nums">
                    {reporte.metricas.total_justificadas ?? 0} justif. • {reporte.metricas.total_injustificadas ?? (reporte.metricas.total_no_asistieron - (reporte.metricas.total_justificadas ?? 0))} injustif.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-surface-sunken/50 border border-border">
                  <p className="text-[11px] font-bold uppercase text-text-subtle">Horas & Desempeño</p>
                  <p className="text-xl font-extrabold text-text mt-1 tabular-nums">
                    {reporte.metricas.total_horas_acreditadas} hrs
                  </p>
                  <p className="text-[11px] text-text-muted">
                    {reporte.metricas.calificacion_promedio > 0
                      ? `⭐ Promedio: ${reporte.metricas.calificacion_promedio}`
                      : 'Sin calificar'}
                  </p>
                </div>
              </div>

              {/* TAB 1: LISTA DETALLADA DE VOLUNTARIOS */}
              <div className={tabActiva === 'participantes' ? 'space-y-4' : 'hidden print:block space-y-4'}>
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-text">
                    Voluntarios Inscritos y Estado de Asistencia
                  </h4>
                  <span className="text-xs text-text-muted">
                    Total: <strong>{reporte.voluntarios.length}</strong>
                  </span>
                </div>

                {reporte.voluntarios.length === 0 ? (
                  <p className="text-xs text-text-muted italic py-6 bg-surface-sunken/40 rounded-xl text-center">
                    No hubo voluntarios inscritos en esta actividad.
                  </p>
                ) : (
                  <div className="overflow-x-auto border border-border rounded-xl">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-surface-sunken text-text-subtle uppercase font-bold">
                        <tr>
                          <th className="px-4 py-2.5">Voluntario</th>
                          <th className="px-4 py-2.5">Contacto</th>
                          <th className="px-4 py-2.5 text-center">Asistencia</th>
                          <th className="px-4 py-2.5 text-center">Horas</th>
                          <th className="px-4 py-2.5 text-center">Calif.</th>
                          <th className="px-4 py-2.5">Observación</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {reporte.voluntarios.map((v) => (
                          <tr key={v.id_participacion} className="hover:bg-surface-sunken/30">
                            <td className="px-4 py-2.5 font-bold text-text">
                              {v.voluntario_nombre}
                            </td>
                            <td className="px-4 py-2.5 text-text-muted">
                              <div>{v.voluntario_correo}</div>
                              {v.voluntario_telefono && (
                                <div className="text-[11px] text-text-subtle">Tel: {v.voluntario_telefono}</div>
                              )}
                            </td>
                            <td className="px-4 py-2.5 text-center">
                              {v.asistio ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-success-soft text-success">
                                  ✓ Asistió
                                </span>
                              ) : v.estado === 'No_Asistio' ? (
                                v.justificada ? (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-warning-soft text-warning">
                                    ⚠️ Falta Justificada
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-error-soft text-error">
                                    ✗ Injustificada
                                  </span>
                                )
                              ) : (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-surface-elevated text-text-muted border border-border">
                                  {v.estado}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-2.5 text-center tabular-nums font-semibold">
                              {v.horas_acreditadas} hrs
                            </td>
                            <td className="px-4 py-2.5 text-center tabular-nums">
                              {v.calificacion ? (
                                <span className="font-bold text-amber-500">⭐ {v.calificacion}</span>
                              ) : (
                                <span className="text-text-subtle">—</span>
                              )}
                            </td>
                            <td className="px-4 py-2.5 text-text-muted italic max-w-[180px] truncate">
                              {v.observaciones ? `"${v.observaciones}"` : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* TAB 2: MÉTRICAS Y ESTADÍSTICAS */}
              <div className={tabActiva === 'metricas' ? 'space-y-6' : 'hidden print:block space-y-6'}>
                <div className="p-4 rounded-xl border border-border bg-surface-elevated/40 space-y-4">
                  <h4 className="text-sm font-bold text-text">Análisis de Desempeño y Cumplimiento</h4>
                  
                  {/* Barra de progreso de asistencia */}
                  <div>
                    <div className="flex justify-between text-xs text-text-muted mb-1.5">
                      <span>Tasa de Efectividad de Asistencia</span>
                      <strong className="text-success font-bold">{reporte.metricas.tasa_asistencia_porcentaje}%</strong>
                    </div>
                    <div className="w-full h-3 bg-surface-inset rounded-full overflow-hidden flex">
                      <div
                        className="h-full bg-success transition-all"
                        style={{ width: `${reporte.metricas.tasa_asistencia_porcentaje}%` }}
                        title="Asistieron"
                      />
                      <div
                        className="h-full bg-error transition-all"
                        style={{
                          width: `${
                            reporte.metricas.total_inscritos > 0
                              ? Math.round((reporte.metricas.total_no_asistieron / reporte.metricas.total_inscritos) * 100)
                              : 0
                          }%`,
                        }}
                        title="Inasistencias"
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-text-subtle mt-1.5">
                      <span className="flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-success" />
                        Asistieron: {reporte.metricas.total_asistieron}
                      </span>
                      <span className="flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-error" />
                        Inasistencias: {reporte.metricas.total_no_asistieron}
                      </span>
                    </div>
                  </div>

                  {/* Barra de progreso de cupos */}
                  <div>
                    <div className="flex justify-between text-xs text-text-muted mb-1.5">
                      <span>Ocupación de Capacidad de Voluntarios</span>
                      <strong className="text-primary font-bold">{reporte.metricas.porcentaje_ocupacion}%</strong>
                    </div>
                    <div className="w-full h-3 bg-surface-inset rounded-full overflow-hidden">
                      <div
                        className="h-full bg-primary transition-all"
                        style={{ width: `${Math.min(reporte.metricas.porcentaje_ocupacion, 100)}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-text-subtle mt-1.5">
                      <span>Inscritos: {reporte.metricas.total_inscritos}</span>
                      <span>Cupo Máximo: {reporte.metricas.cupo_maximo}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* TAB 3: SOLICITUD / DONACIÓN VINCULADA */}
              <div className={tabActiva === 'vinculaciones' ? 'space-y-6' : 'hidden print:block space-y-6'}>
                {/* Solicitud de Ayuda Vinculada */}
                {reporte.solicitud_ayuda && (
                  <div className="p-4 rounded-xl border border-primary/30 bg-primary-soft/10 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-primary">
                        Solicitud de Ayuda Social Vinculada
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary-soft text-primary">
                        {reporte.solicitud_ayuda.codigo || `SOL-${reporte.solicitud_ayuda.id_solicitud}`}
                      </span>
                    </div>
                    <h4 className="text-base font-bold text-text">
                      {reporte.solicitud_ayuda.beneficiario_nombre} ({reporte.solicitud_ayuda.beneficiario_tipo})
                    </h4>
                    <p className="text-xs text-text-muted leading-relaxed">
                      "{reporte.solicitud_ayuda.descripcion}"
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs pt-2 border-t border-border/40">
                      <div>
                        <span className="text-text-subtle block text-[10px]">Tipo de Ayuda</span>
                        <strong className="text-text">{reporte.solicitud_ayuda.tipo_ayuda}</strong>
                      </div>
                      <div>
                        <span className="text-text-subtle block text-[10px]">Prioridad</span>
                        <strong className="text-text">{reporte.solicitud_ayuda.prioridad}</strong>
                      </div>
                      <div>
                        <span className="text-text-subtle block text-[10px]">Dirección de Entrega</span>
                        <strong className="text-text">{reporte.solicitud_ayuda.direccion || 'A coordinar'}</strong>
                      </div>
                    </div>
                  </div>
                )}

                {/* Donación / Recolección Vinculada */}
                {reporte.donacion_asociada && (
                  <div className="p-4 rounded-xl border border-success/30 bg-success-soft/10 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-success">
                        Donación / Recolección Domiciliaria Vinculada
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-success-soft text-success">
                        {reporte.donacion_asociada.codigo}
                      </span>
                    </div>
                    <h4 className="text-base font-bold text-text">
                      Donante: {reporte.donacion_asociada.donante_nombre}
                    </h4>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs pt-2 border-t border-border/40">
                      <div>
                        <span className="text-text-subtle block text-[10px]">Tipo Donación</span>
                        <strong className="text-text">{reporte.donacion_asociada.tipo_donacion}</strong>
                      </div>
                      <div>
                        <span className="text-text-subtle block text-[10px]">Dirección de Recojo</span>
                        <strong className="text-text">{reporte.donacion_asociada.direccion_recojo || 'No especificada'}</strong>
                      </div>
                      <div>
                        <span className="text-text-subtle block text-[10px]">Carga & Transporte</span>
                        <strong className="text-text">
                          {reporte.donacion_asociada.tamano_carga || 'Normal'} • {reporte.donacion_asociada.tipo_transporte || 'Propio'}
                        </strong>
                      </div>
                      {reporte.donacion_asociada.gasto_recojo_bob !== null && (
                        <div>
                          <span className="text-text-subtle block text-[10px]">Gasto de Recojo</span>
                          <strong className="text-primary">Bs. {reporte.donacion_asociada.gasto_recojo_bob}</strong>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* TAB 4: FOTOS Y EVIDENCIA */}
              {reporte.fotos && reporte.fotos.length > 0 && (
                <div className={tabActiva === 'fotos' ? 'space-y-4' : 'hidden print:block space-y-4'}>
                  <h4 className="text-sm font-bold text-text">
                    Evidencia Fotográfica de la Actividad ({reporte.fotos.length})
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {reporte.fotos.map((f) => (
                      <div
                        key={f.id_foto}
                        className="rounded-xl overflow-hidden border border-border aspect-video bg-surface-sunken shadow-sm hover:border-primary/50 transition-colors"
                      >
                        <FotoActividadBlob
                          idActividad={reporte.actividad.id_actividad}
                          foto={f}
                          alt={f.nombre_original}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : null}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-border bg-surface-sunken/50 flex justify-between items-center print:hidden">
          <p className="text-[11px] text-text-muted">
            Informe generado con datos directos del sistema de voluntariado.
          </p>
          <button
            onClick={onClose}
            className="press px-5 py-2 rounded-xl text-xs font-semibold bg-surface-elevated hover:bg-surface-inset text-text border border-border shadow-sm"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
