/**
 * ============================================================================
 * ARCHIVO: DonacionPublicaModal.tsx
 * Modal público ("Ayúdanos") accesible sin iniciar sesión.
 * Permite únicamente aportes económicos anónimos por QR, Transferencia o
 * Depósito, exigiendo captura de comprobante y validación anti-spam.
 * ============================================================================
 */

import { useEffect, useState, type FormEvent } from 'react';
import ModalBase from './ModalBase';
import donacionApi, { leerError } from '../../api/donacion.api';
import { descargarComprobante } from '../../utils/comprobantePdf';
import { formatoFecha } from '../../utils/donacionFormat';
import type { CampanaResumen, ComprobanteItem, DonacionDetalle } from '../../types/donacion.types';
import { btnPrimario, btnSecundario, claseEtiqueta, claseInput } from './estilos';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

const MONTOS_RAPIDOS = [20, 50, 100, 200];

const generarReto = () => {
  const a = Math.floor(Math.random() * 8) + 2;
  const b = Math.floor(Math.random() * 8) + 1;
  return { a, b, respuesta: a + b };
};

const DonacionPublicaModal = ({ isOpen, onClose }: Props) => {
  const [campanas, setCampanas] = useState<CampanaResumen[]>([]);
  const [monto, setMonto] = useState('50');
  const [moneda, setMoneda] = useState<'BOB' | 'USD'>('BOB');
  const [metodo, setMetodo] = useState<'QR' | 'TRANSFERENCIA' | 'DEPOSITO'>('QR');
  const [referencia, setReferencia] = useState('');
  const [campanaId, setCampanaId] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [archivo, setArchivo] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  // Verificación anti-spam simple
  const [reto, setReto] = useState(generarReto);
  const [respuestaReto, setRespuestaReto] = useState('');

  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [exitoData, setExitoData] = useState<{
    mensaje: string;
    detallePdf: DonacionDetalle;
    codigo: string;
    comprobante: ComprobanteItem;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setMonto('50');
    setMoneda('BOB');
    setMetodo('QR');
    setReferencia('');
    setCampanaId('');
    setDescripcion('');
    setArchivo(null);
    setPreviewUrl(null);
    setReto(generarReto());
    setRespuestaReto('');
    setError('');
    setExitoData(null);

    donacionApi
      .campanasPublicas()
      .then(setCampanas)
      .catch(() => setCampanas([]));
  }, [isOpen]);

  useEffect(() => {
    if (!archivo) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(archivo);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [archivo]);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    const montoNum = Number(monto.replace(',', '.'));
    if (!Number.isFinite(montoNum) || montoNum <= 0) {
      setError('Ingresa un monto válido mayor a cero.');
      return;
    }
    if (referencia.trim().length < 3) {
      setError('Ingresa el N.º de operación o referencia que figura en tu comprobante de pago.');
      return;
    }
    if (!archivo) {
      setError('Adjunta la captura o fotografía del comprobante de pago para poder verificarlo.');
      return;
    }
    if (Number(respuestaReto.trim()) !== reto.respuesta) {
      setError('La verificación anti-spam es incorrecta. Revisa la suma.');
      setReto(generarReto());
      setRespuestaReto('');
      return;
    }

    setEnviando(true);
    try {
      const r = await donacionApi.registrarPublica({
        monto: Math.round(montoNum * 100) / 100,
        moneda_codigo: moneda,
        metodo_pago: metodo,
        referencia_pago: referencia.trim(),
        campana_id: campanaId ? Number(campanaId) : null,
        descripcion: descripcion.trim() || undefined,
        comprobante: archivo,
      });

      const detallePdf: DonacionDetalle = {
        id_donacion: r.donacion.id_donacion,
        codigo: r.donacion.codigo,
        tipo_donacion: 'ECONOMICO',
        modalidad: 'ONLINE',
        es_anonima: true,
        cantidad: r.donacion.cantidad,
        cantidad_recibida: 0,
        unidad: r.donacion.moneda_codigo,
        categoria: null,
        descripcion: r.donacion.descripcion,
        fecha_donacion: r.donacion.fecha_donacion,
        campana_id: campanaId ? Number(campanaId) : null,
        estado: 'REGISTRADA',
        version: 1,
        donante_usuario_id: null,
        donante_nombre: 'Donante Anónimo',
        voluntario_usuario_id: null,
        voluntario_nombre: null,
        cantidad_asignada: 0,
        saldo: 0,
        cantidad_beneficiario: null,
        registrado_por_usuario_id: null,
        registrado_por_nombre: 'Portal Público Web',
        motivo_anulacion: null,
        fecha_anulacion: null,
        categoria_id: null,
        nombre_item: null,
        unidad_medida_id: null,
        unidad_nombre: null,
        fecha_vencimiento: null,
        estado_material: null,
        monto: r.donacion.monto,
        moneda_codigo: r.donacion.moneda_codigo,
        metodo_pago: r.donacion.metodo_pago,
        referencia_pago: r.donacion.referencia_pago,
        recojo: null,
        asignaciones: [],
        comprobante: r.comprobante,
      };

      setExitoData({
        mensaje: r.mensaje,
        detallePdf,
        codigo: r.donacion.codigo,
        comprobante: r.comprobante,
      });
    } catch (err) {
      setError(leerError(err).mensaje);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <ModalBase
      isOpen={isOpen}
      titulo="Ayúdanos con un aporte solidario"
      subtitulo="Donación económica anónima y rápida (sin necesidad de registrarte)."
      ancho="lg"
      bloqueado={enviando}
      onClose={onClose}
      pie={
        exitoData ? (
          <>
            <button type="button" className={btnSecundario} onClick={onClose}>
              Cerrar
            </button>
            <button
              type="button"
              className={btnPrimario}
              onClick={() => void descargarComprobante(exitoData.detallePdf)}
            >
              Descargar comprobante (PDF)
            </button>
          </>
        ) : (
          <>
            <button type="button" className={btnSecundario} onClick={onClose} disabled={enviando}>
              Cancelar
            </button>
            <button type="submit" form="form-ayudanos" className={btnPrimario} disabled={enviando}>
              {enviando ? 'Enviando aporte…' : 'Confirmar aporte'}
            </button>
          </>
        )
      }
    >
      {exitoData ? (
        <div className="flex flex-col items-center gap-3 py-6 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-success-soft text-success">
            <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </span>
          <h3 className="font-display text-xl font-bold text-text">¡Muchas gracias por ayudar!</h3>
          <p className="max-w-md text-sm text-text-muted">{exitoData.mensaje}</p>
          <div className="rounded-xl border border-border bg-surface px-4 py-3 text-xs text-text-muted">
            Código: <strong className="text-text">{exitoData.codigo}</strong> · Comprobante:{' '}
            <strong className="text-text">{exitoData.comprobante.numero_comprobante}</strong>
          </div>
          <p className="max-w-sm text-xs text-text-subtle">
            Guarda tu comprobante PDF ahora, ya que al ser anónimo sin cuenta no queda asociado a un perfil.
          </p>
        </div>
      ) : (
        <form id="form-ayudanos" onSubmit={enviar} className="space-y-5">
          {/* Información de pago QR / Banco */}
          <div className="grid grid-cols-1 gap-4 rounded-2xl border border-primary/25 bg-surface p-4 sm:grid-cols-[136px_1fr] sm:items-center">
            <div className="mx-auto flex h-32 w-32 flex-col items-center justify-center rounded-xl border border-border bg-white p-2 text-center shadow-soft">
              {/* Puedes reemplazar este SVG por <img src="/images/qr-asociacion.png" alt="QR Asociación" className="h-full w-full object-contain" /> */}
              <svg viewBox="0 0 100 100" className="h-24 w-24 text-night" fill="currentColor" aria-label="Código QR de pago">
                <rect x="6" y="6" width="28" height="28" rx="3" fill="none" stroke="currentColor" strokeWidth="6" />
                <rect x="14" y="14" width="12" height="12" />
                <rect x="66" y="6" width="28" height="28" rx="3" fill="none" stroke="currentColor" strokeWidth="6" />
                <rect x="74" y="14" width="12" height="12" />
                <rect x="6" y="66" width="28" height="28" rx="3" fill="none" stroke="currentColor" strokeWidth="6" />
                <rect x="14" y="74" width="12" height="12" />
                <rect x="44" y="12" width="8" height="8" />
                <rect x="44" y="28" width="8" height="16" />
                <rect x="12" y="44" width="16" height="8" />
                <rect x="36" y="44" width="16" height="8" />
                <rect x="60" y="44" width="12" height="8" />
                <rect x="80" y="44" width="12" height="16" />
                <rect x="44" y="60" width="8" height="12" />
                <rect x="60" y="60" width="16" height="8" />
                <rect x="44" y="80" width="16" height="12" />
                <rect x="68" y="76" width="12" height="16" />
                <rect x="84" y="72" width="10" height="10" />
              </svg>
              <span className="text-[9px] font-bold uppercase tracking-wider text-night/70">QR Simple · Bolivia</span>
            </div>

            <div className="space-y-1.5 text-xs text-text-muted">
              <p className="text-sm font-bold text-text">Datos oficiales de la asociación</p>
              <p><strong>Titular:</strong> Asociación Donaciones y Voluntariados Bolivia</p>
              <p><strong>Banco Unión (BOB):</strong> Cuenta N.º 1-00000-4589210</p>
              <p><strong>Transferencia / QR:</strong> Escanea el código o realiza tu transferencia y sube tu comprobante abajo.</p>
              <p className="text-[11px] text-primary font-semibold">
                🛡️ Todo aporte pasa por verificación administrativa antes de acreditarse en caja.
              </p>
            </div>
          </div>

          {/* Montos rápidos */}
          <div>
            <p className={claseEtiqueta}>Monto sugerido ({moneda})</p>
            <div className="flex flex-wrap gap-2">
              {MONTOS_RAPIDOS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMonto(String(m))}
                  className={`rounded-xl border px-3.5 py-1.5 text-xs font-bold transition-colors ${
                    monto === String(m)
                      ? 'border-primary bg-primary text-on-primary'
                      : 'border-border bg-surface text-text hover:border-primary/50'
                  }`}
                >
                  {moneda === 'BOB' ? `${m} Bs` : `$${m}`}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="pub-monto" className={claseEtiqueta}>Monto *</label>
              <input
                id="pub-monto"
                type="number"
                min="1"
                step="0.01"
                required
                value={monto}
                onChange={(e) => setMonto(e.target.value)}
                className={claseInput}
              />
            </div>

            <div>
              <label htmlFor="pub-moneda" className={claseEtiqueta}>Moneda *</label>
              <select
                id="pub-moneda"
                value={moneda}
                onChange={(e) => setMoneda(e.target.value as 'BOB' | 'USD')}
                className={claseInput}
              >
                <option value="BOB">Bolivianos (BOB)</option>
                <option value="USD">Dólares (USD)</option>
              </select>
            </div>

            <div>
              <label htmlFor="pub-metodo" className={claseEtiqueta}>Método de pago *</label>
              <select
                id="pub-metodo"
                value={metodo}
                onChange={(e) => setMetodo(e.target.value as 'QR' | 'TRANSFERENCIA' | 'DEPOSITO')}
                className={claseInput}
              >
                <option value="QR">Pago por QR</option>
                <option value="TRANSFERENCIA">Transferencia bancaria</option>
                <option value="DEPOSITO">Depósito bancario</option>
              </select>
            </div>

            <div>
              <label htmlFor="pub-ref" className={claseEtiqueta}>N.º de operación / referencia *</label>
              <input
                id="pub-ref"
                type="text"
                required
                maxLength={80}
                value={referencia}
                onChange={(e) => setReferencia(e.target.value)}
                placeholder="Ej. N.º de operación del QR o boleta"
                className={claseInput}
              />
              <p className="mt-1 text-[11px] text-text-muted">
                Lo encuentras en tu comprobante bancario como <strong>Número de operación</strong> (o código de <strong>Bancarización</strong>).
              </p>
            </div>
          </div>

          {campanas.length > 0 && (
            <div>
              <label htmlFor="pub-campana" className={claseEtiqueta}>Destino del aporte (opcional)</label>
              <select
                id="pub-campana"
                value={campanaId}
                onChange={(e) => setCampanaId(e.target.value)}
                className={claseInput}
              >
                <option value="">Fondo general de la asociación</option>
                {campanas.map((c) => (
                  <option key={c.id_campana} value={c.id_campana}>
                    🎯 {c.nombre} ({formatoFecha(c.fecha_inicio)} – {formatoFecha(c.fecha_fin)})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Comprobante obligatorio */}
          <div className="rounded-2xl border border-border bg-surface p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className={claseEtiqueta}>Captura o foto del comprobante de pago *</p>
                <p className="text-xs text-text-muted">Requerido para verificar la transacción (JPG, PNG o WEBP, máx. 5 MB).</p>
              </div>
              <label className="press cursor-pointer rounded-xl border border-primary/40 bg-primary-soft px-3.5 py-2 text-xs font-bold text-primary hover:bg-primary hover:text-on-primary">
                📎 Subir comprobante
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => setArchivo(e.target.files?.[0] ?? null)}
                />
              </label>
            </div>
            {previewUrl && archivo && (
              <div className="flex items-center gap-3 rounded-xl border border-border bg-surface-elevated p-2">
                <img src={previewUrl} alt="Vista previa del comprobante" className="h-16 w-16 rounded-lg object-cover" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-text">{archivo.name}</p>
                  <p className="text-[11px] text-text-muted">{(archivo.size / 1024).toFixed(0)} KB</p>
                </div>
                <button
                  type="button"
                  onClick={() => setArchivo(null)}
                  className="rounded-lg px-2 py-1 text-xs font-bold text-error hover:bg-error-soft"
                >
                  Quitar
                </button>
              </div>
            )}
          </div>

          <div>
            <label htmlFor="pub-desc" className={claseEtiqueta}>Mensaje solidario (opcional)</label>
            <input
              id="pub-desc"
              type="text"
              maxLength={300}
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              placeholder="Ej. Para alimentos de emergencia"
              className={claseInput}
            />
          </div>

          {/* Verificación anti-spam */}
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3">
            <label htmlFor="pub-reto" className="text-xs font-bold text-text">
              Verificación anti-spam: ¿Cuánto es {reto.a} + {reto.b}? *
            </label>
            <input
              id="pub-reto"
              type="number"
              required
              value={respuestaReto}
              onChange={(e) => setRespuestaReto(e.target.value)}
              className="w-24 rounded-xl border border-border bg-surface-elevated px-3 py-1.5 text-sm font-bold text-text focus:border-primary focus:outline-none"
              placeholder="?"
            />
          </div>

          {error && (
            <p role="alert" className="rounded-xl border border-error/30 bg-error-soft px-4 py-2.5 text-xs font-semibold text-error">
              {error}
            </p>
          )}
        </form>
      )}
    </ModalBase>
  );
};

export default DonacionPublicaModal;