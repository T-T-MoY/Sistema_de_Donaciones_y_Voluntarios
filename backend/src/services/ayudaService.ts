import type { PoolClient } from 'pg';
import { donacionRepository } from '../repositories/donacionRepository';
import { coordenadas } from '../validators/ayudaValidator';
import bcrypt from 'bcrypt';
import { createHash } from 'crypto';
import { ayudaRepository as repo } from '../repositories/ayudaRepository';
import type { ActorAyuda } from '../models/ayudaModel';
import { TIPOS_AYUDA } from '../models/ayudaModel';
import { AppError } from '../utils/AppError';
import { notificacionService } from './notificacionService';
import {
  objeto,
  texto,
  idPositivo,
  opcion,
  fecha,
  validarFicha,
  validarSolicitud,
  validarApoyo,
  mismaVersion,
} from '../validators/ayudaValidator';

function admin(a: ActorAyuda) {
  if (!a.admin)
    throw new AppError('Esta acción requiere un administrador.', 403);
}
function propietario(a: ActorAyuda, id: number) {
  if (!a.admin && a.id !== id)
    throw new AppError('Registro no encontrado.', 404);
}
function existe<T>(r: T | null | undefined): T {
  if (!r) throw new AppError('Registro no encontrado.', 404);
  return r;
}
function pendiente(estado: string) {
  if (estado !== 'Pendiente')
    throw new AppError(
      'Solo se puede editar o evaluar una solicitud pendiente.',
      409,
    );
}

async function guardarDetalleEntrega(
  c: PoolClient,
  id: number,
  beneficiario: number,
  solicitud: number,
  b: Record<string, unknown>,
  actor: number,
  confirmar: boolean,
  actividadAnterior?: number,
) {
  const actividad = idPositivo(b.id_actividad);
  const actividadValida = await c.query(
    `SELECT 1 FROM actividad WHERE id_actividad=$1
    AND (estado IN ('Planificada','En_Curso') OR id_actividad=$2)
    AND (solicitud_ayuda_id IS NULL OR solicitud_ayuda_id=$3) FOR SHARE`,
    [actividad, actividadAnterior ?? null, solicitud],
  );
  if (!actividadValida.rowCount)
    throw new AppError(
      'Selecciona una actividad disponible para esta solicitud.',
      400,
    );
  if (
    !/^\d{1,12}(?:\.\d{1,2})?$/.test(String(b.cantidad)) ||
    Number(b.cantidad) <= 0
  )
    throw new AppError(
      'Ingresa una cantidad positiva con hasta dos decimales.',
      400,
    );
  const cantidad = Number(b.cantidad);
  let unidad = texto(b.unidad, 'Unidad', 1, 30);
  const lugar = texto(b.lugar_entrega, 'Lugar de entrega', 3, 180);
  const punto = coordenadas(b);
  if (punto.latitud == null || punto.longitud == null)
    throw new AppError('Marca el punto de entrega en el mapa.', 400);
  const asignacion =
    b.id_asignacion == null ? null : idPositivo(b.id_asignacion);
  let entrega = null;
  if (asignacion) {
    const { rows } = await c.query(
      `SELECT a.cantidad, u.codigo AS unidad FROM asignacion_donacion a
      JOIN donacion d ON d.id_donacion=a.donacion_id
      LEFT JOIN detalle_alimento da USING(id_donacion) LEFT JOIN detalle_material dm USING(id_donacion)
      JOIN unidad_medida u ON u.id_unidad=COALESCE(da.unidad_medida_id,dm.unidad_medida_id)
      WHERE a.id_asignacion=$1 AND a.beneficiario_usuario_id=$2 AND a.estado='ACTIVA'
      AND (a.solicitud_ayuda_id IS NULL OR a.solicitud_ayuda_id=$3) FOR UPDATE OF a`,
      [asignacion, beneficiario, solicitud],
    );
    if (!rows.length)
      throw new AppError(
        'Selecciona una asignación activa del beneficiario para esta solicitud.',
        409,
      );
    unidad = rows[0].unidad;
    const utilizada = await donacionRepository.cantidadEntregadaAsignacion(
      c,
      asignacion,
    );
    const reservada = await donacionRepository.reservadoParaAyudas(
      c,
      asignacion,
      id,
    );
    if (
      cantidad >
      Number((Number(rows[0].cantidad) - utilizada - reservada).toFixed(2))
    )
      throw new AppError('La cantidad supera el saldo de la asignación.', 409);
    if (confirmar) {
      try {
        entrega = await donacionRepository.registrarEntrega(c, {
          id_asignacion: asignacion,
          cantidad,
          lugar_entrega: lugar,
          observaciones: `Apoyo AYU-${String(id).padStart(6, '0')}`,
          usuario_id: actor,
          id_apoyo: id,
          fecha_entrega: String(b.fecha_entrega),
        });
      } catch (e) {
        if (
          e instanceof Error &&
          e.message.startsWith('Inventario insuficiente')
        )
          throw new AppError(e.message, 409);
        throw e;
      }
    }
  }
  await c.query(
    `UPDATE apoya_a SET id_actividad=$2,cantidad=$3,unidad=$4,lugar_entrega=$5,
    latitud=$6,longitud=$7,id_asignacion=$8,id_entrega=$9 WHERE id_apoyo=$1`,
    [
      id,
      actividad,
      cantidad,
      unidad,
      lugar,
      punto.latitud,
      punto.longitud,
      asignacion,
      entrega,
    ],
  );
}

