import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import ModalBase from './ModalBase';
import FieldError from '../ui/FieldError';
import { MapaSelectorUbicacion } from './MapaRecojo';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../hooks/useAuth';
import donacionApi, { leerError } from '../../api/donacion.api';
import { ayudaApi } from '../../api/ayuda.api';
import type { SolicitudAyuda } from '../../types/ayuda.types';
import { descargarComprobante } from '../../utils/comprobantePdf';
import {
  ETIQUETA_ESTADO_MATERIAL,
  ETIQUETA_METODO_PAGO,
  ETIQUETA_TAMANO_CARGA,
  ETIQUETA_TIPO,
  formatoFecha,
  mananaBolivia,
} from '../../utils/donacionFormat';
import {
  construirPayload,
  TRANSPORTES_SIN_COSTO,
  validarDonacionForm,
  valoresIniciales,
  type ErroresForm,
} from '../../utils/donacionValidaciones';
import type {
  CampanaResumen,
  CatalogosDonacion,
  ComprobanteItem,
  DonacionDetalle,
  DonacionFormValores,
  DonanteBusqueda,
  FinanciadoPor,
  TamanoCarga,
  TipoDonacion,
  TipoTransporteRecojo,
} from '../../types/donacion.types';
import { btnPrimario, btnSecundario, claseEtiqueta, claseInput, claseInputError, claseTituloSeccion } from './estilos';

export type ModoFormulario = 'propia' | 'presencial' | 'editar';

interface Props {
  isOpen: boolean;
  modo: ModoFormulario;
  donacion?: DonacionDetalle | null;
  campanaIdInicial?: number;
  onClose: () => void;
  onGuardado: () => void;
}

const TIPOS: TipoDonacion[] = ['ALIMENTO', 'MATERIAL', 'ECONOMICO'];
const MINIMOS_VOLUNTARIOS: Record<TamanoCarga, number> = {
  PEQUENO: 1,
  MEDIANO: 2,
  GRANDE_PESADO: 3,
};

const iconoTipo: Record<TipoDonacion, string> = {
  ALIMENTO: 'M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253',
  MATERIAL: 'M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4',
  ECONOMICO: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
};

const desdeDetalle = (d: DonacionDetalle): DonacionFormValores => ({
  ...valoresIniciales(),
  tipo_donacion: d.tipo_donacion,
  es_anonima: Boolean(d.es_anonima),
  cantidad: d.tipo_donacion === 'ECONOMICO' ? '' : String(d.cantidad),
  descripcion: d.descripcion ?? '',
  campana_id: d.campana_id ? String(d.campana_id) : '',
  categoria_id: d.categoria_id ? String(d.categoria_id) : '',
  unidad_medida_id: d.unidad_medida_id ? String(d.unidad_medida_id) : '',
  nombre_item: d.nombre_item ?? '',
  fecha_vencimiento: d.fecha_vencimiento ?? '',
  estado_material: d.estado_material ?? '',
  monto: d.tipo_donacion === 'ECONOMICO' ? String(d.monto ?? d.cantidad) : '',
  moneda_codigo: d.moneda_codigo ?? 'BOB',
  metodo_pago: d.metodo_pago ?? '',
  referencia_pago: d.referencia_pago ?? '',
  ingresar_almacen: false,
});

interface CampoProps {
  campo: keyof DonacionFormValores;
  etiqueta: string;
  errores: ErroresForm;
  intento: boolean;
  requerido?: boolean;
  children: ReactNode;
}

const Campo = ({ campo, etiqueta, errores, intento, requerido = true, children }: CampoProps) => (
  <div>
    <label htmlFor={`f-${campo}`} className={claseEtiqueta}>
      {etiqueta} {requerido && '*'}
    </label>
    {children}
    <FieldError error={errores[campo]} touched={intento} />
  </div>
);

