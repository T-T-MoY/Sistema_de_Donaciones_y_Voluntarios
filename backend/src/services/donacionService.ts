// src/services/donacionService.ts
import bcrypt from 'bcrypt';
import crypto from 'crypto';
import { AppError } from '../utils/AppError';
import { conTransaccion, donacionRepository as repo } from '../repositories/donacionRepository';
import {
  DonacionValidationError,
  fechaHoyBolivia,
  redondear2,
  validarAsignacion,
  validarDonacion,
  validarDonanteRapido,
  validarEstante,
  validarFiltrosAsignacion,
  validarFiltrosDonacion,
  validarIdPositivo,
  validarMotivo,
} from '../validators/donacionValidator';
import { campanasIntegracion, solicitudesIntegracion } from './donacionIntegraciones';
import { campanaRepository } from '../repositories/campanaRepository';
import { disponibilidadRepository } from '../repositories/disponibilidadRepository';
import { donacionNotificador } from './donacionNotificador';
import { notificacionService } from './notificacionService';
import { pool } from '../config/database';
import {
  ESTADOS_RECOJO,
  FINANCIADO_POR,
  TARIFAS_TRANSPORTE_BOLIVIA,
  TIPOS_TRANSPORTE_RECOJO,
  TRANSPORTES_SIN_COSTO,
} from '../models/donacionModel';
import type {
  ActorDonacion,
  AsignacionItem,
  CatalogosDonacion,
  DonacionDetalle,
  DonacionListaItem,
  DonacionNormalizada,
  EntregaPendienteItem,
  EstadoDonacion,
  EstadoRecojo,
  FinanciadoPor,
  GastoRecojoItem,
  Modalidad,
  Paginado,
  ReporteDonaciones,
  ResumenReporte,
  TipoTransporteRecojo,
} from '../models/donacionModel';

type Cuerpo = Record<string, unknown>;
const cuerpo = (b: unknown): Cuerpo => (b && typeof b === 'object' ? (b as Cuerpo) : {});

const MAX_FILAS_REPORTE = 5000;

export const estadoSegunAsignacion = (cantidad: number, asignada: number): EstadoDonacion => {
  const c = Math.round(cantidad * 100);
  const a = Math.round(asignada * 100);
  if (a <= 0) return 'REGISTRADA';
  return a < c ? 'ASIGNADA_PARCIAL' : 'ASIGNADA_TOTAL';
};