export const ayudaService = {
  async acceso(id: unknown) {
    const actorId = idPositivo(id);
    const cuenta = await repo.actor(actorId);
    if (!cuenta || cuenta.estado !== 'Activo')
      throw new AppError('La cuenta no está activa.', 403);
    return {
      id: actorId,
      admin: !!cuenta.admin,
      beneficiario: !!cuenta.beneficiario,
    };
  },
  async actor(id: unknown): Promise<ActorAyuda> {
    const a = await this.acceso(id);
    if (!a.admin && !a.beneficiario)
      throw new AppError(
        'Debes registrar tu ficha de beneficiario desde Inicio para acceder.',
        403,
      );
    return a;
  },
  async catalogos(a: ActorAyuda) {
    return {
      tipos_ayuda: TIPOS_AYUDA,
      actividades: a.admin ? await repo.actividades() : [],
      asignaciones: a.admin
        ? await donacionRepository.listarEntregasPendientes()
        : [],
      campanas: a.admin ? await repo.campanas() : [],
      responsables: a.admin ? await repo.responsables() : [],
      usuarios: a.admin ? await repo.usuariosDisponibles() : [],
    };
  },
  async fichas(a: ActorAyuda) {
    return repo.fichas(a.admin ? null : a.id);
  },
  async guardarFicha(
    a: ActorAyuda,
    id: unknown,
    body: unknown,
    idSolicitudAsociar?: number,
  ) {
    const b = objeto(body);
    const nueva = id === null;
    if (nueva) admin(a);
    const seleccionado = nueva
      ? b.usuario_existente_id
        ? idPositivo(b.usuario_existente_id)
        : null
      : idPositivo(id);
    if (seleccionado) propietario(a, seleccionado);
    let password = '';
    if (nueva && !seleccionado) {
      password = texto(b.password, 'Contraseña inicial', 8, 100);
      if (
        !/[A-Z]/.test(password) ||
        !/[a-z]/.test(password) ||
        !/[0-9]/.test(password)
      )
        throw new AppError(
          'La contraseña necesita mayúscula, minúscula y número.',
          400,
        );
      password = await bcrypt.hash(password, 10);
    }
    const guardado = await repo.transaccion(async (c) => {
      const actual = seleccionado ? await repo.ficha(seleccionado, c) : null;
      if (!nueva) existe(actual);
      if (nueva && actual)
        throw new AppError(
          'Esta cuenta ya tiene una ficha de beneficiario.',
          409,
        );
      const d = validarFicha(
        {
          ...b,
          estado: a.admin ? b.estado : actual.estado,
        },
        nueva,
      );
      if (!a.admin) {
        if (b.estado !== undefined && b.estado !== actual.estado)
          throw new AppError(
            'Solo un administrador puede cambiar la verificación.',
            403,
          );
        if (
          d.documento !== actual.documento ||
          d.tipo_beneficiario !== actual.tipo_beneficiario ||
          d.tipo_documento !== actual.tipo_documento
        )
          d.estado = 'Pendiente';
      }
      if (
        a.admin &&
        seleccionado === a.id &&
        d.estado !== (actual?.estado || 'Pendiente')
      )
        throw new AppError(
          'No puedes verificar ni rechazar tu propia ficha.',
          403,
        );
      let usuarioId = seleccionado;
      if (nueva && usuarioId) {
        const u = existe(await repo.usuario(c, usuarioId));
        if (u.estado !== 'Activo')
          throw new AppError('La cuenta seleccionada debe estar activa.', 400);
      }
      if (!usuarioId) usuarioId = await repo.crearUsuario(c, d, password);
      await repo.guardarFicha(
        c,
        usuarioId,
        d,
        a.admin && d.estado !== 'Pendiente' ? a.id : null,
        nueva,
      );
      if (idSolicitudAsociar) {
        const { rowCount } = await c.query(
          `UPDATE solicitud_ayuda SET beneficiario_usuario_id = $1
          WHERE id_solicitud = $2
          AND (SELECT count(*)::int FROM apoya_a WHERE id_solicitud = $2) = 0`,
          [usuarioId, idSolicitudAsociar],
        );
        if (rowCount === 0)
          throw new AppError(
            'La solicitud seleccionada no existe o ya tiene un apoyo vinculado.',
            409,
          );
      }
      return usuarioId;
    });
    return repo.ficha(guardado);
  },
  async solicitudes(a: ActorAyuda) {
    return repo.solicitudes(a.admin ? null : a.id);
  },
  async detalleSolicitud(a: ActorAyuda, id: unknown) {
    const s = existe(await repo.solicitud(idPositivo(id)));
    propietario(a, s.beneficiario_usuario_id);
    return {
      ...s,
      evaluaciones: await repo.evaluaciones(s.id_solicitud),
      adjuntos: await repo.adjuntos(s.id_solicitud),
    };
  },
  async guardarSolicitud(a: ActorAyuda, id: unknown, body: unknown) {
    const b = objeto(body);
    const sid = await repo.transaccion(async (c) => {
      const actual =
        id === null ? null : existe(await repo.solicitud(idPositivo(id), c));
      const bid = actual
        ? actual.beneficiario_usuario_id
        : a.admin
          ? idPositivo(b.beneficiario_usuario_id)
          : a.id;
      propietario(a, bid);
      if (
        !a.admin &&
        b.beneficiario_usuario_id !== undefined &&
        idPositivo(b.beneficiario_usuario_id) !== a.id
      )
        throw new AppError(
          'No puedes presentar solicitudes para otra persona.',
          403,
        );
      const f = existe(await repo.ficha(bid, c));
      if (f.estado_cuenta !== 'Activo' || f.estado === 'Rechazado')
        throw new AppError(
          'El beneficiario debe tener una cuenta activa y una ficha pendiente o verificada.',
          400,
        );
      const d = validarSolicitud(b, bid);
      if (actual) {
        pendiente(actual.estado);
        mismaVersion(actual.version, b.version);
        await repo.actualizarSolicitud(c, actual.id_solicitud, d);
        return actual.id_solicitud;
      }
      return repo.crearSolicitud(c, d, a.id);
    });
    if (id === null) {
      const benefNombre = await notificacionService.nombreUsuario(a.id);
      void notificacionService.notificarRoles(
        { admins: true, coordinadores: true, excluirUsuarioId: a.id },
        {
          tipo: 'NUEVA_SOLICITUD_AYUDA',
          titulo: 'Nueva solicitud de ayuda registrada',
          mensaje: `${benefNombre} registró una solicitud de ayuda (${String(b.tipo_ayuda || 'General')}, prioridad ${String(b.prioridad || 'Media')}).`,
          entidad: 'solicitud_ayuda',
          idEntidad: sid,
        }
      );
    }
    return this.detalleSolicitud(a, sid);
  },
  async evaluar(a: ActorAyuda, id: unknown, body: unknown) {
    admin(a);
    const sid = idPositivo(id),
      b = objeto(body);
    const estado = opcion(
      b.estado,
      ['Pendiente', 'Aprobada', 'Rechazada'],
      'Resolución',
    );
    const observaciones = texto(
      b.observaciones,
      'Observaciones de evaluación',
      5,
      2000,
    );
    const esCampana = b.es_campana === true;
    if (b.revisada !== true || b.evaluada !== true)
      throw new AppError(
        'Confirma que revisaste y evaluaste la solicitud.',
        400,
      );
    let beneficiarioIdNotif: number | null = null;
    await repo.transaccion(async (c) => {
      const s = existe(await repo.solicitud(sid, c));
      beneficiarioIdNotif = s.beneficiario_usuario_id;
      pendiente(s.estado);
      mismaVersion(s.version, b.version);
      if (s.beneficiario_usuario_id === a.id)
        throw new AppError('No puedes evaluar tu propia solicitud.', 403);
      const f = existe(await repo.ficha(s.beneficiario_usuario_id, c));
      if (
        estado === 'Aprobada' &&
        (f.estado !== 'Verificado' || f.estado_cuenta !== 'Activo')
      )
        throw new AppError(
          'Verifica al beneficiario y activa su cuenta antes de aprobar la ayuda.',
          400,
        );
      const documentos = await repo.adjuntos(sid, c);
      const revisiones = objeto(b.documentos ?? {});
      for (const doc of documentos) {
        const revision = opcion(
          revisiones[doc.id_adjunto] ?? doc.revision,
          ['Pendiente', 'Aceptado', 'Corregir', 'Rechazado'],
          'Revisión del documento',
        );
        if (
          estado === 'Aprobada' &&
          !esCampana &&
          revision !== 'Aceptado'
        )
          throw new AppError(
            'Acepta cada documento antes de aprobar la solicitud.',
            400,
          );
        if (revision !== doc.revision)
          await c.query(
            'UPDATE solicitud_ayuda_adjunto SET revision=$2,revisado_por=$3,revisado_en=now() WHERE id_adjunto=$1',
            [doc.id_adjunto, revision, a.id],
          );
      }
      await repo.evaluar(c, sid, a.id, estado, observaciones);
    });
    if (beneficiarioIdNotif && (estado === 'Aprobada' || estado === 'Rechazada')) {
      void notificacionService.notificarUsuarios({
        destinatarios: [beneficiarioIdNotif],
        tipo: estado === 'Aprobada' ? 'SOLICITUD_AYUDA_APROBADA' : 'SOLICITUD_AYUDA_RECHAZADA',
        titulo:
          estado === 'Aprobada'
            ? 'Tu solicitud de ayuda fue aprobada'
            : 'Tu solicitud de ayuda fue rechazada',
        mensaje: `Tu solicitud de ayuda #${sid} fue ${estado.toLowerCase()}. ${observaciones}`,
        entidad: 'solicitud_ayuda',
        idEntidad: sid,
      });
    }
    return this.detalleSolicitud(a, sid);
  },
  async apoyos(a: ActorAyuda) {
    return repo.apoyos(a.admin ? null : a.id);
  },
  async detalleApoyo(a: ActorAyuda, id: unknown) {
    const r = existe(await repo.apoyo(idPositivo(id)));
    propietario(a, r.beneficiario_usuario_id);
    return {
      ...r,
      historial: await repo.historial(r.id_apoyo),
      evidencias: await repo.evidencias(r.id_apoyo),
    };
  },
  async crearApoyo(a: ActorAyuda, body: unknown) {
    admin(a);
    const b = objeto(body),
      sid = idPositivo(b.id_solicitud),
      cid = idPositivo(b.id_actividad),
      d = validarApoyo(b);
    const id = await repo.transaccion(async (c) => {
      const s = existe(await repo.solicitud(sid, c));
      if (s.estado !== 'Aprobada')
        throw new AppError(
          'Solo se puede asociar una actividad a solicitudes aprobadas.',
          409,
        );
      const f = existe(await repo.ficha(s.beneficiario_usuario_id, c));
      if (f.estado !== 'Verificado' || f.estado_cuenta !== 'Activo')
        throw new AppError(
          'El beneficiario debe estar verificado y activo.',
          400,
        );
      if (
        !(await repo.responsables(c)).some(
          (r) => r.id_usuario === d.responsable_id,
        )
      )
        throw new AppError('Selecciona un responsable activo.', 400);
      const id = await repo.crearApoyo(
        c,
        sid,
        s.beneficiario_usuario_id,
        cid,
        d,
        a.id,
      );
      await guardarDetalleEntrega(
        c,
        id,
        s.beneficiario_usuario_id,
        sid,
        b,
        a.id,
        false,
      );
      await repo.evento(
        c,
        id,
        a.id,
        'Pendiente',
        `Vínculo registrado. ${d.descripcion}`,
      );
      return id;
    });
    const detalleAp = await this.detalleApoyo(a, id);
    if (detalleAp?.beneficiario_usuario_id) {
      void notificacionService.notificarUsuarios({
        destinatarios: [Number(detalleAp.beneficiario_usuario_id)],
        tipo: 'NUEVO_APOYO_AYUDA',
        titulo: 'Se programó un apoyo para tu solicitud',
        mensaje: `Se asignó apoyo (${d.tipo_apoyo}) a tu solicitud de ayuda #${sid}.`,
        entidad: 'apoyo',
        idEntidad: id,
      });
    }
    if (d.responsable_id && d.responsable_id !== a.id) {
      void notificacionService.notificarUsuarios({
        destinatarios: [d.responsable_id],
        tipo: 'RESPONSABLE_APOYO',
        titulo: 'Asignación como responsable de entrega',
        mensaje: `Se te asignó como responsable del apoyo #${id} (${d.tipo_apoyo}).`,
        entidad: 'apoyo',
        idEntidad: id,
      });
    }
    return detalleAp;
  },
  async actualizarApoyo(a: ActorAyuda, id: unknown, body: unknown) {
    admin(a);
    const aid = idPositivo(id),
      b = objeto(body),
      d = validarApoyo(b);
    const estado = opcion(
      b.estado,
      ['Pendiente', 'Preparada', 'Entregada'],
      'Estado de entrega',
    );
    const entrega =
      estado === 'Entregada'
        ? fecha(b.fecha_entrega, 'Fecha real de entrega')
        : null;
    const firma = b.firma_recepcion
      ? texto(String(b.firma_recepcion), 'Firma de recepción', 1, 150)
      : null;
    if (estado !== 'Entregada' && b.fecha_entrega)
      throw new AppError(
        'Una ayuda pendiente o preparada no puede tener fecha de entrega.',
        400,
      );
    await repo.transaccion(async (c) => {
      const actual = existe(await repo.apoyo(aid, c));
      mismaVersion(actual.version, b.version);
      if (actual.estado === 'Entregada')
        throw new AppError(
          'La entrega ya fue confirmada y no se puede modificar.',
          409,
        );
      if (actual.estado === 'Pendiente' && estado === 'Entregada')
        throw new AppError('Primero prepara la entrega.', 409);
      if (actual.estado === 'Preparada' && estado === 'Pendiente')
        throw new AppError(
          'Una entrega preparada no puede volver a pendiente.',
          409,
        );
      if (
        !(await repo.responsables(c)).some(
          (r) => r.id_usuario === d.responsable_id,
        )
      )
        throw new AppError('Selecciona un responsable activo.', 400);
      if (
        entrega &&
        entrega <
          new Intl.DateTimeFormat('en-CA', {
            timeZone: 'America/La_Paz',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
          }).format(new Date(actual.creado_en))
      )
        throw new AppError(
          'La entrega no puede ser anterior a la asignación.',
          400,
        );
      await guardarDetalleEntrega(
        c,
        aid,
        actual.beneficiario_usuario_id,
        actual.id_solicitud,
        b,
        a.id,
        estado === 'Entregada',
        actual.id_actividad,
      );
      await repo.actualizarApoyo(c, aid, d, estado, entrega, firma);
      await repo.evento(
        c,
        aid,
        a.id,
        estado,
        `${estado === actual.estado ? 'Apoyo actualizado' : estado === 'Preparada' ? 'Entrega preparada' : 'Entrega confirmada'}. ${d.descripcion}${entrega ? ' Fecha real: ' + entrega : ''}`,
      );
    });
    const detalleActualizado = await this.detalleApoyo(a, aid);
    if (detalleActualizado?.beneficiario_usuario_id) {
      void notificacionService.notificarUsuarios({
        destinatarios: [Number(detalleActualizado.beneficiario_usuario_id)],
        tipo: 'ACTUALIZACION_APOYO',
        titulo: `Actualización de entrega (${estado})`,
        mensaje: `El apoyo #${aid} vinculado a tu solicitud pasó a estado "${estado}".`,
        entidad: 'apoyo',
        idEntidad: aid,
      });
    }
    return detalleActualizado;
  },
  async adjuntar(a: ActorAyuda, id: unknown, archivos: Express.Multer.File[]) {
    const sid = idPositivo(id);
    if (!archivos.length || archivos.length > 5)
      throw new AppError('Adjunta entre 1 y 5 archivos.', 400);
    const files = archivos.map((f) => {
      const hex = f.buffer.subarray(0, 8).toString('hex');
      const mime = hex.startsWith('255044462d')
        ? 'application/pdf'
        : hex.startsWith('ffd8ff')
          ? 'image/jpeg'
          : hex === '89504e470d0a1a0a'
            ? 'image/png'
            : null;
      if (!mime || mime !== f.mimetype || f.size > 10485760)
        throw new AppError(
          'Usa archivos PDF, JPG o PNG válidos de hasta 10 MB.',
          400,
        );
      return {
        nombre: f.originalname.replace(/[\\/\x00-\x1f]/g, '_').slice(0, 180),
        mime,
        buffer: f.buffer,
      };
    });
    await repo.transaccion(async (c) => {
      const s = existe(await repo.solicitud(sid, c));
      propietario(a, s.beneficiario_usuario_id);
      pendiente(s.estado);
      if ((await repo.adjuntos(sid, c)).length + files.length > 5)
        throw new AppError(
          'Cada solicitud admite un máximo de 5 adjuntos.',
          400,
        );
      for (const f of files) await repo.adjuntar(c, sid, f);
      await repo.incrementarVersionSolicitud(c, sid);
    });
    return repo.adjuntos(sid);
  },
  async subirEvidencia(
    a: ActorAyuda,
    id: unknown,
    foto: Express.Multer.File | undefined,
    descripcion: unknown,
  ) {
    admin(a);
    const aid = idPositivo(id);
    if (!foto || foto.size > 5 * 1024 * 1024 || foto.buffer.length < 12)
      throw new AppError(
        'Selecciona una foto JPG, PNG o WEBP de hasta 5 MB.',
        400,
      );
    const bytes = foto.buffer;
    const pdf =
      bytes.toString('ascii', 0, 5) === '%PDF-' &&
      bytes.subarray(-1024).includes(Buffer.from('%%EOF'));
    const mime = pdf
      ? 'application/pdf'
      : bytes.subarray(0, 3).toString('hex') === 'ffd8ff' &&
          bytes.subarray(-2).toString('hex') === 'ffd9'
        ? 'image/jpeg'
        : bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' &&
            bytes.subarray(-8, -4).toString() === 'IEND'
          ? 'image/png'
          : bytes.toString('ascii', 0, 4) === 'RIFF' &&
              bytes.toString('ascii', 8, 12) === 'WEBP' &&
              bytes.readUInt32LE(4) === bytes.length - 8
            ? 'image/webp'
            : null;
    if (!mime || foto.mimetype !== mime)
      throw new AppError(
        'Selecciona un PDF escaneado o una imagen JPG, PNG o WEBP válida.',
        400,
      );
    const detalle =
      descripcion === undefined || descripcion === ''
        ? ''
        : texto(descripcion, 'Descripción de la foto', 0, 500);
    const nombre =
      foto.originalname.replace(/[\\/\x00-\x1f]/g, '_').slice(0, 180) ||
      'evidencia';
    await repo.transaccion(async (c) => {
      const apoyo = existe(await repo.apoyo(aid, c));
      if (
        apoyo.estado !== 'Entregada' &&
        !(pdf && apoyo.estado === 'Preparada')
      )
        throw new AppError(
          'Confirma primero la entrega para adjuntar su evidencia.',
          409,
        );
      if (
        (await repo.evidencias(aid, c)).filter(
          (e) => (e.mime === 'application/pdf') === pdf,
        ).length >= 5
      )
        throw new AppError(
          'Se admiten cinco archivos por tipo de evidencia.',
          400,
        );
      const guardada = await repo.guardarEvidencia(c, aid, a.id, {
        nombre,
        mime,
        buffer: bytes,
        descripcion: detalle,
        sha256: createHash('sha256').update(bytes).digest('hex'),
      });
      if (!guardada)
        throw new AppError(
          'Esta fotografía ya está adjunta a la entrega.',
          409,
        );
      await repo.evento(
        c,
        aid,
        a.id,
        apoyo.estado,
        `${pdf ? 'Constancia escaneada' : 'Evidencia fotográfica'} adjuntada: ${nombre}${detalle ? ' — ' + detalle : ''}`,
      );
    });
    const detalleActualizado = await this.detalleApoyo(a, aid);
    if (detalleActualizado?.beneficiario_usuario_id) {
      void notificacionService.notificarUsuarios({
        destinatarios: [Number(detalleActualizado.beneficiario_usuario_id)],
        tipo: 'EVIDENCIA_APOYO',
        titulo: 'Evidencia de entrega adjuntada',
        mensaje: `Se adjuntó un respaldo (${nombre}) al apoyo #${aid} en estado "${detalleActualizado.estado}".`,
        entidad: 'apoyo',
        idEntidad: aid,
      });
    }
    return detalleActualizado;
  },
  async verEvidencia(a: ActorAyuda, id: unknown) {
    const f = existe(await repo.evidencia(idPositivo(id)));
    const apoyo = existe(await repo.apoyo(f.id_apoyo));
    propietario(a, apoyo.beneficiario_usuario_id);
    return f;
  },
  async descargar(a: ActorAyuda, id: unknown) {
    const f = existe(await repo.adjunto(idPositivo(id)));
    const s = existe(await repo.solicitud(f.id_solicitud));
    propietario(a, s.beneficiario_usuario_id);
    return f;
  },
};