const DonacionFormModal = ({ isOpen, modo, donacion, campanaIdInicial, onClose, onGuardado }: Props) => {
  const { exito, error: toastError } = useToast();
  const { usuario } = useAuth();
  const rolesAuth = (usuario?.roles?.length ? usuario.roles : [usuario?.rol || '']).map((r) => r.toLowerCase());
  const esAdmin =
    rolesAuth.includes('administrador') || rolesAuth.includes('admin');
  const esSoloVoluntario =
    (rolesAuth.includes('voluntario') || Boolean(usuario?.es_coordinador)) &&
    !esAdmin;

  const [catalogos, setCatalogos] = useState<CatalogosDonacion | null>(null);
  const [campanas, setCampanas] = useState<CampanaResumen[]>([]);
  const [solicitudesAyuda, setSolicitudesAyuda] = useState<SolicitudAyuda[]>([]);
  const [solicitudAyudaId, setSolicitudAyudaId] = useState<string>('');
  const [valores, setValores] = useState<DonacionFormValores>(valoresIniciales());
  const [errores, setErrores] = useState<ErroresForm>({});
  const [erroresServidor, setErroresServidor] = useState<string[]>([]);
  const [intento, setIntento] = useState(false);
  const [cargandoCat, setCargandoCat] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [errorCarga, setErrorCarga] = useState('');

  const [busqueda, setBusqueda] = useState('');
  const [resultados, setResultados] = useState<DonanteBusqueda[] | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [errorBusqueda, setErrorBusqueda] = useState('');
  const [donante, setDonante] = useState<DonanteBusqueda | null>(null);

  const [mostrarNuevoDonante, setMostrarNuevoDonante] = useState(false);
  const [nuevoNombre, setNuevoNombre] = useState('');
  const [nuevoApellido, setNuevoApellido] = useState('');
  const [nuevoCorreo, setNuevoCorreo] = useState('');
  const [nuevoTelefono, setNuevoTelefono] = useState('');
  const [nuevaDireccion, setNuevaDireccion] = useState('');
  const [nuevaLat, setNuevaLat] = useState<number | null>(null);
  const [nuevaLng, setNuevaLng] = useState<number | null>(null);
  const [creandoDonante, setCreandoDonante] = useState(false);
  const [errorNuevoDonante, setErrorNuevoDonante] = useState('');

  const [registrada, setRegistrada] = useState<{ id: number; codigo: string; comprobante: ComprobanteItem } | null>(null);
  const [descargando, setDescargando] = useState(false);
  const [fotos, setFotos] = useState<File[]>([]);

  const [ubicacionCasa, setUbicacionCasa] = useState<{
    direccion: string | null;
    lat: number | null;
    lng: number | null;
  } | null>(null);
  const [origenDireccion, setOrigenDireccion] = useState<'CASA' | 'OTRA'>('CASA');

  const edicion = modo === 'editar';
  const esPresencial = modo === 'presencial';

  useEffect(() => {
    if (!isOpen) return;
    let vivo = true;

    const valoresBase = edicion && donacion ? desdeDetalle(donacion) : valoresIniciales();
    if (campanaIdInicial && !edicion) {
      valoresBase.campana_id = String(campanaIdInicial);
    }
    setValores(valoresBase);

    setErrores({});
    setErroresServidor([]);
    setIntento(false);
    setRegistrada(null);
    setFotos([]);
    setSolicitudAyudaId('');
    setBusqueda('');
    setResultados(null);
    setErrorBusqueda('');
    setDonante(null);
    setMostrarNuevoDonante(false);
    setNuevoNombre('');
    setNuevoApellido('');
    setNuevoCorreo('');
    setNuevoTelefono('');
    setNuevaDireccion('');
    setNuevaLat(null);
    setNuevaLng(null);
    setErrorNuevoDonante('');
    setErrorCarga('');
    setUbicacionCasa(null);
    setOrigenDireccion('CASA');
    setCargandoCat(true);

    const promesas: Promise<unknown>[] = [
      donacionApi.catalogos(),
      donacionApi.campanasActivas(),
      !esPresencial && !edicion ? donacionApi.miUbicacion().catch(() => null) : Promise.resolve(null),
      esAdmin && !edicion ? ayudaApi.solicitudes().catch(() => []) : Promise.resolve([]),
    ];

    Promise.all(promesas)
      .then(([cat, camp, extra, sols]) => {
        if (!vivo) return;
        setCatalogos(cat as CatalogosDonacion);
        setCampanas(camp as CampanaResumen[]);
        setSolicitudesAyuda(
          Array.isArray(sols) ? (sols as SolicitudAyuda[]).filter((s) => s.estado === 'Aprobada' || s.estado === 'Pendiente') : []
        );
        if (!esPresencial && extra && typeof extra === 'object') {
          const u = extra as { direccion: string | null; ubi_latitud: number | null; ubi_longitud: number | null };
          const tieneCasa = Boolean(u.direccion || (u.ubi_latitud !== null && u.ubi_longitud !== null));
          setUbicacionCasa({ direccion: u.direccion, lat: u.ubi_latitud, lng: u.ubi_longitud });
          setOrigenDireccion(tieneCasa ? 'CASA' : 'OTRA');
          if (tieneCasa) {
            setValores((prev) => ({
              ...prev,
              recojo_direccion: u.direccion ?? '',
              recojo_latitud: u.ubi_latitud,
              recojo_longitud: u.ubi_longitud,
            }));
          }
        }
      })
      .catch((e) => vivo && setErrorCarga(leerError(e).mensaje))
      .finally(() => vivo && setCargandoCat(false));

    return () => {
      vivo = false;
    };
  }, [isOpen, edicion, donacion, campanaIdInicial, esPresencial, esAdmin]);

  const seleccionarDonante = (d: DonanteBusqueda) => {
    setDonante(d);
    setResultados(null);
    setMostrarNuevoDonante(false);
    const tieneCasa = Boolean(d.direccion || (d.ubi_latitud !== null && d.ubi_longitud !== null));
    setUbicacionCasa({ direccion: d.direccion, lat: d.ubi_latitud, lng: d.ubi_longitud });
    setOrigenDireccion(tieneCasa ? 'CASA' : 'OTRA');
    setValores((prev) => ({
      ...prev,
      recojo_direccion: d.direccion || '',
      recojo_latitud: d.ubi_latitud ?? null,
      recojo_longitud: d.ubi_longitud ?? null,
    }));
  };

  const cambiarOrigenDireccion = (origen: 'CASA' | 'OTRA') => {
    setOrigenDireccion(origen);
    if (origen === 'CASA' && ubicacionCasa) {
      setValores((prev) => ({
        ...prev,
        recojo_direccion: ubicacionCasa.direccion || '',
        recojo_latitud: ubicacionCasa.lat,
        recojo_longitud: ubicacionCasa.lng,
      }));
    } else if (origen === 'OTRA') {
      setValores((prev) => ({
        ...prev,
        recojo_direccion: '',
        recojo_latitud: null,
        recojo_longitud: null,
      }));
    }
  };

  const cambiar = useCallback(
    <K extends keyof DonacionFormValores>(campo: K, valor: DonacionFormValores[K]): void => {
      setValores((prev) => {
        if (campo === 'tipo_donacion') {
          return {
            ...valoresIniciales(),
            tipo_donacion: valor as DonacionFormValores['tipo_donacion'],
            es_anonima: prev.es_anonima,
            descripcion: prev.descripcion,
            campana_id: prev.campana_id,
            ingresar_almacen: valor !== 'ECONOMICO',
            requiere_recojo: prev.requiere_recojo,
            recojo_direccion: prev.recojo_direccion,
            recojo_fecha: prev.recojo_fecha,
            recojo_hora_inicio: prev.recojo_hora_inicio,
            recojo_hora_fin: prev.recojo_hora_fin,
            recojo_latitud: prev.recojo_latitud,
            recojo_longitud: prev.recojo_longitud,
            recojo_descripcion_carga: prev.recojo_descripcion_carga,
            recojo_tamano_carga: prev.recojo_tamano_carga,
            recojo_voluntarios_requeridos: prev.recojo_voluntarios_requeridos,
            recojo_tipo_transporte: prev.recojo_tipo_transporte,
            recojo_costo_bob: prev.recojo_costo_bob,
            recojo_financiado_por: prev.recojo_financiado_por,
            recojo_observaciones: prev.recojo_observaciones,
          };
        }
        if (campo === 'recojo_tamano_carga') {
          const tamano = valor as TamanoCarga;
          return {
            ...prev,
            recojo_tamano_carga: tamano,
            recojo_voluntarios_requeridos: Math.max(
              prev.recojo_voluntarios_requeridos,
              MINIMOS_VOLUNTARIOS[tamano]
            ),
          };
        }
        return { ...prev, [campo]: valor };
      });
      setErroresServidor([]);
      if (intento && catalogos) {
        setErrores((prevE) => {
          const nuevos = validarDonacionForm({ ...valores, [campo]: valor }, catalogos, {
            vencimientoOriginal: donacion?.fecha_vencimiento,
            esPresencial,
            incluirTransporte: esSoloVoluntario,
          });
          return { ...prevE, [campo]: nuevos[campo] };
        });
      }
    },
    [intento, catalogos, valores, donacion, esPresencial, esSoloVoluntario]
  );

  const cambiarTransporte = (tipo: TipoTransporteRecojo) => {
    const tarifa = catalogos?.tarifas_transporte.find((t) => t.tipo === tipo);
    const sinCosto = TRANSPORTES_SIN_COSTO.includes(tipo);
    setValores((prev) => ({
      ...prev,
      recojo_tipo_transporte: tipo,
      recojo_costo_bob: sinCosto ? '0' : String(tarifa?.tarifa_sugerida_bob ?? 0),
      recojo_financiado_por: sinCosto ? 'NINGUNO' : (prev.recojo_financiado_por === 'NINGUNO' ? 'ASOCIACION' : prev.recojo_financiado_por),
    }));
  };

  const categoriasDelTipo = useMemo(
    () => (catalogos && valores.tipo_donacion ? catalogos.categorias.filter((c) => c.tipo === valores.tipo_donacion) : []),
    [catalogos, valores.tipo_donacion]
  );
  const estantesFiltrados = useMemo(() => {
    if (!catalogos) return [];
    if (valores.tipo_donacion === 'ALIMENTO' || valores.tipo_donacion === 'MATERIAL') {
      return catalogos.estantes.filter((e) => e.tipo_permitido === 'TODOS' || e.tipo_permitido === valores.tipo_donacion);
    }
    return catalogos.estantes;
  }, [catalogos, valores.tipo_donacion]);

  const unidadElegida = catalogos?.unidades.find((u) => String(u.id_unidad) === valores.unidad_medida_id);

  const buscarDonante = async (): Promise<void> => {
    setErrorBusqueda('');
    setResultados(null);
    if (busqueda.trim().length < 3) {
      setErrorBusqueda('Ingresa al menos 3 caracteres (nombre, apellido, correo o teléfono).');
      return;
    }
    setBuscando(true);
    try {
      setResultados(await donacionApi.buscarDonantes(busqueda.trim()));
    } catch (e) {
      setErrorBusqueda(leerError(e).mensaje);
    } finally {
      setBuscando(false);
    }
  };

  const registrarNuevoDonante = async (): Promise<void> => {
    setErrorNuevoDonante('');
    if (!nuevoNombre.trim() || !nuevoApellido.trim() || !nuevoCorreo.trim()) {
      setErrorNuevoDonante('Nombre, apellido y correo son obligatorios.');
      return;
    }
    setCreandoDonante(true);
    try {
      const r = await donacionApi.crearDonanteRapido({
        nombre: nuevoNombre.trim(),
        apellido: nuevoApellido.trim(),
        correo: nuevoCorreo.trim(),
        telefono: nuevoTelefono.trim() || undefined,
        direccion: nuevaDireccion.trim() || undefined,
        ubi_latitud: nuevaLat,
        ubi_longitud: nuevaLng,
      });
      seleccionarDonante(r.donante);
      exito(`Donante ${r.donante.nombre} ${r.donante.apellido} registrado y seleccionado.`, 'Donante creado');
    } catch (e) {
      const info = leerError(e);
      setErrorNuevoDonante(info.errores.length ? info.errores.join(' ') : info.mensaje);
    } finally {
      setCreandoDonante(false);
    }
  };

  const alElegirFotos = (filesList: FileList | null) => {
    if (!filesList) return;
    const seleccionadas = Array.from(filesList).slice(0, 5);
    setFotos((prev) => [...prev, ...seleccionadas].slice(0, 5));
  };

  const quitarFoto = (idx: number) => {
    setFotos((prev) => prev.filter((_, i) => i !== idx));
  };

  const enviar = async (ev: FormEvent): Promise<void> => {
    ev.preventDefault();
    if (!catalogos || guardando) return;
    setIntento(true);
    setErroresServidor([]);

    const e = validarDonacionForm(valores, catalogos, {
      vencimientoOriginal: donacion?.fecha_vencimiento,
      esPresencial,
      incluirTransporte: esSoloVoluntario,
    });
    setErrores(e);
    if (Object.keys(e).length > 0) return;

    setGuardando(true);
    try {
      const payloadBase = construirPayload(valores, esPresencial, esSoloVoluntario);
      const payload =
        !edicion && valores.requiere_recojo && !valores.campana_id && solicitudAyudaId
          ? { ...payloadBase, solicitud_ayuda_id: Number(solicitudAyudaId) }
          : payloadBase;
      if (edicion && donacion) {
        await donacionApi.modificar(donacion.id_donacion, { ...payload, version: donacion.version });
        if (fotos.length) {
          try {
            await donacionApi.subirFotos(donacion.id_donacion, fotos);
          } catch (errorFoto) {
            toastError(leerError(errorFoto).mensaje || 'No se pudieron guardar las fotografías.', 'Fotografías pendientes');
          }
        }
        exito('La donación se actualizó correctamente.', 'Cambios guardados');
        onGuardado();
        onClose();
      } else if (esPresencial) {
        if (!valores.es_anonima && !donante) {
          setErroresServidor(['Selecciona un donante, regístralo aquí o marca la donación como anónima.']);
          setGuardando(false);
          return;
        }
        const r = await donacionApi.registrarPresencial({
          ...payload,
          donante_usuario_id: valores.es_anonima ? null : donante?.id_usuario,
        });
        if (fotos.length) {
          try {
            await donacionApi.subirFotos(r.donacion.id_donacion, fotos);
          } catch {
            toastError('La donación se registró, pero no se pudieron guardar las fotografías. Puedes volver a adjuntarlas desde el detalle.', 'Fotografías pendientes');
          }
        }
        setRegistrada({ id: r.donacion.id_donacion, codigo: r.donacion.codigo, comprobante: r.comprobante });
        exito(`Donación ${r.donacion.codigo} registrada${valores.ingresar_almacen && valores.tipo_donacion !== 'ECONOMICO' ? ' e ingresada al almacén' : ''}.`, 'Registro exitoso');
        onGuardado();
      } else {
        const r = await donacionApi.registrar(payload);
        if (fotos.length) {
          try {
            await donacionApi.subirFotos(r.donacion.id_donacion, fotos);
          } catch {
            toastError('La donación se registró, pero no se pudieron guardar las fotografías.', 'Fotografías pendientes');
          }
        }
        setRegistrada({ id: r.donacion.id_donacion, codigo: r.donacion.codigo, comprobante: r.comprobante });
        exito(`Donación ${r.donacion.codigo} registrada. ¡Gracias por tu aporte!`, 'Registro exitoso');
        onGuardado();
      }
    } catch (err) {
      const info = leerError(err);
      if (info.errores.length > 0) setErroresServidor(info.errores);
      else setErroresServidor([info.mensaje]);
      if (info.status === 409) onGuardado();
      if (!info.errores.length) toastError(info.mensaje, 'No se pudo guardar');
    } finally {
      setGuardando(false);
    }
  };

  const bajarComprobante = async (): Promise<void> => {
    if (!registrada) return;
    setDescargando(true);
    try {
      const detalle = await donacionApi.obtener(registrada.id);
      await descargarComprobante(detalle);
    } catch (e) {
      toastError(leerError(e).mensaje, 'No se pudo generar el comprobante');
    } finally {
      setDescargando(false);
    }
  };

  const titulo =
    modo === 'editar'
      ? `Modificar donación ${donacion?.codigo ?? ''}`
      : esPresencial
        ? 'Registrar donación presencial'
        : 'Registrar donación web';

  const subtituloContexto =
    campanaIdInicial && modo === 'propia'
      ? `Donando a la campaña #${campanaIdInicial}. Puedes cambiarlo abajo si lo deseas.`
      : undefined;

  const mostrarFormulario = !esPresencial || donante !== null || valores.es_anonima;
  const cls = (campo: keyof DonacionFormValores): string => (errores[campo] ? claseInputError : claseInput);
  const transporteSinCosto = TRANSPORTES_SIN_COSTO.includes(valores.recojo_tipo_transporte);

  return (
    <ModalBase
      isOpen={isOpen}
      titulo={titulo}
      subtitulo={
        registrada
          ? undefined
          : edicion
            ? 'El donante, el tipo y la fecha de la donación no se pueden cambiar.'
            : subtituloContexto ?? 'Los campos con * son obligatorios.'
      }
      ancho="xl"
      bloqueado={guardando}
      onClose={onClose}
      pie={
        registrada ? (
          <>
            <button type="button" className={btnSecundario} onClick={onClose}>
              Cerrar
            </button>
            <button type="button" className={btnPrimario} onClick={() => void bajarComprobante()} disabled={descargando}>
              {descargando ? 'Generando…' : 'Descargar comprobante (PDF)'}
            </button>
          </>
        ) : mostrarFormulario ? (
          <>
            <button type="button" className={btnSecundario} onClick={onClose} disabled={guardando}>
              Cancelar
            </button>
            <button type="submit" form="form-donacion" className={btnPrimario} disabled={guardando || cargandoCat || !catalogos}>
              {guardando ? 'Guardando…' : edicion ? 'Guardar cambios' : 'Registrar donación'}
            </button>
          </>
        ) : undefined
      }
    >
      {registrada ? (
        <div className="flex flex-col items-center gap-3 py-6 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-success-soft text-success">
            <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </span>
          <h3 className="font-display text-xl font-bold text-text">Donación registrada</h3>
          <p className="text-sm text-text-muted">
            Código <strong className="text-text">{registrada.codigo}</strong> · Comprobante{' '}
            <strong className="text-text">{registrada.comprobante.numero_comprobante}</strong>
          </p>
          <p className="max-w-sm text-xs text-text-subtle">
            {valores.es_anonima
              ? 'Registrada como Donación Anónima. Puedes descargar el comprobante PDF ahora.'
              : esPresencial
                ? 'Entrega o imprime el comprobante al donante.'
                : 'Puedes descargar el comprobante cuando quieras desde tu historial.'}
          </p>
        </div>
      ) : cargandoCat ? (
        <div className="space-y-3" aria-busy="true">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-10 animate-pulse rounded-xl bg-surface-sunken" />
          ))}
        </div>
      ) : errorCarga || !catalogos ? (
        <p className="rounded-xl border border-error/30 bg-error-soft px-4 py-3 text-sm font-medium text-error">
          {errorCarga || 'No se pudo cargar el formulario.'}
        </p>
      ) : (
        <>
          {!edicion && (
            <div className="mb-5 flex items-center justify-between gap-4 rounded-2xl border border-border bg-surface px-4 py-3">
              <div>
                <p className="text-sm font-bold text-text">Donación anónima</p>
                <p className="text-xs text-text-muted">
                  Si se activa, el aporte se registrará como <strong>Donante Anónimo</strong> sin vincular nombre ni datos personales.
                </p>
              </div>
              <label className="relative inline-flex cursor-pointer items-center">
                <input
                  type="checkbox"
                  checked={valores.es_anonima}
                  onChange={(ev) => {
                    const checked = ev.target.checked;
                    cambiar('es_anonima', checked);
                    if (checked) {
                      setDonante(null);
                      setMostrarNuevoDonante(false);
                    }
                  }}
                  className="peer sr-only"
                />
                <div className="h-6 w-11 rounded-full bg-surface-sunken border border-border peer-checked:bg-primary after:absolute after:left-[3px] after:top-[3px] after:h-4 after:w-4 after:rounded-full after:bg-white after:transition-all peer-checked:after:translate-x-5" />
              </label>
            </div>
          )}

          {esPresencial && !valores.es_anonima && (
            <section className="mb-6 rounded-2xl border border-border bg-surface p-4" aria-labelledby="titulo-donante">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 id="titulo-donante" className={claseTituloSeccion}>
                  1. Donante
                </h3>
                {!donante && (
                  <button
                    type="button"
                    onClick={() => {
                      setMostrarNuevoDonante((v) => !v);
                      setErrorNuevoDonante('');
                    }}
                    className="press rounded-xl border border-primary/40 bg-primary-soft px-3 py-1.5 text-xs font-bold text-primary hover:bg-primary hover:text-on-primary transition-colors"
                  >
                    {mostrarNuevoDonante ? 'Volver a buscar donante' : '+ Registrar nuevo donante aquí'}
                  </button>
                )}
              </div>

              {donante ? (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-success/30 bg-success-soft px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-text">
                      {donante.nombre} {donante.apellido}
                    </p>
                    <p className="truncate text-xs text-text-muted">
                      {donante.correo}
                      {donante.telefono ? ` · ${donante.telefono}` : ''}
                    </p>
                    {donante.direccion && (
                      <p className="mt-0.5 truncate text-xs text-text-muted">📍 {donante.direccion}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    className={btnSecundario}
                    onClick={() => {
                      setDonante(null);
                      setUbicacionCasa(null);
                    }}
                  >
                    Cambiar
                  </button>
                </div>
              ) : mostrarNuevoDonante ? (
                <div className="mt-4 space-y-4 rounded-xl border border-border bg-surface-elevated p-4">
                  <p className="text-xs font-semibold text-text-muted">
                    Registra al nuevo donante (incluyendo dónde vive / ubicación para recojos) sin salir de esta ventana:
                  </p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className={claseEtiqueta}>Nombre *</label>
                      <input type="text" value={nuevoNombre} onChange={(e) => setNuevoNombre(e.target.value)} className={claseInput} placeholder="Ej. María" />
                    </div>
                    <div>
                      <label className={claseEtiqueta}>Apellido *</label>
                      <input type="text" value={nuevoApellido} onChange={(e) => setNuevoApellido(e.target.value)} className={claseInput} placeholder="Ej. Quispe Mamani" />
                    </div>
                    <div>
                      <label className={claseEtiqueta}>Correo electrónico *</label>
                      <input type="email" value={nuevoCorreo} onChange={(e) => setNuevoCorreo(e.target.value)} className={claseInput} placeholder="correo@ejemplo.com" />
                    </div>
                    <div>
                      <label className={claseEtiqueta}>Teléfono (opcional)</label>
                      <input type="text" value={nuevoTelefono} onChange={(e) => setNuevoTelefono(e.target.value)} className={claseInput} placeholder="7xxxxxxx" />
                    </div>
                    <div className="sm:col-span-2">
                      <label className={claseEtiqueta}>Dirección / Dónde vive (opcional)</label>
                      <input type="text" value={nuevaDireccion} onChange={(e) => setNuevaDireccion(e.target.value)} className={claseInput} placeholder="Zona, calle, número y referencia" />
                    </div>
                  </div>
                  <MapaSelectorUbicacion
                    lat={nuevaLat}
                    lng={nuevaLng}
                    onSelect={(lat, lng) => {
                      setNuevaLat(lat);
                      setNuevaLng(lng);
                    }}
                    altura="200px"
                  />
                  {errorNuevoDonante && (
                    <p role="alert" className="rounded-lg border border-error/30 bg-error-soft px-3 py-2 text-xs font-medium text-error">
                      {errorNuevoDonante}
                    </p>
                  )}
                  <div className="flex justify-end gap-2">
                    <button type="button" className={btnSecundario} onClick={() => setMostrarNuevoDonante(false)}>
                      Cancelar
                    </button>
                    <button type="button" className={btnPrimario} onClick={() => void registrarNuevoDonante()} disabled={creandoDonante}>
                      {creandoDonante ? 'Registrando…' : 'Guardar y seleccionar donante'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-3 space-y-3">
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="search"
                      value={busqueda}
                      onChange={(ev) => setBusqueda(ev.target.value)}
                      onKeyDown={(ev) => {
                        if (ev.key === 'Enter') {
                          ev.preventDefault();
                          void buscarDonante();
                        }
                      }}
                      placeholder="Nombre, apellido, correo o teléfono del donante"
                      aria-label="Buscar donante"
                      className={claseInput}
                    />
                    <button type="button" className={btnPrimario} onClick={() => void buscarDonante()} disabled={buscando}>
                      {buscando ? 'Buscando…' : 'Buscar'}
                    </button>
                  </div>
                  {errorBusqueda && <p className="text-xs font-medium text-error">{errorBusqueda}</p>}

                  {resultados && resultados.length === 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface-elevated px-4 py-3 text-sm text-text-muted">
                      <span>No se encontró ningún usuario con ese dato.</span>
                      <button
                        type="button"
                        onClick={() => setMostrarNuevoDonante(true)}
                        className="text-xs font-bold text-primary underline"
                      >
                        Registrar nuevo donante ahora
                      </button>
                    </div>
                  )}

                  {resultados && resultados.length > 0 && (
                    <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface-elevated">
                      {resultados.map((r) => {
                        const inactivo = r.estado !== 'Activo';
                        return (
                          <li key={r.id_usuario} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-text">
                                {r.nombre} {r.apellido}
                              </p>
                              <p className="truncate text-xs text-text-muted">
                                {r.correo}
                                {r.telefono ? ` · ${r.telefono}` : ''}
                                {r.direccion ? ` · 📍 ${r.direccion}` : ''}
                              </p>
                            </div>
                            {inactivo ? (
                              <span className="rounded-full bg-error-soft px-2.5 py-1 text-[10px] font-bold uppercase text-error">
                                Inactivo
                              </span>
                            ) : (
                              <button type="button" className={btnSecundario} onClick={() => seleccionarDonante(r)}>
                                Seleccionar
                              </button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
            </section>
          )}

          {mostrarFormulario && (
            <form id="form-donacion" onSubmit={enviar} noValidate className="space-y-6">
              {erroresServidor.length > 0 && (
                <div role="alert" className="rounded-2xl border border-error/30 bg-error-soft px-4 py-3 text-sm text-error">
                  <p className="font-bold">Revisa los siguientes datos:</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5">
                    {erroresServidor.map((msg, i) => (
                      <li key={i}>{msg}</li>
                    ))}
                  </ul>
                </div>
              )}

              <fieldset disabled={edicion}>
                <legend className={claseEtiqueta}>
                  {esPresencial ? '2. Tipo de donación *' : '1. Tipo de donación *'}
                </legend>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {TIPOS.map((t) => {
                    const activo = valores.tipo_donacion === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        disabled={edicion}
                        onClick={() => cambiar('tipo_donacion', t)}
                        className={`press flex items-center gap-3 rounded-2xl border px-4 py-3 text-left transition-all ${
                          activo
                            ? 'border-primary bg-primary-soft text-primary shadow-soft'
                            : 'border-border bg-surface text-text hover:border-accent/60'
                        }`}
                      >
                        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${activo ? 'bg-primary text-on-primary' : 'bg-surface-elevated text-text-muted'}`}>
                          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d={iconoTipo[t]} />
                          </svg>
                        </span>
                        <span className="font-display text-sm font-bold">{ETIQUETA_TIPO[t]}</span>
                      </button>
                    );
                  })}
                </div>
                <FieldError error={errores.tipo_donacion} touched={intento} />
              </fieldset>

              {valores.tipo_donacion && (
                <>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {(valores.tipo_donacion === 'ALIMENTO' || valores.tipo_donacion === 'MATERIAL') && (
                      <>
                        <Campo
                          errores={errores}
                          intento={intento}
                          campo="categoria_id"
                          etiqueta={valores.tipo_donacion === 'ALIMENTO' ? 'Tipo de alimento' : 'Tipo de material'}
                        >
                          <select
                            id="f-categoria_id"
                            value={valores.categoria_id}
                            onChange={(ev) => cambiar('categoria_id', ev.target.value)}
                            className={cls('categoria_id')}
                          >
                            <option value="">Selecciona…</option>
                            {categoriasDelTipo.map((c) => (
                              <option key={c.id_categoria} value={c.id_categoria}>
                                {c.nombre}
                              </option>
                            ))}
                          </select>
                        </Campo>

                        <Campo errores={errores} intento={intento} campo="nombre_item" etiqueta="Nombre del artículo (opcional)" requerido={false}>
                          <input
                            id="f-nombre_item"
                            type="text"
                            maxLength={120}
                            value={valores.nombre_item}
                            onChange={(ev) => cambiar('nombre_item', ev.target.value)}
                            placeholder={valores.tipo_donacion === 'ALIMENTO' ? 'Ej. Arroz grano de oro' : 'Ej. Frazadas polares'}
                            className={cls('nombre_item')}
                          />
                        </Campo>

                        <Campo errores={errores} intento={intento} campo="cantidad" etiqueta="Cantidad">
                          <input
                            id="f-cantidad"
                            type="number"
                            inputMode="decimal"
                            min={unidadElegida?.permite_decimales ? 0.01 : 1}
                            step={unidadElegida?.permite_decimales ? 0.01 : 1}
                            value={valores.cantidad}
                            onChange={(ev) => cambiar('cantidad', ev.target.value)}
                            className={cls('cantidad')}
                          />
                        </Campo>

                        <Campo errores={errores} intento={intento} campo="unidad_medida_id" etiqueta="Unidad de medida">
                          <select
                            id="f-unidad_medida_id"
                            value={valores.unidad_medida_id}
                            onChange={(ev) => cambiar('unidad_medida_id', ev.target.value)}
                            className={cls('unidad_medida_id')}
                          >
                            <option value="">Selecciona…</option>
                            {catalogos.unidades.map((u) => (
                              <option key={u.id_unidad} value={u.id_unidad}>
                                {u.nombre} ({u.codigo})
                              </option>
                            ))}
                          </select>
                        </Campo>
                      </>
                    )}

                    {valores.tipo_donacion === 'ALIMENTO' && (
                      <Campo errores={errores} intento={intento} campo="fecha_vencimiento" etiqueta="Fecha de vencimiento">
                        <input
                          id="f-fecha_vencimiento"
                          type="date"
                          min={edicion ? undefined : mananaBolivia()}
                          value={valores.fecha_vencimiento}
                          onChange={(ev) => cambiar('fecha_vencimiento', ev.target.value)}
                          className={cls('fecha_vencimiento')}
                        />
                      </Campo>
                    )}

                    {valores.tipo_donacion === 'MATERIAL' && (
                      <Campo errores={errores} intento={intento} campo="estado_material" etiqueta="Estado del material">
                        <select
                          id="f-estado_material"
                          value={valores.estado_material}
                          onChange={(ev) => cambiar('estado_material', ev.target.value as DonacionFormValores['estado_material'])}
                          className={cls('estado_material')}
                        >
                          <option value="">Selecciona…</option>
                          {catalogos.estados_material.map((m) => (
                            <option key={m} value={m}>
                              {ETIQUETA_ESTADO_MATERIAL[m]}
                            </option>
                          ))}
                        </select>
                      </Campo>
                    )}

                    {valores.tipo_donacion === 'ECONOMICO' && (
                      <>
                        <Campo errores={errores} intento={intento} campo="monto" etiqueta="Monto">
                          <input
                            id="f-monto"
                            type="number"
                            inputMode="decimal"
                            min={0.01}
                            step={0.01}
                            value={valores.monto}
                            onChange={(ev) => cambiar('monto', ev.target.value)}
                            className={cls('monto')}
                          />
                        </Campo>
                        <Campo errores={errores} intento={intento} campo="moneda_codigo" etiqueta="Moneda">
                          <select
                            id="f-moneda_codigo"
                            value={valores.moneda_codigo}
                            onChange={(ev) => cambiar('moneda_codigo', ev.target.value as DonacionFormValores['moneda_codigo'])}
                            className={cls('moneda_codigo')}
                          >
                            {catalogos.monedas.map((m) => (
                              <option key={m} value={m}>
                                {m === 'BOB' ? 'Bolivianos (BOB)' : 'Dólares (USD)'}
                              </option>
                            ))}
                          </select>
                        </Campo>
                        <Campo errores={errores} intento={intento} campo="metodo_pago" etiqueta="Método de pago">
                          <select
                            id="f-metodo_pago"
                            value={valores.metodo_pago}
                            onChange={(ev) => cambiar('metodo_pago', ev.target.value as DonacionFormValores['metodo_pago'])}
                            className={cls('metodo_pago')}
                          >
                            <option value="">Selecciona…</option>
                            {catalogos.metodos_pago.map((m) => (
                              <option key={m} value={m}>
                                {ETIQUETA_METODO_PAGO[m]}
                              </option>
                            ))}
                          </select>
                        </Campo>
                        <Campo errores={errores} intento={intento} campo="referencia_pago" etiqueta="N.º de operación / referencia (opcional)" requerido={false}>
                          <input
                            id="f-referencia_pago"
                            type="text"
                            maxLength={80}
                            value={valores.referencia_pago}
                            onChange={(ev) => cambiar('referencia_pago', ev.target.value)}
                            placeholder="Ej. N.º de operación del QR, transferencia o depósito"
                            className={cls('referencia_pago')}
                          />
                        </Campo>
                      </>
                    )}
                  </div>

                  <Campo errores={errores} intento={intento} campo="descripcion" etiqueta="Descripción (opcional)" requerido={false}>
                    <textarea
                      id="f-descripcion"
                      rows={2}
                      maxLength={1000}
                      value={valores.descripcion}
                      onChange={(ev) => cambiar('descripcion', ev.target.value)}
                      placeholder="Detalles que ayuden a identificar o entregar la donación"
                      className={cls('descripcion')}
                    />
                  </Campo>

                  <div>
                    <label htmlFor="f-campana_id" className={claseEtiqueta}>
                      Destino de la donación
                    </label>
                    {campanas.length === 0 ? (
                      <p className="rounded-xl border border-border bg-surface px-3 py-2.5 text-sm text-text-muted">
                        No hay campañas activas. La donación ingresará directamente al inventario general.
                      </p>
                    ) : (
                      <select
                        id="f-campana_id"
                        value={valores.campana_id}
                        onChange={(ev) => {
                          cambiar('campana_id', ev.target.value);
                          if (ev.target.value) setSolicitudAyudaId('');
                        }}
                        className={claseInput}
                      >
                        <option value="">📦 Directo al Inventario General (almacén central)</option>
                        {campanas.map((c) => (
                          <option key={c.id_campana} value={c.id_campana}>
                            🎯 Campaña: {c.nombre} ({formatoFecha(c.fecha_inicio)} – {formatoFecha(c.fecha_fin)})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {!edicion && esAdmin && valores.requiere_recojo && !valores.campana_id && solicitudesAyuda.length > 0 && (
                    <div>
                      <label htmlFor="f-solicitud_ayuda_id" className={claseEtiqueta}>
                        Asociar actividad de recojo a solicitud de ayuda (opcional)
                      </label>
                      <select
                        id="f-solicitud_ayuda_id"
                        value={solicitudAyudaId}
                        onChange={(ev) => setSolicitudAyudaId(ev.target.value)}
                        className={claseInput}
                      >
                        <option value="">Sin solicitud vinculada (tipo Almacén / Inventario)</option>
                        {solicitudesAyuda.map((s) => (
                          <option key={s.id_solicitud} value={s.id_solicitud}>
                            🤝 {s.codigo} · {s.beneficiario_nombre} ({s.estado} · {s.tipo_ayuda})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <section className="rounded-2xl border border-border bg-surface p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className={claseTituloSeccion}>Fotografías de evidencia (opcional, hasta 5)</p>
                        <p className="text-xs text-text-muted">Adjunta fotos de los productos o comprobantes (JPG, PNG o WEBP, máx. 5 MB).</p>
                      </div>
                      <label className="press cursor-pointer rounded-xl border border-border bg-surface-elevated px-3.5 py-2 text-xs font-bold text-text hover:border-primary hover:text-primary">
                        📷 Seleccionar fotos
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          multiple
                          className="hidden"
                          onChange={(e) => alElegirFotos(e.target.files)}
                        />
                      </label>
                    </div>
                    {fotos.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {fotos.map((f, idx) => (
                          <div key={`${f.name}-${idx}`} className="flex items-center gap-2 rounded-xl border border-border bg-surface-elevated px-3 py-1.5 text-xs">
                            <span className="max-w-[160px] truncate font-medium text-text">{f.name}</span>
                            <button
                              type="button"
                              onClick={() => quitarFoto(idx)}
                              className="font-bold text-error hover:underline"
                              aria-label="Quitar foto"
                            >
                              ×
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {esPresencial && !edicion && (
                    <section className="rounded-2xl border border-border bg-surface p-4 space-y-4">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className={claseTituloSeccion}>
                            {valores.tipo_donacion === 'ECONOMICO' ? 'Confirmar recepción inmediata del dinero' : 'Ingresar directamente al almacén (Inventario)'}
                          </p>
                          <p className="text-xs text-text-muted">
                            {valores.tipo_donacion === 'ECONOMICO'
                              ? 'Registra el dinero como recibido y disponible en caja de inmediato.'
                              : 'Al guardar, los bienes pasan automáticamente al almacén con su estante asignado.'}
                          </p>
                        </div>
                        <input
                          type="checkbox"
                          checked={valores.ingresar_almacen}
                          onChange={(e) => cambiar('ingresar_almacen', e.target.checked)}
                          className="h-5 w-5 accent-primary"
                        />
                      </div>

                      {valores.ingresar_almacen && valores.tipo_donacion !== 'ECONOMICO' && (
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label htmlFor="f-id_estante" className={claseEtiqueta}>Estante en almacén</label>
                            <select
                              id="f-id_estante"
                              value={valores.id_estante}
                              onChange={(e) => cambiar('id_estante', e.target.value)}
                              className={claseInput}
                            >
                              <option value="">Almacén general (sin estante específico)</option>
                              {estantesFiltrados.map((est) => (
                                <option key={est.id_estante} value={est.id_estante}>
                                  {est.codigo} · {est.pasillo} · {est.nivel} — {est.nombre}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label htmlFor="f-posicion_detalle" className={claseEtiqueta}>Posición / Caja / Referencia (opcional)</label>
                            <input
                              id="f-posicion_detalle"
                              type="text"
                              maxLength={80}
                              value={valores.posicion_detalle}
                              onChange={(e) => cambiar('posicion_detalle', e.target.value)}
                              placeholder="Ej. Caja #4, lado derecho"
                              className={claseInput}
                            />
                          </div>
                        </div>
                      )}
                    </section>
                  )}

                  {!edicion && (
                    <section className="rounded-2xl border border-primary/25 bg-surface p-4 space-y-4">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className={claseTituloSeccion}>
                            {esPresencial
                              ? 'Recojo a domicilio por voluntario (Mapa y Transporte Bolivia)'
                              : 'Solicitar recojo por voluntario (Mapa)'}
                          </p>
                          <p className="text-xs text-text-muted">
                            {esPresencial
                              ? 'Actívalo si un voluntario recogerá la donación. Puedes usar la casa del donante o cualquier otra dirección.'
                              : 'Actívalo si necesitas que un voluntario pase a recoger tu donación en tu casa o en otra dirección.'}
                          </p>
                        </div>
                        <input
                          type="checkbox"
                          checked={valores.requiere_recojo}
                          onChange={(e) => cambiar('requiere_recojo', e.target.checked)}
                          className="h-5 w-5 accent-primary"
                        />
                      </div>

                      {valores.requiere_recojo && (
                        <div className="space-y-4 border-t border-border pt-4">
                          {/* Selector: Casa registrada vs Otra dirección */}
                          <div className="rounded-xl border border-border bg-surface-elevated p-3 space-y-2">
                            <p className={claseEtiqueta}>¿Dónde se recogerá la donación?</p>
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              <button
                                type="button"
                                onClick={() => cambiarOrigenDireccion('CASA')}
                                disabled={!ubicacionCasa || (!ubicacionCasa.direccion && ubicacionCasa.lat === null)}
                                className={`flex items-start gap-2 rounded-xl border p-3 text-left text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                                  origenDireccion === 'CASA'
                                    ? 'border-primary bg-primary-soft text-text'
                                    : 'border-border bg-surface text-text-muted hover:text-text'
                                }`}
                              >
                                <span className="text-base">🏠</span>
                                <span>
                                  <strong className="block text-text">Dirección registrada (Casa)</strong>
                                  <span className="line-clamp-1 text-[11px] text-text-muted">
                                    {ubicacionCasa?.direccion || (ubicacionCasa?.lat !== null && ubicacionCasa?.lat !== undefined ? 'Ubicación guardada en mapa' : 'Sin dirección guardada en perfil')}
                                  </span>
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => cambiarOrigenDireccion('OTRA')}
                                className={`flex items-start gap-2 rounded-xl border p-3 text-left text-xs transition-colors ${
                                  origenDireccion === 'OTRA'
                                    ? 'border-primary bg-primary-soft text-text'
                                    : 'border-border bg-surface text-text-muted hover:text-text'
                                }`}
                              >
                                <span className="text-base">📍</span>
                                <span>
                                  <strong className="block text-text">Otra dirección de recojo</strong>
                                  <span className="text-[11px] text-text-muted">
                                    Trabajo, domicilio de familiar o punto distinto
                                  </span>
                                </span>
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            {esPresencial && <p className="sm:col-span-2 text-xs text-text-muted">El recojo quedará disponible para que un voluntario lo acepte. El voluntario actualizará su avance desde su panel.</p>}

                            <div className="sm:col-span-2">
                              <Campo
                                errores={errores}
                                intento={intento}
                                campo="recojo_direccion"
                                etiqueta={origenDireccion === 'CASA' ? 'Dirección de recojo (Casa)' : 'Otra dirección exacta de recojo'}
                              >
                                <input
                                  id="f-recojo_direccion"
                                  type="text"
                                  maxLength={255}
                                  value={valores.recojo_direccion}
                                  onChange={(e) => cambiar('recojo_direccion', e.target.value)}
                                  placeholder="Ej. Zona Miraflores, Av. Saavedra #1450, puerta verde"
                                  className={cls('recojo_direccion')}
                                />
                              </Campo>
                            </div>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:col-span-2 rounded-xl border border-primary/20 bg-surface-elevated p-3">
                              <div>
                                <label htmlFor="f-recojo_fecha" className={claseEtiqueta}>Fecha en que estarás presente *</label>
                                <input id="f-recojo_fecha" type="date" min={mananaBolivia()} value={valores.recojo_fecha} onChange={(e) => cambiar('recojo_fecha', e.target.value)} className={cls('recojo_fecha')} />
                                <FieldError error={errores.recojo_fecha} touched={intento} />
                              </div>
                              <div>
                                <label htmlFor="f-recojo_hora_inicio" className={claseEtiqueta}>Disponible desde *</label>
                                <input id="f-recojo_hora_inicio" type="time" value={valores.recojo_hora_inicio} onChange={(e) => cambiar('recojo_hora_inicio', e.target.value)} className={claseInput} />
                                <FieldError error={errores.recojo_hora_inicio} touched={intento} />
                              </div>
                              <div>
                                <label htmlFor="f-recojo_hora_fin" className={claseEtiqueta}>Disponible hasta *</label>
                                <input id="f-recojo_hora_fin" type="time" value={valores.recojo_hora_fin} onChange={(e) => cambiar('recojo_hora_fin', e.target.value)} className={claseInput} />
                                <FieldError error={errores.recojo_hora_fin} touched={intento} />
                              </div>
                              <p className="sm:col-span-3 text-xs text-text-muted">El voluntario coordinará el recojo dentro de este horario. Asegúrate de que alguien pueda entregar la donación.</p>
                            </div>

                            <div className="sm:col-span-2">
                              <MapaSelectorUbicacion
                                lat={valores.recojo_latitud}
                                lng={valores.recojo_longitud}
                                onSelect={(lat, lng) => {
                                  setValores((prev) => ({ ...prev, recojo_latitud: lat, recojo_longitud: lng }));
                                }}
                                altura="220px"
                              />
                            </div>

                            <Campo errores={errores} intento={intento} campo="recojo_descripcion_carga" etiqueta="¿Qué es la donación? (para elegir transporte)">
                              <input
                                id="f-recojo_descripcion_carga"
                                type="text"
                                maxLength={255}
                                value={valores.recojo_descripcion_carga}
                                onChange={(e) => cambiar('recojo_descripcion_carga', e.target.value)}
                                placeholder="Ej. 3 bolsas grandes de ropa y 2 cajas de alimentos"
                                className={cls('recojo_descripcion_carga')}
                              />
                            </Campo>

                            <div>
                              <label htmlFor="f-recojo_tamano_carga" className={claseEtiqueta}>Tamaño / Peso de la carga *</label>
                              <select
                                id="f-recojo_tamano_carga"
                                value={valores.recojo_tamano_carga}
                                onChange={(e) => cambiar('recojo_tamano_carga', e.target.value as TamanoCarga)}
                                className={claseInput}
                              >
                                {(['PEQUENO', 'MEDIANO', 'GRANDE_PESADO'] as TamanoCarga[]).map((tm) => (
                                  <option key={tm} value={tm}>{ETIQUETA_TAMANO_CARGA[tm]}</option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label htmlFor="f-recojo_voluntarios_requeridos" className={claseEtiqueta}>Voluntarios necesarios *</label>
                              <input
                                id="f-recojo_voluntarios_requeridos"
                                type="number"
                                min={MINIMOS_VOLUNTARIOS[valores.recojo_tamano_carga]}
                                max="10"
                                step="1"
                                required
                                value={valores.recojo_voluntarios_requeridos}
                                onChange={(e) => cambiar('recojo_voluntarios_requeridos', Number(e.target.value))}
                                className={cls('recojo_voluntarios_requeridos')}
                              />
                              <FieldError error={errores.recojo_voluntarios_requeridos} touched={intento} />
                              <p className="mt-1 text-[11px] text-text-muted">
                                Mínimo sugerido: {MINIMOS_VOLUNTARIOS[valores.recojo_tamano_carga]} para esta carga.
                              </p>
                            </div>
                          </div>

                          {valores.recojo_tamano_carga === 'GRANDE_PESADO' && (
                            <p className="rounded-xl border border-warning/40 bg-warning-soft px-3 py-2 text-xs font-semibold text-warning">
                              ⚠️ Carga grande o pesada: la asociación coordinará vehículo o camión para el recojo.
                            </p>
                          )}

                          {!esSoloVoluntario ? (
                            <p className="rounded-xl border border-border bg-surface-elevated px-3 py-2.5 text-xs text-text-muted">
                              ℹ️ El medio de transporte, el gasto real de pasajes y el estado del recojo (<strong>En camino → Recogida → Entregada en almacén</strong>) serán registrados directamente por el <strong>voluntario</strong> que vaya a recoger la donación.
                            </p>
                          ) : (
                            <>
                              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                <div className="sm:col-span-2">
                                  <label htmlFor="f-recojo_tipo_transporte" className={claseEtiqueta}>Medio de transporte (Tarifas Bolivia)</label>
                                  <select
                                    id="f-recojo_tipo_transporte"
                                    value={valores.recojo_tipo_transporte}
                                    onChange={(e) => cambiarTransporte(e.target.value as TipoTransporteRecojo)}
                                    className={claseInput}
                                  >
                                    {catalogos.tarifas_transporte.map((t) => (
                                      <option key={t.tipo} value={t.tipo}>
                                        {t.etiqueta} {t.sin_costo ? '— 0 Bs (sin pasaje)' : `— Ref. ${t.tarifa_sugerida_bob.toFixed(2)} Bs`}
                                      </option>
                                    ))}
                                  </select>
                                  <p className="mt-1 text-[11px] text-text-muted">
                                    {catalogos.tarifas_transporte.find((t) => t.tipo === valores.recojo_tipo_transporte)?.nota}
                                  </p>
                                </div>

                                <div>
                                  <label htmlFor="f-recojo_costo_bob" className={claseEtiqueta}>Gasto total transporte (Bs)</label>
                                  <div className="flex gap-1.5">
                                    <input
                                      id="f-recojo_costo_bob"
                                      type="number"
                                      min={0}
                                      step={0.5}
                                      disabled={transporteSinCosto}
                                      value={valores.recojo_costo_bob}
                                      onChange={(e) => cambiar('recojo_costo_bob', e.target.value)}
                                      className={cls('recojo_costo_bob')}
                                    />
                                    {!transporteSinCosto && (
                                      <button
                                        type="button"
                                        title="Multiplicar por 2 (ida y vuelta)"
                                        onClick={() => {
                                          const baseTarifa = catalogos.tarifas_transporte.find((t) => t.tipo === valores.recojo_tipo_transporte)?.tarifa_sugerida_bob ?? 0;
                                          const actual = Number(valores.recojo_costo_bob) || baseTarifa;
                                          cambiar('recojo_costo_bob', (actual * 2).toFixed(2));
                                        }}
                                        className="shrink-0 rounded-xl border border-border bg-surface-elevated px-2.5 text-xs font-bold text-primary hover:bg-primary-soft"
                                      >
                                        ×2
                                      </button>
                                    )}
                                  </div>
                                  <FieldError error={errores.recojo_costo_bob} touched={intento} />
                                </div>
                              </div>

                              {!transporteSinCosto && Number(valores.recojo_costo_bob) > 0 && (
                                <div className="rounded-xl border border-border bg-surface-elevated p-3 space-y-2">
                                  <p className={claseEtiqueta}>¿Quién cubrirá el gasto de transporte? *</p>
                                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                    <label className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-xs ${valores.recojo_financiado_por === 'DONANTE' ? 'border-primary bg-primary-soft' : 'border-border bg-surface'}`}>
                                      <input
                                        type="radio"
                                        name="financiado_por"
                                        checked={valores.recojo_financiado_por === 'DONANTE'}
                                        onChange={() => cambiar('recojo_financiado_por', 'DONANTE' as FinanciadoPor)}
                                        className="mt-0.5 accent-primary"
                                      />
                                      <span>
                                        <strong className="block text-text">Lo cubre el donante</strong>
                                        <span className="text-text-muted">Queda registrado sin descontar de la caja de la asociación.</span>
                                      </span>
                                    </label>
                                    <label className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-xs ${valores.recojo_financiado_por === 'ASOCIACION' ? 'border-primary bg-primary-soft' : 'border-border bg-surface'}`}>
                                      <input
                                        type="radio"
                                        name="financiado_por"
                                        checked={valores.recojo_financiado_por === 'ASOCIACION'}
                                        onChange={() => cambiar('recojo_financiado_por', 'ASOCIACION' as FinanciadoPor)}
                                        className="mt-0.5 accent-primary"
                                      />
                                      <span>
                                        <strong className="block text-text">Lo cubre la asociación (sujeto a saldo disponible)</strong>
                                        <span className="text-text-muted">Se descuenta del fondo en BOB con descripción "Pasaje para recojo...".</span>
                                      </span>
                                    </label>
                                  </div>
                                  <FieldError error={errores.recojo_financiado_por} touched={intento} />
                                </div>
                              )}
                            </>
                          )}

                          <div>
                            <label htmlFor="f-recojo_observaciones" className={claseEtiqueta}>Indicaciones adicionales para el voluntario (opcional)</label>
                            <input
                              id="f-recojo_observaciones"
                              type="text"
                              maxLength={1000}
                              value={valores.recojo_observaciones}
                              onChange={(e) => cambiar('recojo_observaciones', e.target.value)}
                              placeholder="Ej. Disponible de 14:00 a 18:00, tocar timbre azul..."
                              className={claseInput}
                            />
                          </div>
                        </div>
                      )}
                    </section>
                  )}
                </>
              )}
            </form>
          )}
        </>
      )}
    </ModalBase>
  );
};

export default DonacionFormModal;