const formato = (n: number): string =>
  n.toLocaleString('es-BO', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

const unidadDe = (d: DonacionNormalizada, cat: CatalogosDonacion): string =>
  d.tipo_donacion === 'ECONOMICO'
    ? d.moneda_codigo ?? ''
    : cat.unidades.find((u) => u.id_unidad === d.unidad_medida_id)?.codigo ?? '';

const resumenDe = (d: DonacionNormalizada, cat: CatalogosDonacion): string => {
  const tipo = { ALIMENTO: 'Alimento', MATERIAL: 'Material', ECONOMICO: 'Económica' }[d.tipo_donacion];
  return `${tipo}: ${formato(d.cantidad)} ${unidadDe(d, cat)}`.trim();
};

const tieneRol = (actor: ActorDonacion, rol: ActorDonacion['rol']): boolean =>
  (actor.roles?.length ? actor.roles : [actor.rol]).includes(rol);

const asegurarCuentaActiva = async (actor: ActorDonacion): Promise<void> => {
  const u = await repo.obtenerUsuario(actor.id_usuario);
  if (!u || u.estado !== 'Activo') {
    throw new AppError('Tu cuenta no está activa. No puedes realizar esta operación.', 403);
  }
};

const validarCampana = async (idCampana: number | null): Promise<void> => {
  if (idCampana === null) return;
  if (!(await campanasIntegracion.estaActiva(idCampana))) {
    throw new DonacionValidationError([
      'La campaña seleccionada no existe o ya no está activa. Elige otra o continúa sin campaña.',
    ]);
  }
};

const construirTextoUbicacion = (
  estante: { codigo: string; pasillo: string; nivel: string; nombre: string } | null,
  posicion: string | null
): string => {
  if (!estante) return posicion ? `Almacén general · ${posicion}` : 'Almacén general de la asociación';
  const base = `${estante.codigo} · ${estante.pasillo} · ${estante.nivel} (${estante.nombre})`;
  return posicion ? `${base} — ${posicion}` : base;
};

const esSoloBeneficiarioParaItem = (actor: ActorDonacion, i: DonacionListaItem): boolean => {
  const roles = actor.roles?.length ? actor.roles : [actor.rol];
  if (roles.includes('Administrador') || roles.includes('Voluntario')) return false;
  if (i.donante_usuario_id === actor.id_usuario) return false;
  return roles.includes('Beneficiario');
};

const aplicarPrivacidadLista = (actor: ActorDonacion, i: DonacionListaItem): DonacionListaItem => {
  if (!esSoloBeneficiarioParaItem(actor, i)) return i;
  return {
    ...i,
    cantidad: i.cantidad_beneficiario ?? 0,
    descripcion: null,
    donante_usuario_id: null,
    donante_nombre: null,
    voluntario_usuario_id: null,
    voluntario_nombre: null,
    cantidad_asignada: null,
    cantidad_recibida: 0,
    saldo: null,
  };
};

const aplicarPrivacidadDetalle = (actor: ActorDonacion, d: DonacionDetalle): DonacionDetalle => {
  if (esSoloBeneficiarioParaItem(actor, d)) {
    return {
      ...(aplicarPrivacidadLista(actor, d) as DonacionDetalle),
      registrado_por_usuario_id: null,
      registrado_por_nombre: null,
      voluntario_nombre: null,
      motivo_anulacion: null,
      nombre_item: d.nombre_item,
      monto: null,
      metodo_pago: null,
      referencia_pago: null,
      recojo: null,
      comprobante: null,
    };
  }
  if (d.es_anonima && d.modalidad === 'ONLINE') {
    return {
      ...d,
      registrado_por_usuario_id: null,
      registrado_por_nombre: 'Confidencial (Donación web anónima)',
    };
  }
  return d;
};

export const donacionService = {
  async listarFotos(actor: ActorDonacion, id: unknown) {
    const donacion = await this.obtener(actor, id);
    return repo.listarFotos(donacion.id_donacion);
  },

  async foto(actor: ActorDonacion, id: unknown, fotoId: unknown) {
    const donacion = await this.obtener(actor, id);
    const foto = await repo.obtenerFoto(donacion.id_donacion, validarIdPositivo(fotoId, 'foto'));
    if (!foto) throw new AppError('La fotografía no existe.', 404);
    return foto;
  },

  async registrarFotos(actor: ActorDonacion, id: unknown, files: Express.Multer.File[]) {
    await asegurarCuentaActiva(actor);
    const donacion = await this.obtener(actor, id);
    if (!files.length) throw new AppError('Selecciona al menos una fotografía.', 400);
    if (files.length > 5) throw new AppError('Puedes adjuntar hasta 5 fotografías por operación.', 400);
    const fs = await import('fs/promises');
    const path = await import('path');
    const base = path.resolve(process.cwd(), 'storage', 'donaciones');
    await fs.mkdir(base, { recursive: true });
    const guardadas: Array<{ nombre_original: string; mime_type: string; tamanio_bytes: number; url: string }> = [];
    for (const file of files) {
      const firma = file.buffer;
      const jpegReal = firma.length >= 3 && firma[0] === 0xff && firma[1] === 0xd8 && firma[2] === 0xff;
      const pngReal = firma.length >= 8 && firma.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
      const webpReal = firma.length >= 12 && firma.toString('ascii', 0, 4) === 'RIFF' && firma.toString('ascii', 8, 12) === 'WEBP';
      const mimeReal = jpegReal ? 'image/jpeg' : pngReal ? 'image/png' : webpReal ? 'image/webp' : '';
      if (!mimeReal || mimeReal !== file.mimetype || file.size > 5 * 1024 * 1024) {
        throw new AppError('Solo se permiten imágenes JPG, PNG o WEBP válidas de hasta 5 MB.', 400);
      }
      const extension = mimeReal === 'image/jpeg' ? '.jpg' : mimeReal === 'image/png' ? '.png' : '.webp';
      const key = `${crypto.randomUUID()}${extension}`;
      await fs.writeFile(path.join(base, key), file.buffer, { flag: 'wx' });
      const row = await repo.insertarFoto({
        id_donacion: donacion.id_donacion,
        nombre_original: file.originalname.slice(0, 255),
        clave_almacenamiento: key,
        mime_type: file.mimetype,
        tamanio_bytes: file.size,
        usuario_id: actor.id_usuario,
      });
      guardadas.push({ ...row, url: `/api/donaciones/${donacion.id_donacion}/fotos/${row.id_foto}` });
    }

    // Sincronizar las fotos reales de la donación con sus actividades de recolección vinculadas
    try {
      const { rows: actsVinculadas } = await pool.query(
        `SELECT id_actividad FROM actividad WHERE id_donacion = $1 AND estado <> 'Cancelada'`,
        [donacion.id_donacion]
      );
      if (actsVinculadas.length > 0) {
        const baseAct = path.resolve(process.cwd(), 'storage', 'actividades');
        await fs.mkdir(baseAct, { recursive: true });

        for (const actRow of actsVinculadas) {
          const idAct = Number(actRow.id_actividad);
          const { rows: placeholders } = await pool.query(
            `SELECT id_foto, clave_almacenamiento FROM actividad_foto
             WHERE id_actividad = $1 AND nombre_original = 'recojo-domicilio-predeterminada.png'`,
            [idAct]
          );
          for (const ph of placeholders) {
            await campanaRepository.eliminarFotoActividad(idAct, Number(ph.id_foto));
            await fs.unlink(path.join(baseAct, ph.clave_almacenamiento)).catch(() => undefined);
          }

          for (const file of files) {
            const ext = file.mimetype === 'image/jpeg' ? '.jpg' : file.mimetype === 'image/png' ? '.png' : '.webp';
            const claveAct = `${crypto.randomUUID()}${ext}`;
            await fs.writeFile(path.join(baseAct, claveAct), file.buffer, { flag: 'wx' });
            await campanaRepository.insertarFotoActividad({
              id_actividad: idAct,
              nombre_original: file.originalname.slice(0, 255),
              clave_almacenamiento: claveAct,
              mime_type: file.mimetype,
              tamanio_bytes: file.size,
              usuario_id: actor.id_usuario,
            });
          }
        }
      }
    } catch (syncErr) {
      console.warn('⚠️ No se pudieron sincronizar fotos de donación con su actividad:', syncErr);
    }

    return guardadas;
  },

  listarInventario: () => repo.listarInventario(),
  listarEstantes: () => repo.listarEstantes(),

  async crearEstante(actor: ActorDonacion, body: unknown) {
    await asegurarCuentaActiva(actor);
    if (!tieneRol(actor, 'Administrador')) throw new AppError('Solo un administrador puede crear estantes.', 403);
    const datos = validarEstante(cuerpo(body));
    try {
      return await repo.crearEstante(datos);
    } catch (e: unknown) {
      const code = (e as { code?: string })?.code;
      if (code === '23505') throw new AppError(`Ya existe un estante con el código ${datos.codigo}.`, 409);
      throw e;
    }
  },

  async reubicarInventario(actor: ActorDonacion, id: unknown, body: unknown) {
    await asegurarCuentaActiva(actor);
    if (!tieneRol(actor, 'Administrador')) throw new AppError('Solo un administrador puede reubicar existencias.', 403);
    const idInv = validarIdPositivo(id, 'la partida de inventario');
    const b = cuerpo(body);
    const idEstante = b.id_estante ? validarIdPositivo(b.id_estante, 'el estante') : null;
    const posicion = typeof b.posicion_detalle === 'string' ? b.posicion_detalle.trim().slice(0, 80) : null;
    const estante = idEstante ? await repo.obtenerEstante(idEstante) : null;
    if (idEstante && !estante) throw new AppError('El estante seleccionado no existe o está inactivo.', 404);
    const ubicacionTexto = construirTextoUbicacion(estante, posicion || null);
    const actualizado = await repo.actualizarUbicacionInventario(idInv, idEstante, posicion || null, ubicacionTexto);
    if (!actualizado) throw new AppError('La partida de inventario no existe.', 404);
    return { mensaje: 'Ubicación actualizada en almacén.', ...actualizado };
  },

  catalogos: (): Promise<CatalogosDonacion> => repo.catalogos(),
  campanasActivas: () => campanasIntegracion.listarActivas(),
  voluntariosRecojo: () => repo.listarVoluntariosRecojo(),

  async miUbicacion(actor: ActorDonacion) {
    const don = await repo.obtenerDonante(actor.id_usuario);
    return {
      direccion: don?.direccion ?? null,
      ubi_latitud: don?.ubi_latitud ?? null,
      ubi_longitud: don?.ubi_longitud ?? null,
    };
  },

  beneficiariosAsignables: () => repo.beneficiariosAsignables(),
  listarRecojosMapa: (actor: ActorDonacion) => repo.listarRecojosMapa(actor),
  obtenerFondoEconomico: () => repo.obtenerFondoEconomico(),
  listarGastosRecojo: (query: unknown) => {
    const q = cuerpo(query);
    return repo.listarGastosRecojo(
      typeof q.desde === 'string' && q.desde ? q.desde : undefined,
      typeof q.hasta === 'string' && q.hasta ? q.hasta : undefined
    );
  },

  async buscarDonantes(q: unknown) {
    const texto = String(q ?? '').trim();
    if (texto.length < 3) throw new AppError('Ingresa al menos 3 caracteres para buscar un donante.', 400);
    return repo.buscarDonantes(texto.slice(0, 80));
  },

  async crearDonanteRapido(actor: ActorDonacion, body: unknown) {
    await asegurarCuentaActiva(actor);
    if (!tieneRol(actor, 'Administrador') && !tieneRol(actor, 'Voluntario')) {
      throw new AppError('No tienes permisos para registrar donantes.', 403);
    }
    const datos = validarDonanteRapido(cuerpo(body));
    const passwordTemp = crypto.randomBytes(10).toString('hex');
    const passwordHash = await bcrypt.hash(passwordTemp, 10);

    const donante = await conTransaccion((c) =>
      repo.crearDonanteRapido(c, { ...datos, passwordHash })
    );
    return { mensaje: 'Donante registrado y seleccionado.', donante };
  },

  async registrarPropia(actor: ActorDonacion, body: unknown) {
    await asegurarCuentaActiva(actor);
    const b = cuerpo(body);
    const esAnonima = b.es_anonima === true || b.es_anonima === 'true';
    return this.registrar({
      actor,
      body: b,
      modalidad: 'ONLINE',
      donanteId: esAnonima ? null : actor.id_usuario,
      voluntarioId: null,
    });
  },

  /**
   * Donación pública anónima desde el botón "Ayúdanos" (sin login).
   * Solo aportes económicos trazables con captura de comprobante obligatoria.
   */
  async registrarPublicaEconomica(body: unknown, file?: Express.Multer.File) {
    const b = cuerpo(body);

    const metodoRaw = String(b.metodo_pago ?? '').trim().toUpperCase();
    if (!['QR', 'TRANSFERENCIA', 'DEPOSITO'].includes(metodoRaw)) {
      throw new AppError('En el portal público solo se aceptan aportes por QR, Transferencia o Depósito.', 400);
    }

    const referencia = String(b.referencia_pago ?? '').trim();
    if (referencia.length < 3 || referencia.length > 80) {
      throw new AppError('Ingresa el N.º de operación o referencia del comprobante (entre 3 y 80 caracteres).', 400);
    }

    if (!file || !file.buffer?.length) {
      throw new AppError('Debes adjuntar la captura o fotografía del comprobante de pago.', 400);
    }

    const firma = file.buffer;
    const jpegReal = firma.length >= 3 && firma[0] === 0xff && firma[1] === 0xd8 && firma[2] === 0xff;
    const pngReal = firma.length >= 8 && firma.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    const webpReal = firma.length >= 12 && firma.toString('ascii', 0, 4) === 'RIFF' && firma.toString('ascii', 8, 12) === 'WEBP';
    const mimeReal = jpegReal ? 'image/jpeg' : pngReal ? 'image/png' : webpReal ? 'image/webp' : '';
    if (!mimeReal || mimeReal !== file.mimetype || file.size > 5 * 1024 * 1024) {
      throw new AppError('El comprobante debe ser una imagen válida JPG, PNG o WEBP de hasta 5 MB.', 400);
    }

    const catalogos = await repo.catalogos();
    const datos = validarDonacion(
      {
        tipo_donacion: 'ECONOMICO',
        es_anonima: true,
        monto: b.monto,
        moneda_codigo: b.moneda_codigo || 'BOB',
        metodo_pago: metodoRaw,
        referencia_pago: referencia,
        campana_id: b.campana_id || null,
        descripcion: b.descripcion || 'Aporte anónimo recibido desde el botón Ayúdanos (pendiente de verificación).',
      },
      catalogos
    );
    await validarCampana(datos.campana_id);

    const creada = await conTransaccion(async (c) => {
      const portalUserId = await repo.obtenerOCrearUsuarioPortalPublico(c);

      const { id_donacion, codigo } = await repo.insertarDonacion(c, {
        donante_usuario_id: null,
        registrado_por_usuario_id: portalUserId,
        voluntario_usuario_id: null,
        modalidad: 'ONLINE',
        datos,
      });

      await repo.insertarDetalle(c, id_donacion, datos);
      const comprobante = await repo.insertarComprobante(c, id_donacion, portalUserId);

      await repo.registrarAuditoria(c, {
        donacion_id: id_donacion,
        entidad_tipo: 'DONACION',
        entidad_id: id_donacion,
        usuario_id: portalUserId,
        accion: 'REGISTRAR_PUBLICA',
        datos_nuevos: await repo.snapshot(c, id_donacion),
      });

      return { id_donacion, codigo, comprobante, portalUserId };
    });

    const fs = await import('fs/promises');
    const path = await import('path');
    const baseDir = path.resolve(process.cwd(), 'storage', 'donaciones');
    await fs.mkdir(baseDir, { recursive: true });
    const extension = mimeReal === 'image/jpeg' ? '.jpg' : mimeReal === 'image/png' ? '.png' : '.webp';
    const key = `${crypto.randomUUID()}${extension}`;
    await fs.writeFile(path.join(baseDir, key), file.buffer, { flag: 'wx' });

    await repo.insertarFoto({
      id_donacion: creada.id_donacion,
      nombre_original: file.originalname.slice(0, 255),
      clave_almacenamiento: key,
      mime_type: file.mimetype,
      tamanio_bytes: file.size,
      usuario_id: creada.portalUserId,
    });

    void notificacionService.notificarRoles(
      { admins: true },
      {
        tipo: 'NUEVA_DONACION_PUBLICA',
        titulo: `Nueva donación pública ${creada.codigo}`,
        mensaje: `Se registró un aporte anónimo (${formato(datos.cantidad)} ${datos.moneda_codigo ?? 'BOB'}) por ${metodoRaw}. Pendiente de verificación.`,
        entidad: 'donacion',
        idEntidad: creada.id_donacion,
      }
    );

    return {
      mensaje: '¡Gracias por tu aporte! Quedó registrado y pendiente de verificación por administración.',
      donacion: {
        id_donacion: creada.id_donacion,
        codigo: creada.codigo,
        tipo_donacion: 'ECONOMICO' as const,
        modalidad: 'ONLINE' as const,
        es_anonima: true,
        cantidad: datos.cantidad,
        monto: datos.monto ?? datos.cantidad,
        moneda_codigo: datos.moneda_codigo ?? 'BOB',
        metodo_pago: datos.metodo_pago ?? null,
        referencia_pago: datos.referencia_pago ?? null,
        descripcion: datos.descripcion,
        fecha_donacion: new Date().toLocaleString('sv-SE', { timeZone: 'America/La_Paz' }).replace(' ', 'T'),
        estado: 'REGISTRADA' as const,
        donante_nombre: 'Donante Anónimo',
      },
      comprobante: creada.comprobante,
    };
  },

  async registrarPresencial(actor: ActorDonacion, body: unknown) {
    const b = cuerpo(body);
    await asegurarCuentaActiva(actor);

    const esAdmin = tieneRol(actor, 'Administrador');
    const esVol = tieneRol(actor, 'Voluntario');

    if (!esAdmin && !esVol) {
      throw new AppError('No tienes permisos para registrar donaciones presenciales.', 403);
    }
    if (!esAdmin && esVol && !(await repo.existeVoluntario(actor.id_usuario))) {
      throw new AppError('Tu cuenta no tiene perfil de voluntario.', 403);
    }
    if (esAdmin && !(await repo.existeAdministrador(actor.id_usuario))) {
      throw new AppError('Tu cuenta no tiene perfil de administrador.', 403);
    }

    const esAnonima = b.es_anonima === true || b.es_anonima === 'true';
    let donanteId: number | null = null;
    if (!esAnonima) {
      donanteId = validarIdPositivo(b.donante_usuario_id, 'donante');
      const donante = await repo.obtenerDonante(donanteId);
      if (!donante) {
        throw new AppError(
          'El donante no se encuentra registrado. Puedes registrarlo directamente con el botón "+ Registrar nuevo donante aquí".',
          404
        );
      }
      if (donante.estado !== 'Activo') {
        throw new AppError('La cuenta del donante se encuentra inactiva. No se puede continuar con el registro.', 400);
      }
    }

    const recojoObj = b.recojo && typeof b.recojo === 'object' ? (b.recojo as Cuerpo) : null;
    let voluntarioId: number | null = null;
    if (recojoObj && recojoObj.voluntario_usuario_id) {
      if (esAdmin) throw new AppError('El administrador no asigna voluntarios a los recojos; cada voluntario acepta una solicitud desde su panel.', 403);
      voluntarioId = validarIdPositivo(recojoObj.voluntario_usuario_id, 'voluntario');
      if (!(await repo.existeVoluntario(voluntarioId))) {
        throw new AppError('El voluntario seleccionado para el recojo no existe.', 400);
      }
    } else if (!esAdmin && esVol) {
      voluntarioId = actor.id_usuario;
    }

    return this.registrar({
      actor,
      body: b,
      modalidad: 'PRESENCIAL',
      donanteId,
      voluntarioId,
    });
  },

  async registrar(p: {
    actor: ActorDonacion;
    body: Cuerpo;
    modalidad: Modalidad;
    donanteId: number | null;
    voluntarioId: number | null;
  }) {
    const catalogos = await repo.catalogos();
    const datos = validarDonacion(p.body, catalogos);
    await validarCampana(datos.campana_id);

    const estante = datos.id_estante ? await repo.obtenerEstante(datos.id_estante) : null;

    const creada = await conTransaccion(async (c) => {
      if (!datos.es_anonima && p.donanteId !== null) {
        const ubic = datos.recojo
          ? { direccion: datos.recojo.direccion_recojo, lat: datos.recojo.latitud, lng: datos.recojo.longitud }
          : undefined;
        await repo.asegurarPerfilDonante(c, p.donanteId, ubic);
      }

      const voluntarioFinal = datos.recojo?.voluntario_usuario_id ?? p.voluntarioId;

      const { id_donacion, codigo } = await repo.insertarDonacion(c, {
        donante_usuario_id: datos.es_anonima ? null : p.donanteId,
        registrado_por_usuario_id: p.actor.id_usuario,
        voluntario_usuario_id: p.modalidad === 'PRESENCIAL' ? voluntarioFinal : null,
        modalidad: p.modalidad,
        datos,
      });

      await repo.insertarDetalle(c, id_donacion, datos);
      const comprobante = await repo.insertarComprobante(c, id_donacion, p.actor.id_usuario);

      let idRecojo: number | null = null;
      if (datos.recojo) {
        const esSoloVoluntario = tieneRol(p.actor, 'Voluntario') && !tieneRol(p.actor, 'Administrador');
        // El transporte, pasajes y estado del recojo solo los define el voluntario que irá a recoger.
        const recojoFinal = esSoloVoluntario
          ? {
              ...datos.recojo,
              voluntario_usuario_id: voluntarioFinal,
              estado_recojo: 'PENDIENTE' as EstadoRecojo,
            }
          : {
              ...datos.recojo,
              voluntario_usuario_id: null,
              estado_recojo: 'PENDIENTE' as EstadoRecojo,
              tipo_transporte: 'TRANSPORTE_PROPIO' as TipoTransporteRecojo,
              costo_transporte_bob: 0,
              financiado_por: 'NINGUNO' as FinanciadoPor,
            };

        idRecojo = await repo.insertarRecojo(c, id_donacion, recojoFinal);

        // Integración Sprint 3: toda donación con recojo genera su actividad de
        // recolección, visible y gestionable desde el módulo de actividades.
        // Se crea en la misma transacción para no dejar donaciones sin tarea.
        const solicitudAyudaIdRaw =
          !datos.campana_id && p.body.solicitud_ayuda_id
            ? validarIdPositivo(p.body.solicitud_ayuda_id, 'solicitud de ayuda')
            : null;
        if (solicitudAyudaIdRaw && !(await campanaRepository.obtenerSolicitudResumen(solicitudAyudaIdRaw))) {
          throw new AppError('La solicitud de ayuda indicada no existe.', 404);
        }

        const estadoActividadRecojo =
          recojoFinal.estado_recojo === 'ENTREGADA_ALMACEN'
            ? 'Finalizada'
            : recojoFinal.estado_recojo === 'EN_CAMINO' || recojoFinal.estado_recojo === 'RECOGIDA'
              ? 'En_Curso'
              : 'Planificada';
        const tipoActividadRecojo = datos.campana_id
          ? 'CAMPANA'
          : solicitudAyudaIdRaw
            ? 'SOLICITUD_AYUDA'
            : 'INVENTARIO';

        const idActividadCreada = await campanaRepository.crearActividadEnTransaccion(
          c,
          {
            nombre: `Recolección de donación ${codigo}`,
            descripcion: `Recojo a domicilio de la donación ${codigo}: ${recojoFinal.descripcion_carga}`,
            fecha: recojoFinal.fecha_programada,
            hora_inicio: recojoFinal.hora_inicio,
            hora_fin: recojoFinal.hora_fin,
            lugar: recojoFinal.direccion_recojo,
            max_voluntarios: recojoFinal.voluntarios_requeridos,
            tipo_actividad: tipoActividadRecojo,
            id_campana: datos.campana_id ?? null,
            solicitud_ayuda_id: solicitudAyudaIdRaw,
            id_donacion,
            latitud: recojoFinal.latitud,
            longitud: recojoFinal.longitud,
            es_recoleccion: true,
            estado: estadoActividadRecojo,
          },
          p.actor.id_usuario
        );

        // Asignar fotografía inicial predeterminada si existe semilla local para que no nazca sin foto
        try {
          const fs = await import('fs/promises');
          const path = await import('path');
          const dirActs = path.resolve(process.cwd(), 'storage', 'actividades');
          const candidatas = ['seed-actividad-4.png', 'seed-actividad-1.png', 'seed-actividad-2.png'];
          let origenFoto: string | null = null;
          let tamanioFoto = 0;
          for (const nombreSeed of candidatas) {
            const rutaSeed = path.join(dirActs, nombreSeed);
            try {
              const st = await fs.stat(rutaSeed);
              if (st.isFile() && st.size > 0) {
                origenFoto = rutaSeed;
                tamanioFoto = st.size;
                break;
              }
            } catch {
              // Probar siguiente candidata
            }
          }
          if (origenFoto) {
            const claveDestino = `${crypto.randomUUID()}.png`;
            await fs.copyFile(origenFoto, path.join(dirActs, claveDestino));
            await c.query(
              `INSERT INTO actividad_foto
                 (id_actividad, nombre_original, clave_almacenamiento, mime_type, tamanio_bytes, subido_por_usuario_id)
               VALUES ($1, $2, $3, 'image/png', $4, $5)`,
              [idActividadCreada, 'recojo-domicilio-predeterminada.png', claveDestino, tamanioFoto, p.actor.id_usuario]
            );
          }
        } catch (fotoInitErr) {
          console.warn('⚠️ No se pudo asignar foto inicial a la actividad de recolección:', fotoInitErr);
        }

        if (esSoloVoluntario && recojoFinal.financiado_por === 'ASOCIACION' && recojoFinal.costo_transporte_bob > 0) {
          const disponibleBob = await repo.saldoEconomicoDisponibleBOB(c);
          if (recojoFinal.costo_transporte_bob > disponibleBob + 0.001) {
            throw new AppError(
              `Saldo insuficiente en donaciones económicas (BOB) para cubrir el gasto de recojo. Disponible actual: ${formato(Math.max(0, disponibleBob))} Bs.`,
              409
            );
          }
          const tarifa = TARIFAS_TRANSPORTE_BOLIVIA.find((t) => t.tipo === recojoFinal.tipo_transporte);
          const descGasto = `Pasaje para recojo de donación ${codigo} (${tarifa?.etiqueta ?? recojoFinal.tipo_transporte} · ${recojoFinal.direccion_recojo})`.slice(0, 300);
          await repo.insertarGastoRecojo(c, {
            id_recojo: idRecojo,
            id_donacion,
            voluntario_usuario_id: voluntarioFinal,
            monto_bob: recojoFinal.costo_transporte_bob,
            descripcion: descGasto,
            usuario_id: p.actor.id_usuario,
          });
        }
      }

      if (p.modalidad === 'PRESENCIAL' && datos.ingresar_almacen) {
        const tipoRec = datos.tipo_donacion === 'ECONOMICO' ? 'DINERO' : 'BIEN';
        const idRecepcion = await repo.insertarRecepcion(c, {
          donacion_id: id_donacion,
          tipo_recepcion: tipoRec,
          cantidad_declarada: datos.cantidad,
          cantidad_aceptada: datos.cantidad,
          metodo_pago: tipoRec === 'DINERO' ? (datos.metodo_pago ?? 'EFECTIVO') : null,
          referencia: tipoRec === 'DINERO' ? (datos.referencia_pago ?? null) : null,
          usuario_id: p.actor.id_usuario,
          estado: 'ACEPTADA',
          observaciones: 'Ingreso directo al almacén al registrar donación presencial.',
          motivo_rechazo: null,
        });
        await repo.incrementarCantidadRecibida(c, id_donacion, datos.cantidad);

        if (tipoRec === 'BIEN') {
          const ubicTexto = construirTextoUbicacion(estante, datos.posicion_detalle ?? null);
          await repo.asignarEstantePorRecepcion(
            c,
            idRecepcion,
            estante?.id_estante ?? null,
            datos.posicion_detalle ?? null,
            ubicTexto
          );
        }
      }

      await repo.registrarAuditoria(c, {
        donacion_id: id_donacion,
        entidad_tipo: 'DONACION',
        entidad_id: id_donacion,
        usuario_id: p.actor.id_usuario,
        accion: 'REGISTRAR',
        datos_nuevos: await repo.snapshot(c, id_donacion),
      });

      return { id_donacion, codigo, comprobante };
    });

    const resumenTexto = resumenDe(datos, catalogos);
    if (!datos.es_anonima && p.donanteId !== null) {
      const donante = await repo.obtenerDonante(p.donanteId);
      if (donante) {
        donacionNotificador.registrada({
          codigo: creada.codigo,
          resumen: resumenTexto,
          numeroComprobante: creada.comprobante.numero_comprobante,
          donanteNombre: `${donante.nombre} ${donante.apellido}`,
          donanteCorreo: donante.correo,
          adminCorreos: await repo.correosAdministradores(),
        });
        void notificacionService.notificarUsuarios({
          destinatarios: [p.donanteId],
          tipo: 'DONACION_REGISTRADA',
          titulo: `Donación ${creada.codigo} registrada`,
          mensaje: `¡Gracias! Tu donación (${resumenTexto}) fue registrada. Comprobante: ${creada.comprobante.numero_comprobante}.`,
          entidad: 'donacion',
          idEntidad: creada.id_donacion,
        });
      }
    }

    const autorNombre = datos.es_anonima
      ? 'Donante Anónimo'
      : await notificacionService.nombreUsuario(p.donanteId ?? p.actor.id_usuario);
    void notificacionService.notificarRoles(
      { admins: true, coordinadores: Boolean(datos.recojo) },
      {
        tipo: 'NUEVA_DONACION',
        titulo: `Nueva donación ${creada.codigo}`,
        mensaje: `${autorNombre} registró una donación (${resumenTexto}) en modalidad ${p.modalidad}.`,
        entidad: 'donacion',
        idEntidad: creada.id_donacion,
      }
    );
    if (datos.recojo) {
      const volRecojo = datos.recojo.voluntario_usuario_id ?? p.voluntarioId;
      if (volRecojo) {
        void notificacionService.notificarUsuarios({
          destinatarios: [volRecojo],
          tipo: 'RECOJO_ASIGNADO',
          titulo: `Recojo asignado: ${creada.codigo}`,
          mensaje: `Se te asignó recoger una donación (${resumenTexto}) en ${datos.recojo.direccion_recojo}.`,
          entidad: 'donacion',
          idEntidad: creada.id_donacion,
        });
      }
    }

    return {
      mensaje: 'Donación registrada con éxito',
      donacion: { id_donacion: creada.id_donacion, codigo: creada.codigo },
      comprobante: creada.comprobante,
    };
  },

  async actualizarRecojo(actor: ActorDonacion, idDonacionRaw: unknown, body: unknown) {
    await asegurarCuentaActiva(actor);
    if (!tieneRol(actor, 'Voluntario') || tieneRol(actor, 'Administrador')) {
      throw new AppError('El seguimiento del recojo debe realizarlo el voluntario responsable.', 403);
    }
    const idDonacion = validarIdPositivo(idDonacionRaw, 'la donación');
    const b = cuerpo(body);
    const estadoRaw = String(b.estado_recojo ?? '').trim().toUpperCase();
    if (!(ESTADOS_RECOJO as readonly string[]).includes(estadoRaw)) {
      throw new AppError('Estado de recojo no válido.', 400);
    }
    let volId = b.voluntario_usuario_id ? validarIdPositivo(b.voluntario_usuario_id, 'voluntario') : null;
    if (tieneRol(actor, 'Voluntario') && !tieneRol(actor, 'Administrador')) {
      if (volId && volId !== actor.id_usuario) throw new AppError('Solo puedes aceptar y gestionar tu propio recojo.', 403);
      volId = actor.id_usuario;
      if (!(await repo.existeVoluntario(actor.id_usuario))) throw new AppError('Tu cuenta no tiene perfil de voluntario.', 403);
    }
    if (volId && !(await repo.existeVoluntario(volId))) {
      throw new AppError('El voluntario seleccionado no existe.', 400);
    }
    const obs = typeof b.observaciones === 'string' ? b.observaciones.trim().slice(0, 1000) : null;

    let tipoTransporte: TipoTransporteRecojo | null = null;
    let costoBob: number | null = null;
    let financiadoPor: FinanciadoPor | null = null;

    if (b.tipo_transporte !== undefined && b.tipo_transporte !== null && String(b.tipo_transporte).trim() !== '') {
      const tRaw = String(b.tipo_transporte).trim().toUpperCase();
      if (!(TIPOS_TRANSPORTE_RECOJO as readonly string[]).includes(tRaw)) {
        throw new AppError('El medio de transporte no es válido.', 400);
      }
      tipoTransporte = tRaw as TipoTransporteRecojo;
      if (TRANSPORTES_SIN_COSTO.includes(tipoTransporte)) {
        costoBob = 0;
        financiadoPor = 'NINGUNO';
      } else {
        const cNum = Number(b.costo_transporte_bob ?? 0);
        if (!Number.isFinite(cNum) || cNum < 0) {
          throw new AppError('El costo de transporte en Bs debe ser un número mayor o igual a 0.', 400);
        }
        costoBob = redondear2(cNum);
        const fRaw = String(b.financiado_por ?? (costoBob > 0 ? 'ASOCIACION' : 'NINGUNO')).trim().toUpperCase();
        if (!(FINANCIADO_POR as readonly string[]).includes(fRaw)) {
          throw new AppError('Indica quién cubrió el gasto de transporte.', 400);
        }
        financiadoPor = costoBob === 0 ? 'NINGUNO' : (fRaw as FinanciadoPor);
        if (costoBob > 0 && financiadoPor === 'NINGUNO') {
          throw new AppError('Indica si el pasaje lo pagó el donante o la asociación.', 400);
        }
      }
    }

    const recojo = await conTransaccion(async (c) => {
      const existe = await repo.obtenerRecojoPorDonacion(idDonacion, c, actor.id_usuario);
      if (!existe) throw new AppError('Esta donación no tiene un recojo asociado.', 404);
      if (existe.estado_recojo === 'ENTREGADA_ALMACEN') {
        throw new AppError('Este recojo ya fue completado y entregado en almacén.', 409);
      }

      const esConfirmadoEnActividad = await repo.esVoluntarioConfirmadoEnRecojo(c, idDonacion, actor.id_usuario);
      const esResponsable = esConfirmadoEnActividad || existe.voluntario_usuario_id === actor.id_usuario;

      if (!esResponsable) {
        if (existe.voluntario_usuario_id && existe.voluntario_usuario_id !== actor.id_usuario) {
          // Verificar si todavía hay cupos abiertos para sumarse al equipo
          const equipo = await repo.contarVoluntariosRecojo(c, idDonacion);
          if (!equipo || equipo.inscritos >= equipo.requeridos) {
            throw new AppError('Este recojo ya tiene su equipo de voluntarios completo.', 409);
          }
        }
        if (estadoRaw !== 'PENDIENTE') {
          throw new AppError('Primero debes estar aceptado en esta actividad de recojo para actualizar su estado.', 403);
        }
        const horarios = await disponibilidadRepository.obtenerHorarios(actor.id_usuario);
        const dias = ['Domingo', 'Lunes', 'Martes', 'Miercoles', 'Jueves', 'Viernes', 'Sabado'];
        const dia = dias[new Date(`${existe.fecha_programada}T12:00:00Z`).getUTCDay()];
        const coincide = horarios.some(
          (h) => h.estado && h.dia_semana === dia && h.hora_inicio < existe.hora_fin && h.hora_fin > existe.hora_inicio
        );
        if (!coincide) {
          throw new AppError(
            `Tu disponibilidad no coincide con el horario del ${dia} (${existe.hora_inicio} a ${existe.hora_fin}). Actualiza primero tu sección Mi disponibilidad.`,
            409
          );
        }
        const inscrito = await repo.inscribirVoluntarioRecojo(c, idDonacion, actor.id_usuario);
        if (!inscrito) throw new AppError('No se pudo inscribir al voluntario en la actividad de recojo.', 409);
      }

      const flujo: Record<string, string[]> = {
        PENDIENTE: ['PENDIENTE', 'EN_CAMINO'],
        EN_CAMINO: ['EN_CAMINO', 'RECOGIDA'],
        RECOGIDA: ['RECOGIDA', 'ENTREGADA_ALMACEN'],
      };
      if (!(flujo[existe.estado_recojo] ?? []).includes(estadoRaw)) {
        throw new AppError('Debes avanzar el recojo paso a paso: En camino → Recogida → Entregada en almacén.', 409);
      }

      if (estadoRaw === 'EN_CAMINO' && existe.estado_recojo === 'PENDIENTE') {
        const equipo = await repo.contarVoluntariosRecojo(c, idDonacion);
        if (equipo && equipo.inscritos < equipo.requeridos) {
          throw new AppError(
            `El recojo sigue pendiente: se requieren ${equipo.requeridos} voluntarios y hay ${equipo.inscritos} aceptados.`,
            409
          );
        }
      }

      const transporteAplicado = tipoTransporte ?? existe.tipo_transporte;
      const costoAplicado = costoBob ?? existe.costo_transporte_bob;
      const financiadoAplicado = financiadoPor ?? existe.financiado_por;
      const gastoRegistrado = await repo.existeGastoPorRecojo(c, existe.id_recojo);

      const actualizado = await repo.actualizarRecojoEstado(c, idDonacion, {
        estado_recojo: estadoRaw as EstadoRecojo,
        voluntario_usuario_id: existe.voluntario_usuario_id ?? actor.id_usuario,
        tipo_transporte: transporteAplicado,
        costo_transporte_bob: costoAplicado,
        financiado_por: financiadoAplicado,
        observaciones: obs,
      });

      // Sincroniza estado de la actividad y asistencia al llegar a la asociación.
      await campanaRepository.actualizarEstadoActividadPorDonacion(idDonacion, estadoRaw, c);
      if (existe.voluntario_usuario_id === null) {
        await campanaRepository.sincronizarVoluntarioRecojo(idDonacion, actor.id_usuario, c);
      }
      if (estadoRaw === 'ENTREGADA_ALMACEN') {
        await repo.marcarAsistenciaRecojoCompletado(c, idDonacion, actor.id_usuario);
      }

      // Sincroniza el gasto de pasaje/transporte del voluntario con el fondo BOB
      const tarifa = TARIFAS_TRANSPORTE_BOLIVIA.find((t) => t.tipo === transporteAplicado);
      const descGasto = `Pasaje para recojo de donación ${existe.donacion_codigo ?? `#${idDonacion}`} (${tarifa?.etiqueta ?? transporteAplicado} · ${existe.direccion_recojo})`.slice(0, 300);

      if (financiadoAplicado === 'ASOCIACION' && costoAplicado > 0) {
        const montoPrevio = gastoRegistrado ? await repo.obtenerMontoGastoPorRecojo(c, existe.id_recojo) : 0;
        const delta = redondear2(costoAplicado - montoPrevio);
        if (delta > 0) {
          const disponibleBob = await repo.saldoEconomicoDisponibleBOB(c);
          if (delta > disponibleBob + 0.001) {
            throw new AppError(
              `Saldo insuficiente en donaciones económicas (BOB) para cubrir el pasaje/transporte. Disponible actual: ${formato(Math.max(0, disponibleBob))} Bs.`,
              409
            );
          }
        }
        if (gastoRegistrado) {
          await repo.actualizarGastoRecojo(c, {
            id_recojo: existe.id_recojo,
            voluntario_usuario_id: actor.id_usuario,
            monto_bob: costoAplicado,
            descripcion: descGasto,
          });
        } else {
          await repo.insertarGastoRecojo(c, {
            id_recojo: existe.id_recojo,
            id_donacion: idDonacion,
            voluntario_usuario_id: actor.id_usuario,
            monto_bob: costoAplicado,
            descripcion: descGasto,
            usuario_id: actor.id_usuario,
          });
        }
      } else if (gastoRegistrado) {
        await repo.eliminarGastoRecojo(c, existe.id_recojo);
      }

      return actualizado;
    });

    if (recojo) {
      const volAsignado = recojo.voluntario_usuario_id;
      if (volAsignado) {
        void notificacionService.notificarUsuarios({
          destinatarios: [volAsignado],
          tipo: 'RECOJO_ACTUALIZADO',
          titulo: `Recojo ${recojo.donacion_codigo}: ${estadoRaw}`,
          mensaje: `El recojo en ${recojo.direccion_recojo} fue actualizado al estado ${estadoRaw}.`,
          entidad: 'donacion',
          idEntidad: idDonacion,
        });
      }
      // Notificar también al donante si la donación tiene un donante identificado
      try {
        const { rows: dRows } = await pool.query(
          `SELECT donante_usuario_id FROM donacion WHERE id_donacion = $1`,
          [idDonacion]
        );
        const donId = dRows[0]?.donante_usuario_id ? Number(dRows[0].donante_usuario_id) : null;
        if (donId) {
          void notificacionService.notificarUsuarios({
            destinatarios: [donId],
            tipo: 'RECOJO_ESTADO_DONANTE',
            titulo: `Estado de recojo ${recojo.donacion_codigo}: ${estadoRaw}`,
            mensaje: `Tu donación programada para recojo en ${recojo.direccion_recojo} pasó a estado ${estadoRaw}.`,
            entidad: 'donacion',
            idEntidad: idDonacion,
          });
        }
      } catch { /* best effort */ }
    }

    return { mensaje: 'Datos de recojo actualizados.', recojo };
  },

  async listar(actor: ActorDonacion, query: unknown): Promise<Paginado<DonacionListaItem>> {
    const filtros = validarFiltrosDonacion(cuerpo(query));
    const res = await repo.listar(actor, filtros);
    return { ...res, items: res.items.map((i) => aplicarPrivacidadLista(actor, i)) };
  },

  async obtener(actor: ActorDonacion, id: unknown): Promise<DonacionDetalle> {
    const idDonacion = validarIdPositivo(id, 'la donación');
    const detalle = await repo.obtenerDetalle(actor, idDonacion);
    if (!detalle) throw new AppError('Donación no encontrada.', 404);
    return aplicarPrivacidadDetalle(actor, detalle);
  },

  async auditoria(id: unknown) {
    const idDonacion = validarIdPositivo(id, 'la donación');
    if (!(await repo.existeDonacion(idDonacion))) throw new AppError('Donación no encontrada.', 404);
    return repo.auditoria(idDonacion);
  },

  async modificar(actor: ActorDonacion, id: unknown, body: unknown) {
    const b = cuerpo(body);
    const idDonacion = validarIdPositivo(id, 'la donación');
    await asegurarCuentaActiva(actor);

    const versionEsperada = Number(b.version);
    if (!Number.isInteger(versionEsperada)) {
      throw new AppError('Falta la versión de la donación. Recarga los datos e inténtalo de nuevo.', 400);
    }
    const catalogos = await repo.catalogos();

    const res = await conTransaccion(async (c) => {
      const actual = await repo.bloquearDonacion(c, idDonacion);
      if (!actual) throw new AppError('Donación no encontrada.', 404);
      if (actual.estado === 'ANULADA') throw new AppError('La donación está anulada y no puede modificarse.', 409);
      if (actual.estado === 'ASIGNADA_TOTAL') throw new AppError('La donación está totalmente asignada y no puede modificarse.', 409);
      if (actual.version !== versionEsperada) {
        throw new AppError('Otro administrador modificó esta donación mientras la editabas. Recarga los datos e inténtalo de nuevo.', 409);
      }

      const vencPrevio = actual.tipo_donacion === 'ALIMENTO' ? await repo.fechaVencimiento(c, idDonacion) : undefined;
      const datos = validarDonacion({ tipo_donacion: actual.tipo_donacion, ...b }, catalogos, {
        tipoFijo: actual.tipo_donacion,
        vencimientoPrevio: vencPrevio,
      });
      if (datos.campana_id !== actual.campana_id) await validarCampana(datos.campana_id);

      const asignada = await repo.sumaAsignadaActiva(c, idDonacion);
      if (Math.round(datos.cantidad * 100) < Math.round(Math.max(asignada, actual.cantidad_recibida) * 100)) {
        throw new AppError(
          `La nueva cantidad no puede ser menor a lo recibido o asignado. Cantidad mínima permitida: ${formato(Math.max(asignada, actual.cantidad_recibida))}.`,
          400
        );
      }

      const antes = await repo.snapshot(c, idDonacion);
      if (asignada > 0 && antes) {
        const unidadCambio = datos.unidad_medida_id !== undefined && Number(antes.unidad_medida_id) !== datos.unidad_medida_id;
        const monedaCambio = datos.moneda_codigo !== undefined && String(antes.moneda_codigo ?? '').trim() !== datos.moneda_codigo;
        if (unidadCambio || monedaCambio) {
          throw new AppError('No se puede cambiar la unidad o la moneda de una donación con asignaciones activas.', 400);
        }
      }

      await repo.actualizarDonacion(c, idDonacion, {
        cantidad: datos.cantidad,
        descripcion: datos.descripcion,
        campana_id: datos.campana_id,
        estado: estadoSegunAsignacion(datos.cantidad, asignada),
      });
      await repo.actualizarDetalle(c, idDonacion, datos);

      // Si cambió la campaña de la donación, sincronizar su actividad de recolección vinculada
      if (datos.campana_id !== actual.campana_id) {
        const { rows: actsDon } = await c.query(
          `SELECT id_actividad, solicitud_ayuda_id FROM actividad
           WHERE id_donacion = $1 AND es_recoleccion = TRUE AND estado <> 'Cancelada'`,
          [idDonacion]
        );
        for (const aRow of actsDon) {
          const idAct = Number(aRow.id_actividad);
          await c.query(`DELETE FROM actividad_campana WHERE id_actividad = $1`, [idAct]);
          if (datos.campana_id) {
            await c.query(
              `INSERT INTO actividad_campana (id_actividad, id_campana) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
              [idAct, datos.campana_id]
            );
            await c.query(
              `UPDATE actividad SET tipo_actividad = 'CAMPANA', solicitud_ayuda_id = NULL WHERE id_actividad = $1`,
              [idAct]
            );
          } else if (!aRow.solicitud_ayuda_id) {
            await c.query(
              `UPDATE actividad SET tipo_actividad = 'INVENTARIO' WHERE id_actividad = $1`,
              [idAct]
            );
          }
        }
      }

      await repo.registrarAuditoria(c, {
        donacion_id: idDonacion,
        entidad_tipo: 'DONACION',
        entidad_id: idDonacion,
        usuario_id: actor.id_usuario,
        accion: 'MODIFICAR',
        datos_anteriores: antes,
        datos_nuevos: await repo.snapshot(c, idDonacion),
      });

      return { codigo: actual.codigo, donanteId: actual.donante_usuario_id, datos };
    });

    if (res.donanteId !== null) {
      const donante = await repo.obtenerDonante(res.donanteId);
      if (donante) {
        const resMod = resumenDe(res.datos, catalogos);
        donacionNotificador.modificada({
          codigo: res.codigo,
          resumen: resMod,
          donanteNombre: `${donante.nombre} ${donante.apellido}`,
          donanteCorreo: donante.correo,
        });
        void notificacionService.notificarUsuarios({
          destinatarios: [res.donanteId],
          tipo: 'DONACION_MODIFICADA',
          titulo: `Donación ${res.codigo} actualizada`,
          mensaje: `Administración actualizó los detalles de tu donación ${res.codigo} (${resMod}).`,
          entidad: 'donacion',
          idEntidad: idDonacion,
        });
      }
    }
    return { mensaje: 'Donación actualizada con éxito' };
  },

  async anular(actor: ActorDonacion, id: unknown, body: unknown) {
    const idDonacion = validarIdPositivo(id, 'la donación');
    const motivo = validarMotivo(cuerpo(body).motivo, 'motivo de anulación');
    await asegurarCuentaActiva(actor);

    const res = await conTransaccion(async (c) => {
      const actual = await repo.bloquearDonacion(c, idDonacion);
      if (!actual) throw new AppError('Donación no encontrada.', 404);
      if (actual.estado === 'ANULADA') throw new AppError('La donación ya fue anulada.', 409);
      if ((await repo.sumaAsignadaActiva(c, idDonacion)) > 0) {
        throw new AppError('La donación tiene asignaciones activas y no puede anularse. Cancela primero las asignaciones.', 409);
      }
      if (actual.cantidad_recibida > 0) {
        throw new AppError('La donación ya tiene recursos recibidos. Antes de anularla debe existir un proceso de devolución o disposición de inventario.', 409);
      }

      const antes = await repo.snapshot(c, idDonacion);
      await repo.anularDonacion(c, idDonacion, motivo, actor.id_usuario);
      await repo.anularComprobantes(c, idDonacion);
      await repo.registrarAuditoria(c, {
        donacion_id: idDonacion,
        entidad_tipo: 'DONACION',
        entidad_id: idDonacion,
        usuario_id: actor.id_usuario,
        accion: 'ANULAR',
        datos_anteriores: antes,
        datos_nuevos: await repo.snapshot(c, idDonacion),
        motivo,
      });
      return { codigo: actual.codigo, donanteId: actual.donante_usuario_id };
    });

    if (res.donanteId !== null) {
      const donante = await repo.obtenerDonante(res.donanteId);
      if (donante) {
        donacionNotificador.anulada({
          codigo: res.codigo,
          resumen: '',
          motivo,
          donanteNombre: `${donante.nombre} ${donante.apellido}`,
          donanteCorreo: donante.correo,
        });
        void notificacionService.notificarUsuarios({
          destinatarios: [res.donanteId],
          tipo: 'DONACION_ANULADA',
          titulo: `Donación ${res.codigo} anulada`,
          mensaje: `Tu donación ${res.codigo} fue anulada. Motivo: ${motivo}`,
          entidad: 'donacion',
          idEntidad: idDonacion,
        });
      }
    }
    return { mensaje: 'Donación anulada con éxito' };
  },

  async asignables(query: unknown, actor: ActorDonacion): Promise<Paginado<DonacionListaItem>> {
    const filtros = validarFiltrosDonacion(cuerpo(query));
    return repo.listar(actor, { ...filtros, asignables: true, hoy: fechaHoyBolivia() });
  },

  async registrarRecepcion(actor: ActorDonacion, id: unknown, body: unknown) {
    if (!tieneRol(actor, 'Administrador')) throw new AppError('Solo un administrador puede confirmar recepciones en esta versión.', 403);
    const idDonacion = validarIdPositivo(id, 'la donación');
    await asegurarCuentaActiva(actor);
    const b = cuerpo(body);
    // ---- Nueva validación: evitar que se procese la misma recepción dos veces
    const yaTieneRecepcion = await repo.existeRecepcionPorDonacion(idDonacion);
    if (yaTieneRecepcion) throw new AppError('Esta donación ya tiene una recepción registrada. No se puede procesar nuevamente.', 409);
    const declarada = Number(b.cantidad_declarada);
    const aceptada = Number(b.cantidad_aceptada);
    if (!Number.isFinite(declarada) || declarada <= 0 || !Number.isFinite(aceptada) || aceptada < 0 || aceptada > declarada) {
      throw new AppError('La cantidad declarada debe ser positiva y la aceptada debe estar entre cero y la declarada.', 400);
    }
    const observaciones = typeof b.observaciones === 'string' ? b.observaciones.trim().slice(0, 1000) : null;
    const motivo = typeof b.motivo_rechazo === 'string' ? b.motivo_rechazo.trim().slice(0, 500) : null;
    if (aceptada < declarada && !motivo) throw new AppError('Indica el motivo del rechazo parcial o total.', 400);
    const metodo = typeof b.metodo_pago === 'string' ? b.metodo_pago : null;
    const referencia = typeof b.referencia === 'string' ? b.referencia.trim().slice(0, 120) : null;
    const idEstante = b.id_estante ? validarIdPositivo(b.id_estante, 'el estante') : null;
    const posicionDetalle = typeof b.posicion_detalle === 'string' ? b.posicion_detalle.trim().slice(0, 80) : null;
    const estante = idEstante ? await repo.obtenerEstante(idEstante) : null;

    const resultado = await conTransaccion(async (c) => {
      const don = await repo.bloquearDonacion(c, idDonacion);
      if (!don) throw new AppError('Donación no encontrada.', 404);
      if (don.estado === 'ANULADA') throw new AppError('No se puede recibir una donación anulada.', 409);
      const tipo = don.tipo_donacion === 'ECONOMICO' ? 'DINERO' : 'BIEN';
      if (tipo === 'DINERO' && (!metodo || !['EFECTIVO', 'TRANSFERENCIA', 'DEPOSITO', 'QR'].includes(metodo))) {
        throw new AppError('Selecciona un método de pago válido para confirmar el dinero recibido.', 400);
      }
      if (tipo === 'BIEN' && metodo) throw new AppError('No corresponde un método de pago para una recepción de bienes.', 400);
      if (tipo === 'BIEN' && (!Number.isInteger(declarada) || !Number.isInteger(aceptada)) && !(await repo.permiteDecimales(c, idDonacion))) {
        throw new AppError('La unidad de medida de esta donación no admite cantidades decimales.', 400);
      }
      if (tipo === 'DINERO' && metodo !== 'EFECTIVO' && !referencia) throw new AppError('Para transferencias, depósitos o QR debes registrar una referencia de pago.', 400);
      const pendienteCompromiso = redondear2(don.cantidad - don.cantidad_recibida);
      if (Math.round(declarada * 100) > Math.round(pendienteCompromiso * 100) || Math.round((don.cantidad_recibida + aceptada) * 100) > Math.round(don.cantidad * 100)) {
        throw new AppError(`La cantidad declarada supera el compromiso pendiente (${formato(pendienteCompromiso)}).`, 409);
      }
      const estado = aceptada === 0 ? 'RECHAZADA' : aceptada < declarada ? 'PARCIAL' : 'ACEPTADA';
      const idRecepcion = await repo.insertarRecepcion(c, {
        donacion_id: idDonacion, tipo_recepcion: tipo, cantidad_declarada: declarada, cantidad_aceptada: aceptada,
        metodo_pago: metodo, referencia, usuario_id: actor.id_usuario, estado, observaciones, motivo_rechazo: motivo,
      });
      if (aceptada > 0) {
        await repo.incrementarCantidadRecibida(c, idDonacion, aceptada);
        if (tipo === 'BIEN' && (estante || posicionDetalle)) {
          await repo.asignarEstantePorRecepcion(c, idRecepcion, estante?.id_estante ?? null, posicionDetalle, construirTextoUbicacion(estante, posicionDetalle));
        }
      }
      await repo.registrarAuditoria(c, {
        donacion_id: idDonacion, entidad_tipo: 'RECEPCION', entidad_id: idRecepcion, usuario_id: actor.id_usuario,
        accion: estado, datos_anteriores: { cantidad_recibida: don.cantidad_recibida },
        datos_nuevos: { cantidad_declarada: declarada, cantidad_aceptada: aceptada, cantidad_recibida: redondear2(don.cantidad_recibida + aceptada), estado, motivo_rechazo: motivo },
        motivo,
      });
      return {
        id_recepcion: idRecepcion,
        cantidad_recibida: redondear2(don.cantidad_recibida + aceptada),
        cantidad_disponible: redondear2(don.cantidad_recibida + aceptada - (await repo.sumaAsignadaActiva(c, idDonacion))),
        estado,
        donanteId: don.donante_usuario_id,
        codigo: don.codigo,
      };
    });

    if (resultado.donanteId) {
      void notificacionService.notificarUsuarios({
        destinatarios: [resultado.donanteId],
        tipo: 'DONACION_RECEPCION',
        titulo: `Recepción de donación ${resultado.codigo}: ${resultado.estado}`,
        mensaje: `Se verificó tu donación ${resultado.codigo} (${aceptada} de ${declarada} aceptados).`,
        entidad: 'donacion',
        idEntidad: idDonacion,
      });
    }

    return { mensaje: resultado.estado === 'RECHAZADA' ? 'Recepción rechazada; no se agregó saldo.' : 'Recepción registrada y verificada.', ...resultado };
  },

  async asignar(actor: ActorDonacion, id: unknown, body: unknown) {
    const idDonacion = validarIdPositivo(id, 'la donación');
    const datos = validarAsignacion(cuerpo(body));
    await asegurarCuentaActiva(actor);
    if (!(await repo.existeAdministrador(actor.id_usuario))) {
      throw new AppError('Tu cuenta no tiene perfil de administrador.', 403);
    }

    if (datos.solicitud_ayuda_id !== null && !(await solicitudesIntegracion.estaAprobada(datos.solicitud_ayuda_id))) {
      throw new AppError('No se puede validar la solicitud de ayuda indicada (módulo aún no disponible). Asigna directamente al beneficiario.', 400);
    }

    const benef = await repo.obtenerBeneficiario(datos.beneficiario_usuario_id);
    if (!benef) throw new AppError('El beneficiario seleccionado no existe.', 404);
    if (benef.estado_cuenta !== 'Activo') throw new AppError('La cuenta del beneficiario no está activa.', 400);
    if (benef.estado_beneficiario !== 'Verificado') throw new AppError('El beneficiario aún no está verificado. Solo se asigna a beneficiarios verificados.', 400);

    const res = await conTransaccion(async (c) => {
      const don = await repo.bloquearDonacion(c, idDonacion);
      if (!don) throw new AppError('Donación no encontrada.', 404);
      if (don.estado === 'ANULADA') throw new AppError('La donación está anulada y no puede asignarse.', 409);

      if (don.tipo_donacion === 'ALIMENTO') {
        const venc = await repo.fechaVencimiento(c, idDonacion);
        if (venc && venc < fechaHoyBolivia()) throw new AppError('El alimento está vencido y no puede asignarse.', 400);
      }

      const asignada = await repo.sumaAsignadaActiva(c, idDonacion);
      const saldo = redondear2(don.cantidad_recibida - asignada);
      if (saldo <= 0) throw new AppError('La donación no tiene saldo disponible.', 409);
      if (!Number.isInteger(datos.cantidad) && !(await repo.permiteDecimales(c, idDonacion))) {
        throw new AppError('La unidad de medida de esta donación no admite cantidades decimales.', 400);
      }
      if (Math.round(datos.cantidad * 100) > Math.round(saldo * 100)) {
        throw new AppError(`La cantidad excede el saldo disponible (${formato(saldo)}). Actualiza la lista e inténtalo de nuevo.`, 409);
      }

      if (don.tipo_donacion === 'ECONOMICO') {
        const moneda = await repo.obtenerMonedaEconomica(c, idDonacion);
        if (moneda === 'BOB') {
          const fondoDisponibleBob = await repo.saldoEconomicoDisponibleBOB(c);
          if (Math.round(datos.cantidad * 100) > Math.round(Math.max(0, fondoDisponibleBob) * 100)) {
            throw new AppError(
              `El monto excede el saldo real disponible del fondo económico en BOB (${formato(Math.max(0, fondoDisponibleBob))} Bs, ya descontados pasajes y asignaciones previas).`,
              409
            );
          }
        }
      }

      const idAsignacion = await repo.insertarAsignacion(c, {
        donacion_id: idDonacion,
        beneficiario_usuario_id: datos.beneficiario_usuario_id,
        solicitud_ayuda_id: datos.solicitud_ayuda_id,
        cantidad: datos.cantidad,
        administrador_usuario_id: actor.id_usuario,
        observaciones: datos.observaciones,
      });
      const nuevoEstado = estadoSegunAsignacion(don.cantidad, redondear2(asignada + datos.cantidad));
      await repo.actualizarEstado(c, idDonacion, nuevoEstado);

      await repo.registrarAuditoria(c, {
        donacion_id: idDonacion, entidad_tipo: 'ASIGNACION', entidad_id: idAsignacion, usuario_id: actor.id_usuario,
        accion: 'ASIGNAR', datos_anteriores: { estado: don.estado, saldo },
        datos_nuevos: { estado: nuevoEstado, saldo: redondear2(saldo - datos.cantidad), cantidad: datos.cantidad, beneficiario_usuario_id: datos.beneficiario_usuario_id, solicitud_ayuda_id: datos.solicitud_ayuda_id },
      });

      return { idAsignacion, don, nuevoEstado, saldoRestante: redondear2(saldo - datos.cantidad) };
    });

    if (res.don.donante_usuario_id !== null) {
      const donante = await repo.obtenerDonante(res.don.donante_usuario_id);
      if (donante) {
        donacionNotificador.asignada({
          codigo: res.don.codigo, resumen: '', cantidadAsignada: formato(datos.cantidad),
          donanteNombre: `${donante.nombre} ${donante.apellido}`, donanteCorreo: donante.correo,
          beneficiarioNombre: `${benef.nombre} ${benef.apellido}`, beneficiarioCorreo: benef.correo,
        });
        void notificacionService.notificarUsuarios({
          destinatarios: [res.don.donante_usuario_id],
          tipo: 'DONACION_ASIGNADA',
          titulo: `Tu donación ${res.don.codigo} fue asignada`,
          mensaje: `Se destinaron ${formato(datos.cantidad)} de tu donación ${res.don.codigo} para apoyar a ${benef.nombre} ${benef.apellido}.`,
          entidad: 'donacion',
          idEntidad: idDonacion,
        });
      }
    }

    void notificacionService.notificarUsuarios({
      destinatarios: [datos.beneficiario_usuario_id],
      tipo: 'ASIGNACION_BENEFICIARIO',
      titulo: `Tienes una donación asignada (${res.don.codigo})`,
      mensaje: `Se reservó una asignación de ${formato(datos.cantidad)} de la donación ${res.don.codigo} para tu apoyo.`,
      entidad: 'donacion',
      idEntidad: idDonacion,
    });

    return { mensaje: 'Donación asignada con éxito', asignacion: { id_asignacion: res.idAsignacion }, estado_donacion: res.nuevoEstado, saldo_restante: res.saldoRestante };
  },

  async cancelarAsignacion(actor: ActorDonacion, idAsignacion: unknown, body: unknown) {
    const id = validarIdPositivo(idAsignacion, 'la asignación');
    const motivo = validarMotivo(cuerpo(body).motivo, 'motivo de cancelación');
    await asegurarCuentaActiva(actor);

    return conTransaccion(async (c) => {
      const donacionId = await repo.donacionDeAsignacion(c, id);
      if (donacionId === null) throw new AppError('Asignación no encontrada.', 404);
      const don = await repo.bloquearDonacion(c, donacionId);
      if (!don) throw new AppError('Donación no encontrada.', 404);
      const asig = await repo.bloquearAsignacion(c, id);
      if (!asig) throw new AppError('Asignación no encontrada.', 404);
      if (asig.estado === 'CANCELADA') throw new AppError('La asignación ya fue cancelada.', 409);
      if (await repo.reservadoParaAyudas(c,id)) throw new AppError('Hay ayudas pendientes vinculadas. Modifica su asignación antes de cancelar.',409);
      const entregado = await repo.cantidadEntregadaAsignacion(c, id);
      if (entregado > 0) {
        throw new AppError('No se puede cancelar una asignación que ya tiene entregas registradas. Primero debe anularse cada salida correspondiente.', 409);
      }

      await repo.cancelarAsignacion(c, id, motivo, actor.id_usuario);
      const asignada = await repo.sumaAsignadaActiva(c, donacionId);
      const nuevoEstado = estadoSegunAsignacion(don.cantidad, asignada);
      await repo.actualizarEstado(c, donacionId, nuevoEstado);

      await repo.registrarAuditoria(c, {
        donacion_id: donacionId, entidad_tipo: 'ASIGNACION', entidad_id: id, usuario_id: actor.id_usuario,
        accion: 'CANCELAR_ASIGNACION', datos_anteriores: { estado: asig.estado, cantidad: asig.cantidad, estado_donacion: don.estado },
        datos_nuevos: { estado: 'CANCELADA', estado_donacion: nuevoEstado }, motivo,
      });

      return { mensaje: 'Asignación cancelada. El saldo volvió a estar disponible.', estado_donacion: nuevoEstado };
    });
  },

  async listarAsignaciones(query: unknown): Promise<Paginado<AsignacionItem>> {
    return repo.listarAsignaciones(validarFiltrosAsignacion(cuerpo(query)));
  },

  async entregasPendientes(): Promise<EntregaPendienteItem[]> {
    return repo.listarEntregasPendientes();
  },

  async historialEntregas() {
    return repo.listarHistorialEntregas();
  },

  async registrarEntrega(actor: ActorDonacion, body: unknown) {
    await asegurarCuentaActiva(actor);
    if (!tieneRol(actor, 'Administrador') || !(await repo.existeAdministrador(actor.id_usuario))) {
      throw new AppError('Solo un administrador puede registrar entregas.', 403);
    }

    const b = cuerpo(body);
    const idAsignacion = validarIdPositivo(b.id_asignacion, 'la asignación');
    const cantidad = redondear2(Number(b.cantidad));
    const lugar = typeof b.lugar_entrega === 'string' ? b.lugar_entrega.trim() : '';
    const observaciones = typeof b.observaciones === 'string' ? b.observaciones.trim() : '';

    if (!Number.isFinite(cantidad) || cantidad <= 0) throw new AppError('La cantidad entregada debe ser mayor que cero.', 400);
    if (!lugar || lugar.length > 180) throw new AppError('Indica un lugar de entrega válido (máximo 180 caracteres).', 400);
    if (observaciones.length > 2000) throw new AppError('Las observaciones no pueden superar 2000 caracteres.', 400);

    try {
      const idEntrega = await conTransaccion(async (c) =>
        repo.registrarEntrega(c, { id_asignacion: idAsignacion, cantidad, lugar_entrega: lugar, observaciones: observaciones || null, usuario_id: actor.id_usuario })
      );

      // Notificar al beneficiario y al donante de la entrega realizada
      try {
        const { rows } = await pool.query(
          `SELECT a.beneficiario_usuario_id, d.donante_usuario_id, d.codigo, d.id_donacion
           FROM asignacion_donacion a
           JOIN donacion d ON d.id_donacion = a.donacion_id
           WHERE a.id_asignacion = $1`,
          [idAsignacion]
        );
        const info = rows[0];
        if (info) {
          void notificacionService.notificarUsuarios({
            destinatarios: [Number(info.beneficiario_usuario_id)],
            tipo: 'ENTREGA_DONACION',
            titulo: `Entrega de donación ${info.codigo} registrada`,
            mensaje: `Se registró la entrega de ${formato(cantidad)} en ${lugar}.`,
            entidad: 'donacion',
            idEntidad: Number(info.id_donacion),
          });
          if (info.donante_usuario_id) {
            void notificacionService.notificarUsuarios({
              destinatarios: [Number(info.donante_usuario_id)],
              tipo: 'ENTREGA_DONACION_DONANTE',
              titulo: `Tu donación ${info.codigo} fue entregada`,
              mensaje: `Se completó una entrega de ${formato(cantidad)} de tu donación ${info.codigo} en ${lugar}.`,
              entidad: 'donacion',
              idEntidad: Number(info.id_donacion),
            });
          }
        }
      } catch { /* best effort */ }

      return { mensaje: 'Entrega registrada correctamente.', id_entrega: idEntrega };
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(error instanceof Error ? error.message : 'No se pudo registrar la entrega.', 409);
    }
  },

  async reporte(actor: ActorDonacion, query: unknown): Promise<ReporteDonaciones> {
    const filtros = { ...validarFiltrosDonacion(cuerpo(query)), incluirAnuladas: false };
    const [res, gastos] = await Promise.all([
      repo.listar(actor, filtros, { maxFilas: MAX_FILAS_REPORTE }),
      repo.listarGastosRecojo(filtros.desde, filtros.hasta),
    ]);
    return {
      filas: res.items,
      resumen: construirResumen(res.items, gastos),
      truncado: res.total > MAX_FILAS_REPORTE,
      generado_en: new Date().toISOString(),
    };
  },
};

const construirResumen = (filas: DonacionListaItem[], gastos: GastoRecojoItem[]): ResumenReporte => {
  const porTipo = new Map<string, number>();
  const porEstado = new Map<string, number>();
  const eco = new Map<string, { registrado: number; asignado: number; saldo: number }>();
  const bienes = new Map<string, { tipo: 'ALIMENTO' | 'MATERIAL'; unidad: string; registrado: number; asignado: number; saldo: number }>();

  for (const f of filas) {
    porTipo.set(f.tipo_donacion, (porTipo.get(f.tipo_donacion) ?? 0) + 1);
    porEstado.set(f.estado, (porEstado.get(f.estado) ?? 0) + 1);

    const asignado = f.cantidad_asignada ?? 0;
    const saldo = f.saldo ?? f.cantidad - asignado;

    if (f.tipo_donacion === 'ECONOMICO') {
      const k = (f.unidad ?? 'BOB').trim();
      const acc = eco.get(k) ?? { registrado: 0, asignado: 0, saldo: 0 };
      acc.registrado += f.cantidad;
      acc.asignado += asignado;
      acc.saldo += saldo;
      eco.set(k, acc);
    } else {
      const unidad = f.unidad ?? '';
      const k = `${f.tipo_donacion}|${unidad}`;
      const acc = bienes.get(k) ?? { tipo: f.tipo_donacion as 'ALIMENTO' | 'MATERIAL', unidad, registrado: 0, asignado: 0, saldo: 0 };
      acc.registrado += f.cantidad;
      acc.asignado += asignado;
      acc.saldo += saldo;
      bienes.set(k, acc);
    }
  }

  const gastosTotalBob = redondear2(gastos.reduce((s, g) => s + g.monto_bob, 0));

  return {
    total_donaciones: filas.length,
    por_tipo: [...porTipo].map(([tipo, n]) => ({ tipo: tipo as ResumenReporte['por_tipo'][number]['tipo'], cantidad_donaciones: n })),
    por_estado: [...porEstado].map(([estado, n]) => ({ estado: estado as EstadoDonacion, cantidad_donaciones: n })),
    economico: [...eco].map(([moneda, v]) => ({
      moneda,
      registrado: redondear2(v.registrado),
      asignado: redondear2(v.asignado),
      saldo: redondear2(moneda === 'BOB' ? Math.max(0, v.saldo - gastosTotalBob) : v.saldo),
    })),
    bienes: [...bienes.values()].map((v) => ({
      ...v,
      registrado: redondear2(v.registrado),
      asignado: redondear2(v.asignado),
      saldo: redondear2(v.saldo),
    })),
    gastos_recojo_bob: gastosTotalBob,
    gastos_recojo: gastos,
  };
};
