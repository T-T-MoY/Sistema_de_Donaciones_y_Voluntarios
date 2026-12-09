// src/repositories/donacionRepository.ts
import type { PoolClient } from 'pg';
import { pool } from '../config/database';
import {
  ESTADOS_MATERIAL,
  METODOS_PAGO,
  MONEDAS,
  TIPOS_DONACION,
  ESTADOS_DONACION,
  TARIFAS_TRANSPORTE_BOLIVIA,
} from '../models/donacionModel';
import type {
  ActorDonacion,
  AsignacionItem,
  AuditoriaItem,
  BeneficiarioAsignable,
  CatalogosDonacion,
  ComprobanteItem,
  DonacionDetalle,
  DonacionListaItem,
  DonacionNormalizada,
  EntregaPendienteItem,
  DonanteBusqueda,
  EstadoDonacion,
  EstadoRecojo,
  EstanteAlmacen,
  FiltrosAsignacion,
  FiltrosDonacion,
  FondoEconomicoResumen,
  FondoMonedaResumen,
  FondoMovimientoItem,
  GastoRecojoItem,
  Modalidad,
  Paginado,
  RecojoDetalle,
  RecojoInputNormalizado,
  TipoDonacion,
  VoluntarioRecojo,
} from '../models/donacionModel';

type Db = Pick<PoolClient, 'query'>;
const db = (client?: Db): Db => client ?? pool;

const AHORA = `(CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz')`;
const TS = (col: string): string => `to_char(${col}, 'YYYY-MM-DD"T"HH24:MI:SS')`;

const num = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));
const numReq = (v: unknown): number => Number(v ?? 0);

export const conTransaccion = async <T>(fn: (client: PoolClient) => Promise<T>): Promise<T> => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const resultado = await fn(client);
    await client.query('COMMIT');
    return resultado;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackErr) {
      console.error('⚠️  Error en ROLLBACK de donaciones:', rollbackErr);
    }
    throw err;
  } finally {
    client.release();
  }
};

const FROM_BASE = `
  FROM donacion d
  LEFT JOIN usuario ud ON ud.id_usuario = d.donante_usuario_id
  LEFT JOIN usuario uv_l ON uv_l.id_usuario = d.voluntario_usuario_id
  LEFT JOIN donacion_recojo rec ON rec.id_donacion = d.id_donacion
  LEFT JOIN usuario uv_rec ON uv_rec.id_usuario = rec.voluntario_usuario_id
  LEFT JOIN detalle_alimento  da  ON da.id_donacion = d.id_donacion
  LEFT JOIN detalle_material  dm  ON dm.id_donacion = d.id_donacion
  LEFT JOIN detalle_economico de  ON de.id_donacion = d.id_donacion
  LEFT JOIN donacion_categoria cat ON cat.id_categoria = COALESCE(da.categoria_id, dm.categoria_id)
  LEFT JOIN unidad_medida um       ON um.id_unidad     = COALESCE(da.unidad_medida_id, dm.unidad_medida_id)
  LEFT JOIN campana c              ON c.id_campana     = d.campana_id
  LEFT JOIN LATERAL (
    SELECT COALESCE(SUM(a.cantidad), 0) AS asignada
      FROM asignacion_donacion a
     WHERE a.donacion_id = d.id_donacion AND a.estado = 'ACTIVA'
  ) asg ON TRUE
`;

const COLS_LISTA = `
  d.id_donacion, d.codigo, d.tipo_donacion, d.modalidad, d.es_anonima,
  d.cantidad, d.cantidad_recibida,
  COALESCE(um.codigo, de.moneda_codigo) AS unidad,
  cat.nombre AS categoria,
  d.descripcion, ${TS('d.fecha_donacion')} AS fecha_donacion,
  d.campana_id, c.nombre AS campana_nombre, d.estado, d.version,
  d.donante_usuario_id,
  CASE WHEN d.es_anonima THEN 'Donante Anónimo' ELSE (ud.nombre || ' ' || ud.apellido) END AS donante_nombre,
  COALESCE(rec.voluntario_usuario_id, d.voluntario_usuario_id) AS voluntario_usuario_id,
  COALESCE(uv_rec.nombre || ' ' || uv_rec.apellido, uv_l.nombre || ' ' || uv_l.apellido) AS voluntario_nombre,
  (rec.id_recojo IS NOT NULL) AS tiene_recojo,
  rec.estado_recojo,
  rec.tipo_transporte AS recojo_tipo_transporte,
  rec.costo_transporte_bob AS recojo_costo_bob,
  rec.financiado_por AS recojo_financiado_por,
  asg.asignada AS cantidad_asignada,
  (d.cantidad_recibida - asg.asignada) AS saldo,
  (SELECT SUM(x.cantidad) FROM asignacion_donacion x
    WHERE x.donacion_id = d.id_donacion AND x.beneficiario_usuario_id = $1 AND x.estado = 'ACTIVA') AS cantidad_beneficiario
`;

const FROM_DETALLE = `
  ${FROM_BASE}
  LEFT JOIN usuario ur ON ur.id_usuario = d.registrado_por_usuario_id
  LEFT JOIN usuario uv ON uv.id_usuario = d.voluntario_usuario_id
`;

const COLS_DETALLE = `
  ${COLS_LISTA},
  d.registrado_por_usuario_id, (ur.nombre || ' ' || ur.apellido) AS registrado_por_nombre,
  (uv.nombre || ' ' || uv.apellido) AS voluntario_nombre_det,
  d.motivo_anulacion, ${TS('d.fecha_anulacion')} AS fecha_anulacion,
  COALESCE(da.categoria_id, dm.categoria_id) AS categoria_id,
  COALESCE(da.nombre_producto, dm.nombre_material) AS nombre_item,
  COALESCE(da.unidad_medida_id, dm.unidad_medida_id) AS unidad_medida_id,
  um.nombre AS unidad_nombre,
  to_char(da.fecha_vencimiento, 'YYYY-MM-DD') AS fecha_vencimiento,
  dm.estado_material,
  de.monto, de.moneda_codigo, de.metodo_pago, de.referencia_pago
`;

const condicionAlcance = (actor: ActorDonacion): string | null => {
  const roles = actor.roles?.length ? actor.roles : [actor.rol];
  if (roles.includes('Administrador')) return null;

  const partes: string[] = [];
  if (roles.includes('Donante') || roles.includes('Voluntario') || roles.includes('Beneficiario')) {
    partes.push('d.donante_usuario_id = $1');
    partes.push('(d.registrado_por_usuario_id = $1 AND d.es_anonima = TRUE)');
  }
  if (roles.includes('Voluntario')) {
    partes.push('d.voluntario_usuario_id = $1');
    partes.push('d.registrado_por_usuario_id = $1');
    partes.push('rec.voluntario_usuario_id = $1');
  }
  if (roles.includes('Beneficiario')) {
    partes.push(`EXISTS (SELECT 1 FROM asignacion_donacion s
                          WHERE s.donacion_id = d.id_donacion
                            AND s.beneficiario_usuario_id = $1 AND s.estado = 'ACTIVA')`);
  }
  return partes.length ? `(${partes.join(' OR ')})` : 'FALSE';
};

const construirWhere = (actor: ActorDonacion, f: FiltrosDonacion): { where: string; params: unknown[] } => {
  const params: unknown[] = [actor.id_usuario];
  const cond: string[] = [];
  const add = (v: unknown): string => {
    params.push(v);
    return `$${params.length}`;
  };

  const alcance = condicionAlcance(actor);
  if (alcance) cond.push(alcance);

  if (f.desde) cond.push(`d.fecha_donacion >= ${add(f.desde)}::date`);
  if (f.hasta) cond.push(`d.fecha_donacion < (${add(f.hasta)}::date + INTERVAL '1 day')`);
  if (f.tipo) cond.push(`d.tipo_donacion = ${add(f.tipo)}`);
  if (f.campana_id) cond.push(`d.campana_id = ${add(f.campana_id)}`);
  if (f.donante_id) cond.push(`d.donante_usuario_id = ${add(f.donante_id)}`);
  if (f.voluntario_id) cond.push(`(d.voluntario_usuario_id = ${add(f.voluntario_id)} OR rec.voluntario_usuario_id = ${add(f.voluntario_id)})`);

  if (f.estado) cond.push(`d.estado = ${add(f.estado)}`);
  else if (f.incluirAnuladas === false) cond.push(`d.estado <> 'ANULADA'`);

  if (f.asignables) {
    cond.push(`d.estado IN ('REGISTRADA', 'ASIGNADA_PARCIAL')`);
    cond.push(`(d.cantidad_recibida - asg.asignada) > 0`);
    if (f.hoy) cond.push(`(da.id_donacion IS NULL OR da.fecha_vencimiento >= ${add(f.hoy)}::date)`);
  }

  const roles = actor.roles?.length ? actor.roles : [actor.rol];
  const veDonante = roles.includes('Administrador') || roles.includes('Voluntario');
  if (f.q) {
    const p = add(`%${f.q.replace(/[\\%_]/g, '\\$&')}%`);
    if (veDonante) {
      cond.push(`(d.codigo ILIKE ${p} OR d.descripcion ILIKE ${p} OR ud.nombre ILIKE ${p}
                  OR ud.apellido ILIKE ${p} OR (ud.nombre || ' ' || ud.apellido) ILIKE ${p}
                  OR ud.correo ILIKE ${p} OR (d.es_anonima AND 'anónimo' ILIKE ${p}))`);
    } else if (roles.includes('Donante')) {
      cond.push(`(d.codigo ILIKE ${p} OR d.descripcion ILIKE ${p})`);
    } else {
      cond.push(`d.codigo ILIKE ${p}`);
    }
  }

  return { where: cond.length ? `WHERE ${cond.join(' AND ')}` : '', params };
};

type Fila = Record<string, unknown>;

const mapearLista = (r: Fila): DonacionListaItem => ({
  id_donacion: Number(r.id_donacion),
  codigo: String(r.codigo),
  tipo_donacion: r.tipo_donacion as TipoDonacion,
  modalidad: r.modalidad as Modalidad,
  es_anonima: Boolean(r.es_anonima),
  cantidad: numReq(r.cantidad),
  cantidad_recibida: numReq(r.cantidad_recibida),
  unidad: (r.unidad as string | null) ?? null,
  categoria: (r.categoria as string | null) ?? null,
  descripcion: (r.descripcion as string | null) ?? null,
  fecha_donacion: String(r.fecha_donacion),
  campana_id: num(r.campana_id),
  campana_nombre: (r.campana_nombre as string | null) ?? null,
  estado: r.estado as EstadoDonacion,
  version: Number(r.version),
  donante_usuario_id: num(r.donante_usuario_id),
  donante_nombre: (r.donante_nombre as string | null) ?? null,
  voluntario_usuario_id: num(r.voluntario_usuario_id),
  voluntario_nombre: (r.voluntario_nombre as string | null) ?? null,
  tiene_recojo: Boolean(r.tiene_recojo),
  estado_recojo: (r.estado_recojo as EstadoRecojo | null) ?? null,
  recojo_tipo_transporte: (r.recojo_tipo_transporte as DonacionListaItem['recojo_tipo_transporte']) ?? null,
  recojo_costo_bob: r.recojo_costo_bob !== null && r.recojo_costo_bob !== undefined ? Number(r.recojo_costo_bob) : null,
  recojo_financiado_por: (r.recojo_financiado_por as DonacionListaItem['recojo_financiado_por']) ?? null,
  cantidad_asignada: num(r.cantidad_asignada),
  saldo: num(r.saldo),
  cantidad_beneficiario: num(r.cantidad_beneficiario),
});

const mapearAsignacion = (r: Fila): AsignacionItem => ({
  id_asignacion: Number(r.id_asignacion),
  donacion_id: Number(r.donacion_id),
  donacion_codigo: String(r.donacion_codigo),
  tipo_donacion: r.tipo_donacion as TipoDonacion,
  unidad: (r.unidad as string | null) ?? null,
  beneficiario_usuario_id: Number(r.beneficiario_usuario_id),
  beneficiario_nombre: String(r.beneficiario_nombre),
  solicitud_ayuda_id: num(r.solicitud_ayuda_id),
  cantidad: numReq(r.cantidad),
  fecha_asignacion: String(r.fecha_asignacion),
  estado: r.estado as AsignacionItem['estado'],
  observaciones: (r.observaciones as string | null) ?? null,
  motivo_cancelacion: (r.motivo_cancelacion as string | null) ?? null,
  fecha_cancelacion: (r.fecha_cancelacion as string | null) ?? null,
});

const mapearRecojo = (r: Fila): RecojoDetalle => ({
  id_recojo: Number(r.id_recojo),
  id_donacion: Number(r.id_donacion),
  donacion_codigo: r.donacion_codigo ? String(r.donacion_codigo) : undefined,
  voluntario_usuario_id: num(r.voluntario_usuario_id),
  voluntario_nombre: (r.voluntario_nombre as string | null) ?? null,
  voluntarios_requeridos: Number(r.voluntarios_requeridos ?? 1),
  voluntarios_inscritos: Number(r.voluntarios_inscritos ?? 0),
  direccion_recojo: String(r.direccion_recojo),
  fecha_programada: String(r.fecha_programada).slice(0, 10),
  hora_inicio: String(r.hora_inicio).slice(0, 5),
  hora_fin: String(r.hora_fin).slice(0, 5),
  latitud: num(r.latitud),
  longitud: num(r.longitud),
  descripcion_carga: String(r.descripcion_carga),
  tamano_carga: r.tamano_carga as RecojoDetalle['tamano_carga'],
  tipo_transporte: r.tipo_transporte as RecojoDetalle['tipo_transporte'],
  costo_transporte_bob: numReq(r.costo_transporte_bob),
  financiado_por: r.financiado_por as RecojoDetalle['financiado_por'],
  estado_recojo: r.estado_recojo as EstadoRecojo,
  fecha_recojo: (r.fecha_recojo as string | null) ?? null,
  observaciones: (r.observaciones as string | null) ?? null,
  donante_nombre: (r.donante_nombre as string | null) ?? null,
  campana_nombre: (r.campana_nombre as string | null) ?? null,
  tipo_donacion: r.tipo_donacion ? (r.tipo_donacion as TipoDonacion) : undefined,
  mi_participacion_estado: (r.mi_participacion_estado as string | null) ?? null,
});

export const donacionRepository = {
  async catalogos(): Promise<CatalogosDonacion> {
    const [cats, unis, ests] = await Promise.all([
      pool.query(`SELECT id_categoria, nombre, tipo FROM donacion_categoria WHERE activa ORDER BY tipo, nombre`),
      pool.query(`SELECT id_unidad, codigo, nombre, permite_decimales FROM unidad_medida WHERE activa ORDER BY id_unidad`),
      pool.query(`SELECT id_estante, codigo, nombre, pasillo, nivel, tipo_permitido, capacidad_ref, activo FROM almacen_estante WHERE activo ORDER BY pasillo, codigo`),
    ]);
    return {
      categorias: cats.rows,
      unidades: unis.rows,
      estantes: ests.rows,
      tarifas_transporte: TARIFAS_TRANSPORTE_BOLIVIA,
      monedas: MONEDAS,
      metodos_pago: METODOS_PAGO,
      estados_material: ESTADOS_MATERIAL,
      tipos_donacion: TIPOS_DONACION,
      estados_donacion: ESTADOS_DONACION,
    };
  },

  async listarEstantes(): Promise<EstanteAlmacen[]> {
    const r = await pool.query(
      `SELECT id_estante, codigo, nombre, pasillo, nivel, tipo_permitido, capacidad_ref, activo
         FROM almacen_estante WHERE activo ORDER BY pasillo, codigo`
    );
    return r.rows;
  },

  async crearEstante(p: {
    codigo: string;
    nombre: string;
    pasillo: string;
    nivel: string;
    tipo_permitido: 'ALIMENTO' | 'MATERIAL' | 'TODOS';
    capacidad_ref: string | null;
  }): Promise<EstanteAlmacen> {
    const r = await pool.query(
      `INSERT INTO almacen_estante (codigo, nombre, pasillo, nivel, tipo_permitido, capacidad_ref)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id_estante, codigo, nombre, pasillo, nivel, tipo_permitido, capacidad_ref, activo`,
      [p.codigo, p.nombre, p.pasillo, p.nivel, p.tipo_permitido, p.capacidad_ref]
    );
    return r.rows[0];
  },

  async obtenerEstante(idEstante: number, client?: Db): Promise<EstanteAlmacen | null> {
    const r = await db(client).query(
      `SELECT id_estante, codigo, nombre, pasillo, nivel, tipo_permitido, capacidad_ref, activo
         FROM almacen_estante WHERE id_estante = $1 AND activo = TRUE`,
      [idEstante]
    );
    return r.rows[0] ?? null;
  },

  async actualizarUbicacionInventario(
    idInventario: number,
    idEstante: number | null,
    posicionDetalle: string | null,
    ubicacionTexto: string
  ) {
    const r = await pool.query(
      `UPDATE inventario
          SET id_estante = $2, posicion_detalle = $3, ubicacion = $4
        WHERE id_inventario = $1
        RETURNING id_inventario, id_estante, posicion_detalle, ubicacion`,
      [idInventario, idEstante, posicionDetalle, ubicacionTexto]
    );
    return r.rows[0] ?? null;
  },

  async asignarEstantePorRecepcion(
    client: Db,
    idRecepcion: number,
    idEstante: number | null,
    posicionDetalle: string | null,
    ubicacionTexto: string
  ): Promise<void> {
    await client.query(
      `UPDATE inventario
          SET id_estante = $2, posicion_detalle = $3, ubicacion = $4
        WHERE id_recepcion = $1`,
      [idRecepcion, idEstante, posicionDetalle, ubicacionTexto]
    );
  },

  async obtenerUsuario(
    id: number,
    client?: Db
  ): Promise<{ estado: string; nombre: string; apellido: string; correo: string } | null> {
    const r = await db(client).query(
      `SELECT estado, nombre, apellido, correo FROM usuario WHERE id_usuario = $1`,
      [id]
    );
    return r.rows[0] ?? null;
  },

  /** Obtiene (o crea si no existe) el usuario técnico del portal público sin login. */
  async obtenerOCrearUsuarioPortalPublico(client: Db): Promise<number> {
    const existente = await client.query(
      `SELECT id_usuario FROM usuario WHERE correo = 'portal.publico@donacionesbo.org' LIMIT 1`
    );
    if (existente.rowCount && existente.rows[0]) {
      return Number(existente.rows[0].id_usuario);
    }
    const ins = await client.query(
      `INSERT INTO usuario (nombre, apellido, correo, telefono, password, estado)
       VALUES ('Portal', 'Público Web', 'portal.publico@donacionesbo.org', NULL, 'NO_LOGIN_PUBLIC_PORTAL', 'Inactivo')
       RETURNING id_usuario`
    );
    return Number(ins.rows[0].id_usuario);
  },

  async obtenerDonante(id: number, client?: Db): Promise<DonanteBusqueda | null> {
    const r = await db(client).query(
      `SELECT u.id_usuario, u.nombre, u.apellido, u.correo, u.telefono, u.estado,
              dn.direccion, dn.ubi_latitud, dn.ubi_longitud
         FROM usuario u
         LEFT JOIN donante dn ON dn.id_usuario = u.id_usuario
        WHERE u.id_usuario = $1 AND u.estado <> 'Eliminado'`,
      [id]
    );
    if (!r.rows[0]) return null;
    const x = r.rows[0] as Fila;
    return {
      id_usuario: Number(x.id_usuario),
      nombre: String(x.nombre),
      apellido: String(x.apellido),
      correo: String(x.correo),
      telefono: (x.telefono as string | null) ?? null,
      estado: String(x.estado),
      direccion: (x.direccion as string | null) ?? null,
      ubi_latitud: num(x.ubi_latitud),
      ubi_longitud: num(x.ubi_longitud),
    };
  },

  async buscarDonantes(q: string): Promise<DonanteBusqueda[]> {
    const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
    const r = await pool.query(
      `SELECT u.id_usuario, u.nombre, u.apellido, u.correo, u.telefono, u.estado,
              dn.direccion, dn.ubi_latitud, dn.ubi_longitud
         FROM usuario u
         LEFT JOIN donante dn ON dn.id_usuario = u.id_usuario
        WHERE u.estado <> 'Eliminado'
          AND (u.correo ILIKE $1 OR u.nombre ILIKE $1 OR u.apellido ILIKE $1
               OR (u.nombre || ' ' || u.apellido) ILIKE $1 OR u.telefono = $2)
        ORDER BY (dn.id_usuario IS NOT NULL) DESC, u.nombre, u.apellido
        LIMIT 12`,
      [like, q]
    );
    return r.rows.map((x: Fila) => ({
      id_usuario: Number(x.id_usuario),
      nombre: String(x.nombre),
      apellido: String(x.apellido),
      correo: String(x.correo),
      telefono: (x.telefono as string | null) ?? null,
      estado: String(x.estado),
      direccion: (x.direccion as string | null) ?? null,
      ubi_latitud: num(x.ubi_latitud),
      ubi_longitud: num(x.ubi_longitud),
    }));
  },

  async asegurarPerfilDonante(
    client: Db,
    idUsuario: number,
    ubicacion?: { direccion?: string | null; lat?: number | null; lng?: number | null }
  ): Promise<void> {
    if (ubicacion && (ubicacion.direccion || ubicacion.lat !== null || ubicacion.lng !== null)) {
      await client.query(
        `INSERT INTO donante (id_usuario, direccion, ubi_latitud, ubi_longitud)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (id_usuario) DO UPDATE
           SET direccion = COALESCE(donante.direccion, EXCLUDED.direccion),
               ubi_latitud = COALESCE(donante.ubi_latitud, EXCLUDED.ubi_latitud),
               ubi_longitud = COALESCE(donante.ubi_longitud, EXCLUDED.ubi_longitud)`,
        [idUsuario, ubicacion.direccion ?? null, ubicacion.lat ?? null, ubicacion.lng ?? null]
      );
    } else {
      await client.query(
        `INSERT INTO donante (id_usuario) VALUES ($1) ON CONFLICT (id_usuario) DO NOTHING`,
        [idUsuario]
      );
    }
  },

  async crearDonanteRapido(
    client: Db,
    p: {
      nombre: string;
      apellido: string;
      correo: string;
      telefono: string | null;
      passwordHash: string;
      direccion: string | null;
      ubi_latitud: number | null;
      ubi_longitud: number | null;
    }
  ): Promise<DonanteBusqueda> {
    const existente = await client.query(
      `SELECT id_usuario, estado FROM usuario WHERE LOWER(correo) = LOWER($1) LIMIT 1`,
      [p.correo]
    );
    let idUsuario: number;
    if (existente.rowCount && existente.rows[0].estado !== 'Eliminado') {
      idUsuario = Number(existente.rows[0].id_usuario);
    } else {
      const ins = await client.query(
        `INSERT INTO usuario (nombre, apellido, correo, telefono, password, estado)
         VALUES ($1, $2, $3, $4, $5, 'Activo')
         RETURNING id_usuario`,
        [p.nombre, p.apellido, p.correo, p.telefono, p.passwordHash]
      );
      idUsuario = Number(ins.rows[0].id_usuario);
    }
    await this.asegurarPerfilDonante(client, idUsuario, {
      direccion: p.direccion,
      lat: p.ubi_latitud,
      lng: p.ubi_longitud,
    });
    const don = await this.obtenerDonante(idUsuario, client);
    return don!;
  },

  async listarVoluntariosRecojo(): Promise<VoluntarioRecojo[]> {
    const r = await pool.query(
      `SELECT u.id_usuario, u.nombre, u.apellido, u.correo, u.telefono, v.disponibilidad
         FROM voluntario v
         JOIN usuario u ON u.id_usuario = v.id_usuario
        WHERE u.estado = 'Activo' AND v.estado = 'Aprobado'
        ORDER BY u.nombre, u.apellido`
    );
    return r.rows;
  },

  async existeAdministrador(id: number, client?: Db): Promise<boolean> {
    const r = await db(client).query(`SELECT 1 FROM administrador WHERE id_usuario = $1`, [id]);
    return r.rowCount === 1;
  },

  async existeVoluntario(id: number, client?: Db): Promise<boolean> {
    const r = await db(client).query(`SELECT 1 FROM voluntario WHERE id_usuario = $1`, [id]);
    return r.rowCount === 1;
  },

  async obtenerBeneficiario(
    id: number,
    client?: Db
  ): Promise<{
    id_usuario: number;
    nombre: string;
    apellido: string;
    correo: string;
    estado_cuenta: string;
    estado_beneficiario: string;
  } | null> {
    const r = await db(client).query(
      `SELECT u.id_usuario, u.nombre, u.apellido, u.correo, u.estado AS estado_cuenta,
              b.estado AS estado_beneficiario
         FROM beneficiario b JOIN usuario u ON u.id_usuario = b.id_usuario
        WHERE b.id_usuario = $1`,
      [id]
    );
    return r.rows[0] ?? null;
  },

  async beneficiariosAsignables(): Promise<BeneficiarioAsignable[]> {
    const r = await pool.query(
      `SELECT u.id_usuario, u.nombre, u.apellido, b.tipo_beneficiario, b.necesidad
         FROM beneficiario b JOIN usuario u ON u.id_usuario = b.id_usuario
        WHERE b.estado = 'Verificado' AND u.estado = 'Activo'
        ORDER BY u.nombre, u.apellido`
    );
    return r.rows;
  },

  async correosAdministradores(): Promise<string[]> {
    const r = await pool.query(
      `SELECT u.correo FROM administrador a JOIN usuario u ON u.id_usuario = a.id_usuario
        WHERE u.estado = 'Activo'`
    );
    return r.rows.map((x: { correo: string }) => x.correo);
  },

  async obtenerMonedaEconomica(client: Db, idDonacion: number): Promise<string | null> {
    const r = await client.query(
      `SELECT TRIM(moneda_codigo) AS moneda FROM detalle_economico WHERE id_donacion = $1`,
      [idDonacion]
    );
    return r.rows[0]?.moneda ? String(r.rows[0].moneda) : null;
  },

  async obtenerFondoEconomico(): Promise<FondoEconomicoResumen> {
    const [ingresosRes, benefRes, pasajesRes, movsRes] = await Promise.all([
      pool.query(`
        SELECT TRIM(de.moneda_codigo) AS moneda,
               COALESCE(SUM(d.cantidad), 0) AS total_donado,
               COALESCE(SUM(d.cantidad_recibida), 0) AS total_recibido,
               COUNT(d.id_donacion)::int AS cantidad_donaciones
          FROM donacion d
          JOIN detalle_economico de ON de.id_donacion = d.id_donacion
         WHERE d.tipo_donacion = 'ECONOMICO'
           AND d.estado <> 'ANULADA'
         GROUP BY TRIM(de.moneda_codigo)
         ORDER BY TRIM(de.moneda_codigo) ASC
      `),
      pool.query(`
        SELECT TRIM(de.moneda_codigo) AS moneda,
               COALESCE(SUM(a.cantidad), 0) AS descontado_beneficiarios,
               COUNT(a.id_asignacion)::int AS cantidad_beneficiarios
          FROM asignacion_donacion a
          JOIN donacion d ON d.id_donacion = a.donacion_id
          JOIN detalle_economico de ON de.id_donacion = d.id_donacion
         WHERE a.estado = 'ACTIVA'
           AND d.tipo_donacion = 'ECONOMICO'
           AND d.estado <> 'ANULADA'
         GROUP BY TRIM(de.moneda_codigo)
      `),
      pool.query(`
        SELECT COALESCE(SUM(g.monto_bob), 0) AS descontado_pasajes,
               COUNT(g.id_gasto)::int AS cantidad_pasajes
          FROM donacion_gasto_recojo g
          JOIN donacion d ON d.id_donacion = g.id_donacion
         WHERE d.estado <> 'ANULADA'
      `),
      pool.query(`
        SELECT id_movimiento, tipo, ${TS('fecha_ord')} AS fecha,
               donacion_id, donacion_codigo, moneda, monto, concepto, actor_nombre, referencia
          FROM (
            SELECT ('ING-' || r.id_recepcion::text) AS id_movimiento,
                   'INGRESO'::text AS tipo,
                   r.fecha_recepcion AS fecha_ord,
                   d.id_donacion AS donacion_id,
                   d.codigo AS donacion_codigo,
                   TRIM(de.moneda_codigo) AS moneda,
                   r.cantidad_aceptada AS monto,
                   COALESCE(
                     NULLIF(TRIM(ca.nombre), ''),
                     'Fondo general de la asociación'
                   ) || COALESCE(' · ' || NULLIF(TRIM(r.metodo_pago), ''), '') AS concepto,
                   CASE
                     WHEN d.es_anonima THEN 'Donante Anónimo'
                     ELSE (ud.nombre || ' ' || ud.apellido)
                   END AS actor_nombre,
                   COALESCE(r.referencia, de.referencia_pago) AS referencia
              FROM donacion_recepciones r
              JOIN donacion d ON d.id_donacion = r.donacion_id
              JOIN detalle_economico de ON de.id_donacion = d.id_donacion
              LEFT JOIN usuario ud ON ud.id_usuario = d.donante_usuario_id
              LEFT JOIN campana ca ON ca.id_campana = d.campana_id
             WHERE r.tipo_recepcion = 'DINERO'
               AND r.cantidad_aceptada > 0
               AND r.estado <> 'RECHAZADA'
               AND d.estado <> 'ANULADA'

            UNION ALL

            SELECT ('PAS-' || g.id_gasto::text) AS id_movimiento,
                   'EGRESO_PASAJE'::text AS tipo,
                   g.fecha_gasto AS fecha_ord,
                   d.id_donacion AS donacion_id,
                   d.codigo AS donacion_codigo,
                   'BOB'::text AS moneda,
                   g.monto_bob AS monto,
                   g.descripcion AS concepto,
                   COALESCE(uv.nombre || ' ' || uv.apellido, 'Voluntario de recojo') AS actor_nombre,
                   NULL::text AS referencia
              FROM donacion_gasto_recojo g
              JOIN donacion d ON d.id_donacion = g.id_donacion
              LEFT JOIN usuario uv ON uv.id_usuario = g.voluntario_usuario_id
             WHERE d.estado <> 'ANULADA'

            UNION ALL

            SELECT ('BEN-' || a.id_asignacion::text) AS id_movimiento,
                   'EGRESO_BENEFICIARIO'::text AS tipo,
                   a.fecha_asignacion AS fecha_ord,
                   d.id_donacion AS donacion_id,
                   d.codigo AS donacion_codigo,
                   TRIM(de.moneda_codigo) AS moneda,
                   a.cantidad AS monto,
                   COALESCE(
                     NULLIF(TRIM(a.observaciones), ''),
                     'Asignación económica a beneficiario'
                   ) AS concepto,
                   (ub.nombre || ' ' || ub.apellido) AS actor_nombre,
                   CASE WHEN a.solicitud_ayuda_id IS NOT NULL THEN 'SOL-' || a.solicitud_ayuda_id::text ELSE NULL END AS referencia
              FROM asignacion_donacion a
              JOIN donacion d ON d.id_donacion = a.donacion_id
              JOIN detalle_economico de ON de.id_donacion = d.id_donacion
              JOIN usuario ub ON ub.id_usuario = a.beneficiario_usuario_id
             WHERE a.estado = 'ACTIVA'
               AND d.tipo_donacion = 'ECONOMICO'
               AND d.estado <> 'ANULADA'
          ) mov
         ORDER BY fecha_ord DESC, id_movimiento DESC
         LIMIT 100
      `),
    ]);

    const mapaMonedas = new Map<string, FondoMonedaResumen>();
    const asegurar = (moneda: string): FondoMonedaResumen => {
      if (!mapaMonedas.has(moneda)) {
        mapaMonedas.set(moneda, {
          moneda,
          total_donado: 0,
          total_recibido: 0,
          pendiente_confirmar: 0,
          descontado_pasajes: 0,
          descontado_beneficiarios: 0,
          saldo_disponible: 0,
          cantidad_donaciones: 0,
          cantidad_pasajes: 0,
          cantidad_beneficiarios: 0,
        });
      }
      return mapaMonedas.get(moneda)!;
    };

    // Siempre incluir BOB como moneda principal de caja
    asegurar('BOB');

    for (const row of ingresosRes.rows) {
      const m = asegurar(String(row.moneda));
      m.total_donado = numReq(row.total_donado);
      m.total_recibido = numReq(row.total_recibido);
      m.pendiente_confirmar = Math.max(0, Math.round((m.total_donado - m.total_recibido) * 100) / 100);
      m.cantidad_donaciones = Number(row.cantidad_donaciones || 0);
    }

    for (const row of benefRes.rows) {
      const m = asegurar(String(row.moneda));
      m.descontado_beneficiarios = numReq(row.descontado_beneficiarios);
      m.cantidad_beneficiarios = Number(row.cantidad_beneficiarios || 0);
    }

    const bob = asegurar('BOB');
    bob.descontado_pasajes = numReq(pasajesRes.rows[0]?.descontado_pasajes);
    bob.cantidad_pasajes = Number(pasajesRes.rows[0]?.cantidad_pasajes || 0);

    const resumen_monedas = [...mapaMonedas.values()]
      .map((m) => ({
        ...m,
        saldo_disponible: Math.round((m.total_recibido - m.descontado_pasajes - m.descontado_beneficiarios) * 100) / 100,
      }))
      .sort((a, b) => (a.moneda === 'BOB' ? -1 : b.moneda === 'BOB' ? 1 : a.moneda.localeCompare(b.moneda)));

    const movimientos: FondoMovimientoItem[] = movsRes.rows.map((x: Fila) => ({
      id_movimiento: String(x.id_movimiento),
      tipo: x.tipo as FondoMovimientoItem['tipo'],
      fecha: String(x.fecha),
      donacion_id: Number(x.donacion_id),
      donacion_codigo: String(x.donacion_codigo),
      moneda: String(x.moneda),
      monto: numReq(x.monto),
      concepto: String(x.concepto),
      actor_nombre: (x.actor_nombre as string | null) ?? null,
      referencia: (x.referencia as string | null) ?? null,
    }));

    return {
      resumen_monedas,
      movimientos,
      actualizado_en: new Date().toISOString(),
    };
  },

  async saldoEconomicoDisponibleBOB(client?: Db): Promise<number> {
    const r = await db(client).query(`
      SELECT
        COALESCE((
          SELECT SUM(d.cantidad_recibida)
            FROM donacion d
            JOIN detalle_economico de ON de.id_donacion = d.id_donacion
           WHERE d.tipo_donacion = 'ECONOMICO'
             AND d.estado <> 'ANULADA'
             AND TRIM(de.moneda_codigo) = 'BOB'
        ), 0)
        - COALESCE((
          SELECT SUM(a.cantidad)
            FROM asignacion_donacion a
            JOIN donacion d ON d.id_donacion = a.donacion_id
            JOIN detalle_economico de ON de.id_donacion = d.id_donacion
           WHERE a.estado = 'ACTIVA'
             AND d.tipo_donacion = 'ECONOMICO'
             AND TRIM(de.moneda_codigo) = 'BOB'
        ), 0)
        - COALESCE((
          SELECT SUM(g.monto_bob)
            FROM donacion_gasto_recojo g
            JOIN donacion dg ON dg.id_donacion = g.id_donacion
           WHERE dg.estado <> 'ANULADA'
        ), 0) AS disponible
    `);
    return numReq(r.rows[0]?.disponible);
  },

  async insertarRecojo(client: Db, idDonacion: number, r: RecojoInputNormalizado): Promise<number> {
    const marcarFecha = r.estado_recojo === 'RECOGIDA' || r.estado_recojo === 'ENTREGADA_ALMACEN';
    const res = await client.query(
      `INSERT INTO donacion_recojo (
         id_donacion, voluntario_usuario_id, direccion_recojo, fecha_programada, hora_inicio, hora_fin, latitud, longitud,
         descripcion_carga, tamano_carga, tipo_transporte, costo_transporte_bob,
         financiado_por, estado_recojo, fecha_recojo, observaciones
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,${marcarFecha ? AHORA : 'NULL'},$15)
       RETURNING id_recojo`,
      [
        idDonacion,
        r.voluntario_usuario_id,
        r.direccion_recojo,
        r.fecha_programada,
        r.hora_inicio,
        r.hora_fin,
        r.latitud,
        r.longitud,
        r.descripcion_carga,
        r.tamano_carga,
        r.tipo_transporte,
        r.costo_transporte_bob,
        r.financiado_por,
        r.estado_recojo,
        r.observaciones,
      ]
    );
    return Number(res.rows[0].id_recojo);
  },

  async insertarGastoRecojo(
    client: Db,
    p: { id_recojo: number; id_donacion: number; voluntario_usuario_id: number | null; monto_bob: number; descripcion: string; usuario_id: number }
  ): Promise<number> {
    const res = await client.query(
      `INSERT INTO donacion_gasto_recojo
         (id_recojo, id_donacion, voluntario_usuario_id, monto_bob, descripcion, registrado_por_usuario_id)
       VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING id_gasto`,
      [p.id_recojo, p.id_donacion, p.voluntario_usuario_id, p.monto_bob, p.descripcion, p.usuario_id]
    );
    return Number(res.rows[0].id_gasto);
  },

  async obtenerRecojoPorDonacion(idDonacion: number, client?: Db, actorUsuarioId?: number): Promise<RecojoDetalle | null> {
    const r = await db(client).query(
      `SELECT rec.id_recojo, rec.id_donacion, d.codigo AS donacion_codigo,
              rec.voluntario_usuario_id,
              (uv.nombre || ' ' || uv.apellido) AS voluntario_nombre,
              rec.direccion_recojo, rec.fecha_programada, rec.hora_inicio, rec.hora_fin, rec.latitud, rec.longitud,
              rec.descripcion_carga, rec.tamano_carga, rec.tipo_transporte,
              rec.costo_transporte_bob, rec.financiado_por, rec.estado_recojo,
              ${TS('rec.fecha_recojo')} AS fecha_recojo, rec.observaciones,
              CASE WHEN d.es_anonima THEN 'Donante Anónimo' ELSE (ud.nombre || ' ' || ud.apellido) END AS donante_nombre,
              ca.nombre AS campana_nombre, d.tipo_donacion,
              COALESCE(act.max_voluntarios, 1) AS voluntarios_requeridos,
              COALESCE(act.inscritos, 0) AS voluntarios_inscritos,
              act.mi_estado AS mi_participacion_estado
         FROM donacion_recojo rec
         JOIN donacion d ON d.id_donacion = rec.id_donacion
         LEFT JOIN usuario uv ON uv.id_usuario = rec.voluntario_usuario_id
         LEFT JOIN usuario ud ON ud.id_usuario = d.donante_usuario_id
         LEFT JOIN campana ca ON ca.id_campana = d.campana_id
         LEFT JOIN LATERAL (
           SELECT a.max_voluntarios,
                  COUNT(p.id_participacion) FILTER (
                    WHERE p.estado IN ('Inscrito', 'Confirmado', 'Asistio')
                  )::int AS inscritos,
                  MAX(CASE WHEN p.id_voluntario = $2 THEN p.estado END) AS mi_estado
             FROM actividad a
             LEFT JOIN participa p ON p.id_actividad = a.id_actividad
            WHERE a.id_donacion = d.id_donacion AND a.es_recoleccion
            GROUP BY a.id_actividad
            LIMIT 1
         ) act ON TRUE
        WHERE rec.id_donacion = $1`,
      [idDonacion, actorUsuarioId ?? -1]
    );
    return r.rows[0] ? mapearRecojo(r.rows[0] as Fila) : null;
  },

  async existeRecepcionPorDonacion(donacionId: number, client?: Db): Promise<boolean> {
    const dbClient = client ?? pool;
    const r = await dbClient.query(`SELECT 1 FROM donacion_recepciones WHERE donacion_id = $1 LIMIT 1`, [donacionId]);
    return (r.rowCount ?? 0) > 0;
  },

  async existeGastoPorRecojo(client: Db, idRecojo: number): Promise<boolean> {
    const r = await client.query(`SELECT 1 FROM donacion_gasto_recojo WHERE id_recojo = $1`, [idRecojo]);
    return r.rowCount === 1;
  },

  async obtenerMontoGastoPorRecojo(client: Db, idRecojo: number): Promise<number> {
    const r = await client.query(`SELECT monto_bob FROM donacion_gasto_recojo WHERE id_recojo = $1`, [idRecojo]);
    return r.rows[0] ? Number(r.rows[0].monto_bob) : 0;
  },

  async actualizarGastoRecojo(
    client: Db,
    p: { id_recojo: number; voluntario_usuario_id: number | null; monto_bob: number; descripcion: string }
  ): Promise<void> {
    await client.query(
      `UPDATE donacion_gasto_recojo
          SET monto_bob = $2,
              descripcion = $3,
              voluntario_usuario_id = COALESCE($4, voluntario_usuario_id)
        WHERE id_recojo = $1`,
      [p.id_recojo, p.monto_bob, p.descripcion, p.voluntario_usuario_id]
    );
  },

  async eliminarGastoRecojo(client: Db, idRecojo: number): Promise<void> {
    await client.query(`DELETE FROM donacion_gasto_recojo WHERE id_recojo = $1`, [idRecojo]);
  },

  async esVoluntarioConfirmadoEnRecojo(client: Db, idDonacion: number, idVoluntario: number): Promise<boolean> {
    const r = await client.query(
      `SELECT 1
         FROM actividad a
         JOIN participa p ON p.id_actividad = a.id_actividad
        WHERE a.id_donacion = $1
          AND a.es_recoleccion = TRUE
          AND p.id_voluntario = $2
          AND p.estado IN ('Inscrito', 'Confirmado', 'Asistio')
        LIMIT 1`,
      [idDonacion, idVoluntario]
    );
    return (r.rowCount ?? 0) > 0;
  },

  async marcarAsistenciaRecojoCompletado(client: Db, idDonacion: number, marcadoPorId: number): Promise<void> {
    await client.query(
      `UPDATE participa p
          SET estado = 'Asistio',
              asistio = TRUE,
              justificada = FALSE,
              fecha_asistencia = COALESCE(p.fecha_asistencia, ${AHORA}),
              marcado_por_usuario_id = COALESCE(p.marcado_por_usuario_id, $2)
         FROM actividad a
        WHERE p.id_actividad = a.id_actividad
          AND a.id_donacion = $1
          AND a.es_recoleccion = TRUE
          AND p.estado IN ('Inscrito', 'Confirmado')`,
      [idDonacion, marcadoPorId]
    );
  },

  async inscribirVoluntarioRecojo(client: Db, idDonacion: number, idVoluntario: number): Promise<boolean> {
    const r = await client.query(
      `INSERT INTO participa (id_voluntario, id_actividad, estado, observaciones)
       SELECT $2, a.id_actividad, 'Confirmado', 'Inscripción directa a actividad de recojo'
         FROM actividad a
        WHERE a.id_donacion = $1 AND a.es_recoleccion AND a.estado NOT IN ('Cancelada', 'Finalizada')
       ON CONFLICT (id_voluntario, id_actividad)
       DO UPDATE SET estado = 'Confirmado',
                     fecha_inscripcion = CASE
                       WHEN participa.estado IN ('Cancelado', 'Rechazado')
                       THEN (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz')
                       ELSE participa.fecha_inscripcion
                     END
       RETURNING id_participacion`,
      [idDonacion, idVoluntario]
    );
    return (r.rowCount ?? 0) > 0;
  },

  async contarVoluntariosRecojo(
    client: Db,
    idDonacion: number
  ): Promise<{ requeridos: number; inscritos: number } | null> {
    const r = await client.query(
      `SELECT a.max_voluntarios AS requeridos,
              COUNT(p.id_participacion) FILTER (
                WHERE p.estado IN ('Inscrito', 'Confirmado', 'Asistio')
              )::int AS inscritos
         FROM actividad a
         LEFT JOIN participa p ON p.id_actividad = a.id_actividad
        WHERE a.id_donacion = $1 AND a.es_recoleccion
        GROUP BY a.id_actividad`,
      [idDonacion]
    );
    return r.rows[0]
      ? { requeridos: Number(r.rows[0].requeridos), inscritos: Number(r.rows[0].inscritos) }
      : null;
  },

  async actualizarRecojoEstado(
    client: Db,
    idDonacion: number,
    p: {
      estado_recojo: EstadoRecojo;
      voluntario_usuario_id?: number | null;
      tipo_transporte?: string | null;
      costo_transporte_bob?: number | null;
      financiado_por?: string | null;
      observaciones?: string | null;
    }
  ): Promise<RecojoDetalle | null> {
    const marcarFecha = p.estado_recojo === 'RECOGIDA' || p.estado_recojo === 'ENTREGADA_ALMACEN';
    await client.query(
      `UPDATE donacion_recojo
          SET estado_recojo = $2,
              voluntario_usuario_id = COALESCE($3, voluntario_usuario_id),
              tipo_transporte = COALESCE($4, tipo_transporte),
              costo_transporte_bob = COALESCE($5, costo_transporte_bob),
              financiado_por = COALESCE($6, financiado_por),
              observaciones = COALESCE($7, observaciones),
              fecha_recojo = ${marcarFecha ? `COALESCE(fecha_recojo, ${AHORA})` : 'fecha_recojo'}
        WHERE id_donacion = $1`,
      [
        idDonacion,
        p.estado_recojo,
        p.voluntario_usuario_id ?? null,
        p.tipo_transporte ?? null,
        p.costo_transporte_bob ?? null,
        p.financiado_por ?? null,
        p.observaciones ?? null,
      ]
    );
    return this.obtenerRecojoPorDonacion(idDonacion, client);
  },

  async listarRecojosMapa(actor: ActorDonacion): Promise<RecojoDetalle[]> {
    const roles = actor.roles?.length ? actor.roles : [actor.rol];
    const esAdmin = roles.includes('Administrador');
    const params: unknown[] = [actor.id_usuario];
    let filtro = `WHERE d.estado <> 'ANULADA'`;
    if (!esAdmin) {
      filtro += ` AND (
        rec.voluntario_usuario_id = $1
        OR rec.voluntario_usuario_id IS NULL
        OR d.voluntario_usuario_id = $1
        OR d.registrado_por_usuario_id = $1
        OR act.mi_estado IN ('Pendiente', 'Inscrito', 'Confirmado', 'Asistio')
        OR (rec.estado_recojo = 'PENDIENTE' AND COALESCE(act.inscritos, 0) < COALESCE(act.max_voluntarios, 1))
      )`;
    }
    const r = await pool.query(
      `SELECT rec.id_recojo, rec.id_donacion, d.codigo AS donacion_codigo,
              rec.voluntario_usuario_id,
              (uv.nombre || ' ' || uv.apellido) AS voluntario_nombre,
              rec.direccion_recojo, rec.fecha_programada, rec.hora_inicio, rec.hora_fin, rec.latitud, rec.longitud,
              rec.descripcion_carga, rec.tamano_carga, rec.tipo_transporte,
              rec.costo_transporte_bob, rec.financiado_por, rec.estado_recojo,
              ${TS('rec.fecha_recojo')} AS fecha_recojo, rec.observaciones,
              CASE WHEN d.es_anonima THEN 'Donante Anónimo' ELSE (ud.nombre || ' ' || ud.apellido) END AS donante_nombre,
              ca.nombre AS campana_nombre, d.tipo_donacion,
              COALESCE(act.max_voluntarios, 1) AS voluntarios_requeridos,
              COALESCE(act.inscritos, 0) AS voluntarios_inscritos,
              act.mi_estado AS mi_participacion_estado
         FROM donacion_recojo rec
         JOIN donacion d ON d.id_donacion = rec.id_donacion
         LEFT JOIN usuario uv ON uv.id_usuario = rec.voluntario_usuario_id
         LEFT JOIN usuario ud ON ud.id_usuario = d.donante_usuario_id
         LEFT JOIN campana ca ON ca.id_campana = d.campana_id
         LEFT JOIN LATERAL (
           SELECT a.max_voluntarios,
                  COUNT(p.id_participacion) FILTER (
                    WHERE p.estado IN ('Inscrito', 'Confirmado', 'Asistio')
                  )::int AS inscritos,
                  MAX(CASE WHEN p.id_voluntario = $1 THEN p.estado END) AS mi_estado
             FROM actividad a
             LEFT JOIN participa p ON p.id_actividad = a.id_actividad
            WHERE a.id_donacion = d.id_donacion AND a.es_recoleccion
            GROUP BY a.id_actividad
            LIMIT 1
         ) act ON TRUE
         ${filtro}
        ORDER BY rec.id_recojo DESC
        LIMIT 200`,
      params
    );
    return r.rows.map((x: Fila) => mapearRecojo(x));
  },

  async listarGastosRecojo(desde?: string, hasta?: string): Promise<GastoRecojoItem[]> {
    const params: unknown[] = [];
    const cond: string[] = [];
    if (desde) { params.push(desde); cond.push(`g.fecha_gasto >= $${params.length}::date`); }
    if (hasta) { params.push(hasta); cond.push(`g.fecha_gasto < ($${params.length}::date + INTERVAL '1 day')`); }
    const where = cond.length ? `WHERE ${cond.join(' AND ')}` : '';
    const r = await pool.query(
      `SELECT g.id_gasto, g.id_recojo, g.id_donacion, d.codigo AS donacion_codigo,
              g.voluntario_usuario_id,
              (uv.nombre || ' ' || uv.apellido) AS voluntario_nombre,
              g.monto_bob, g.descripcion, ${TS('g.fecha_gasto')} AS fecha_gasto
         FROM donacion_gasto_recojo g
         JOIN donacion d ON d.id_donacion = g.id_donacion
         LEFT JOIN usuario uv ON uv.id_usuario = g.voluntario_usuario_id
         ${where}
        ORDER BY g.fecha_gasto DESC, g.id_gasto DESC
        LIMIT 500`,
      params
    );
    return r.rows.map((x: Fila) => ({
      id_gasto: Number(x.id_gasto),
      id_recojo: Number(x.id_recojo),
      id_donacion: Number(x.id_donacion),
      donacion_codigo: String(x.donacion_codigo),
      voluntario_usuario_id: num(x.voluntario_usuario_id),
      voluntario_nombre: (x.voluntario_nombre as string | null) ?? null,
      monto_bob: numReq(x.monto_bob),
      descripcion: String(x.descripcion),
      fecha_gasto: String(x.fecha_gasto),
    }));
  },

  async listar(
    actor: ActorDonacion,
    filtros: FiltrosDonacion,
    opciones: { maxFilas?: number } = {}
  ): Promise<Paginado<DonacionListaItem>> {
    const { where, params } = construirWhere(actor, filtros);
    const limit = opciones.maxFilas ?? filtros.limit ?? 10;
    const page = opciones.maxFilas ? 1 : filtros.page ?? 1;
    params.push(limit, (page - 1) * limit);

    const r = await pool.query(
      `SELECT ${COLS_LISTA}, COUNT(*) OVER() AS total_filas
         ${FROM_BASE}
         ${where}
        ORDER BY d.fecha_donacion DESC, d.id_donacion DESC
        LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );
    return {
      items: r.rows.map(mapearLista),
      total: r.rows.length ? Number(r.rows[0].total_filas) : 0,
      page,
      limit,
    };
  },

  async obtenerDetalle(actor: ActorDonacion, id: number): Promise<DonacionDetalle | null> {
    const alcance = condicionAlcance(actor);
    const r = await pool.query(
      `SELECT ${COLS_DETALLE}
         ${FROM_DETALLE}
        WHERE d.id_donacion = $2 ${alcance ? `AND ${alcance}` : ''}`,
      [actor.id_usuario, id]
    );
    if (r.rowCount === 0) return null;
    const f = r.rows[0] as Fila;
    const roles = actor.roles?.length ? actor.roles : [actor.rol];
    const soloBenef = roles.includes('Beneficiario') && !roles.includes('Administrador') && !roles.includes('Voluntario') && Number(f.donante_usuario_id) !== actor.id_usuario;

    const [asig, comp, recojo] = await Promise.all([
      this.asignacionesDeDonacion(id, soloBenef ? actor.id_usuario : undefined),
      this.comprobanteDeDonacion(id),
      this.obtenerRecojoPorDonacion(id, undefined, actor.id_usuario),
    ]);

    return {
      ...mapearLista(f),
      registrado_por_usuario_id: num(f.registrado_por_usuario_id),
      registrado_por_nombre: (f.registrado_por_nombre as string | null) ?? null,
      voluntario_nombre: (f.voluntario_nombre_det as string | null) ?? null,
      motivo_anulacion: (f.motivo_anulacion as string | null) ?? null,
      fecha_anulacion: (f.fecha_anulacion as string | null) ?? null,
      categoria_id: num(f.categoria_id),
      nombre_item: (f.nombre_item as string | null) ?? null,
      unidad_medida_id: num(f.unidad_medida_id),
      unidad_nombre: (f.unidad_nombre as string | null) ?? null,
      fecha_vencimiento: (f.fecha_vencimiento as string | null) ?? null,
      estado_material: (f.estado_material as DonacionDetalle['estado_material']) ?? null,
      monto: num(f.monto),
      moneda_codigo: ((f.moneda_codigo as string | null)?.trim() as DonacionDetalle['moneda_codigo']) ?? null,
      metodo_pago: (f.metodo_pago as DonacionDetalle['metodo_pago']) ?? null,
      referencia_pago: (f.referencia_pago as string | null) ?? null,
      recojo,
      asignaciones: asig,
      comprobante: comp,
    };
  },

  async asignacionesDeDonacion(donacionId: number, soloBeneficiarioId?: number): Promise<AsignacionItem[]> {
    const params: unknown[] = [donacionId];
    let extra = '';
    if (soloBeneficiarioId) {
      params.push(soloBeneficiarioId);
      extra = "AND a.beneficiario_usuario_id = $2 AND a.estado = 'ACTIVA'";
    }
    const r = await pool.query(
      `${SELECT_ASIGNACION} WHERE a.donacion_id = $1 ${extra}
        ORDER BY a.fecha_asignacion DESC, a.id_asignacion DESC`,
      params
    );
    return r.rows.map(mapearAsignacion);
  },

  async comprobanteDeDonacion(donacionId: number): Promise<ComprobanteItem | null> {
    const r = await pool.query(
      `SELECT id_comprobante, numero_comprobante, tipo, ${TS('fecha_emision')} AS fecha_emision, estado
         FROM comprobante_donacion WHERE donacion_id = $1 ORDER BY id_comprobante DESC LIMIT 1`,
      [donacionId]
    );
    return r.rows[0] ?? null;
  },

  async auditoria(donacionId: number): Promise<AuditoriaItem[]> {
    const r = await pool.query(
      `SELECT x.id_auditoria, x.entidad_tipo, x.entidad_id, x.usuario_id,
              (u.nombre || ' ' || u.apellido) AS usuario_nombre, x.accion,
              x.datos_anteriores, x.datos_nuevos, x.motivo, ${TS('x.fecha_hora')} AS fecha_hora
         FROM auditoria_donacion x JOIN usuario u ON u.id_usuario = x.usuario_id
        WHERE x.donacion_id = $1
        ORDER BY x.fecha_hora DESC, x.id_auditoria DESC`,
      [donacionId]
    );
    return r.rows.map((x: Fila) => ({
      ...(x as unknown as AuditoriaItem),
      id_auditoria: Number(x.id_auditoria),
    }));
  },

  async existeDonacion(id: number): Promise<boolean> {
    const r = await pool.query(`SELECT 1 FROM donacion WHERE id_donacion = $1`, [id]);
    return r.rowCount === 1;
  },

  async listarAsignaciones(f: FiltrosAsignacion): Promise<Paginado<AsignacionItem>> {
    const params: unknown[] = [];
    const cond: string[] = [];
    const add = (v: unknown): string => {
      params.push(v);
      return `$${params.length}`;
    };
    if (f.estado) cond.push(`a.estado = ${add(f.estado)}`);
    if (f.q) {
      const p = add(`%${f.q.replace(/[\\%_]/g, '\\$&')}%`);
      cond.push(`(d.codigo ILIKE ${p} OR (ub.nombre || ' ' || ub.apellido) ILIKE ${p})`);
    }
    const limit = f.limit ?? 10;
    const page = f.page ?? 1;
    params.push(limit, (page - 1) * limit);

    const r = await pool.query(
      `${SELECT_ASIGNACION.replace('FROM asignacion_donacion a', ', COUNT(*) OVER() AS total_filas FROM asignacion_donacion a')}
        ${cond.length ? `WHERE ${cond.join(' AND ')}` : ''}
        ORDER BY a.fecha_asignacion DESC, a.id_asignacion DESC
        LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );
    return {
      items: r.rows.map(mapearAsignacion),
      total: r.rows.length ? Number(r.rows[0].total_filas) : 0,
      page,
      limit,
    };
  },

  async bloquearDonacion(
    client: Db,
    id: number
  ): Promise<{
    id_donacion: number;
    codigo: string;
    estado: EstadoDonacion;
    cantidad: number;
    cantidad_recibida: number;
    version: number;
    tipo_donacion: TipoDonacion;
    donante_usuario_id: number | null;
    es_anonima: boolean;
    campana_id: number | null;
  } | null> {
    const r = await client.query(
      `SELECT id_donacion, codigo, estado, cantidad, cantidad_recibida, version,
              tipo_donacion, donante_usuario_id, es_anonima, campana_id
         FROM donacion WHERE id_donacion = $1 FOR UPDATE`,
      [id]
    );
    if (r.rowCount === 0) return null;
    const f = r.rows[0] as Fila;
    return {
      id_donacion: Number(f.id_donacion),
      codigo: String(f.codigo),
      estado: f.estado as EstadoDonacion,
      cantidad: numReq(f.cantidad),
      cantidad_recibida: numReq(f.cantidad_recibida),
      version: Number(f.version),
      tipo_donacion: f.tipo_donacion as TipoDonacion,
      donante_usuario_id: num(f.donante_usuario_id),
      es_anonima: Boolean(f.es_anonima),
      campana_id: num(f.campana_id),
    };
  },

  async insertarRecepcion(
    client: Db,
    p: { donacion_id: number; tipo_recepcion: 'DINERO' | 'BIEN'; cantidad_declarada: number; cantidad_aceptada: number; metodo_pago: string | null; referencia: string | null; usuario_id: number; estado: 'ACEPTADA' | 'PARCIAL' | 'RECHAZADA'; observaciones: string | null; motivo_rechazo: string | null }
  ): Promise<number> {
    const r = await client.query(
      `INSERT INTO donacion_recepciones
        (donacion_id, tipo_recepcion, cantidad_declarada, cantidad_aceptada, metodo_pago, referencia, recibido_por_usuario_id, estado, observaciones, motivo_rechazo)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id_recepcion`,
      [p.donacion_id, p.tipo_recepcion, p.cantidad_declarada, p.cantidad_aceptada, p.metodo_pago, p.referencia, p.usuario_id, p.estado, p.observaciones, p.motivo_rechazo]
    );
    return Number(r.rows[0].id_recepcion);
  },

  async incrementarCantidadRecibida(client: Db, donacionId: number, cantidad: number): Promise<void> {
    await client.query(
      `UPDATE donacion SET cantidad_recibida = cantidad_recibida + $2, version = version + 1, fecha_actualizacion = ${AHORA} WHERE id_donacion = $1`,
      [donacionId, cantidad]
    );
  },

  async sumaAsignadaActiva(client: Db, donacionId: number): Promise<number> {
    const r = await client.query(
      `SELECT COALESCE(SUM(cantidad), 0) AS total
         FROM asignacion_donacion WHERE donacion_id = $1 AND estado = 'ACTIVA'`,
      [donacionId]
    );
    return numReq(r.rows[0].total);
  },

  async fechaVencimiento(client: Db, donacionId: number): Promise<string | null> {
    const r = await client.query(
      `SELECT to_char(fecha_vencimiento, 'YYYY-MM-DD') AS v FROM detalle_alimento WHERE id_donacion = $1`,
      [donacionId]
    );
    return r.rows[0]?.v ?? null;
  },

  async permiteDecimales(client: Db, donacionId: number): Promise<boolean> {
    const r = await client.query(
      `SELECT COALESCE(um.permite_decimales, TRUE) AS ok
         FROM donacion d
         LEFT JOIN detalle_alimento da ON da.id_donacion = d.id_donacion
         LEFT JOIN detalle_material dm ON dm.id_donacion = d.id_donacion
         LEFT JOIN unidad_medida um ON um.id_unidad = COALESCE(da.unidad_medida_id, dm.unidad_medida_id)
        WHERE d.id_donacion = $1`,
      [donacionId]
    );
    return r.rows[0]?.ok === true;
  },

  async insertarDonacion(
    client: Db,
    p: {
      donante_usuario_id: number | null;
      registrado_por_usuario_id: number;
      voluntario_usuario_id: number | null;
      modalidad: Modalidad;
      datos: DonacionNormalizada;
    }
  ): Promise<{ id_donacion: number; codigo: string }> {
    const r = await client.query(
      `INSERT INTO donacion
         (codigo, donante_usuario_id, registrado_por_usuario_id, voluntario_usuario_id,
          tipo_donacion, modalidad, es_anonima, cantidad, descripcion, campana_id)
       VALUES (
         'DON-' || to_char(${AHORA}, 'YYYY') || '-' || lpad(nextval('donacion_codigo_seq')::text, 6, '0'),
         $1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id_donacion, codigo`,
      [
        p.donante_usuario_id,
        p.registrado_por_usuario_id,
        p.voluntario_usuario_id,
        p.datos.tipo_donacion,
        p.modalidad,
        p.datos.es_anonima,
        p.datos.cantidad,
        p.datos.descripcion,
        p.datos.campana_id,
      ]
    );
    return { id_donacion: Number(r.rows[0].id_donacion), codigo: String(r.rows[0].codigo) };
  },

  async insertarDetalle(client: Db, id: number, d: DonacionNormalizada): Promise<void> {
    if (d.tipo_donacion === 'ALIMENTO') {
      await client.query(
        `INSERT INTO detalle_alimento
           (id_donacion, categoria_id, nombre_producto, unidad_medida_id, fecha_vencimiento)
         VALUES ($1, $2, $3, $4, $5::date)`,
        [id, d.categoria_id, d.nombre_item, d.unidad_medida_id, d.fecha_vencimiento]
      );
    } else if (d.tipo_donacion === 'MATERIAL') {
      await client.query(
        `INSERT INTO detalle_material
           (id_donacion, categoria_id, nombre_material, estado_material, unidad_medida_id)
         VALUES ($1, $2, $3, $4, $5)`,
        [id, d.categoria_id, d.nombre_item, d.estado_material, d.unidad_medida_id]
      );
    } else {
      await client.query(
        `INSERT INTO detalle_economico (id_donacion, monto, moneda_codigo, metodo_pago, referencia_pago)
         VALUES ($1, $2, $3, $4, $5)`,
        [id, d.monto, d.moneda_codigo, d.metodo_pago, d.referencia_pago]
      );
    }
  },

  async actualizarDetalle(client: Db, id: number, d: DonacionNormalizada): Promise<void> {
    if (d.tipo_donacion === 'ALIMENTO') {
      await client.query(
        `UPDATE detalle_alimento
            SET categoria_id = $2, nombre_producto = $3, unidad_medida_id = $4, fecha_vencimiento = $5::date
          WHERE id_donacion = $1`,
        [id, d.categoria_id, d.nombre_item, d.unidad_medida_id, d.fecha_vencimiento]
      );
    } else if (d.tipo_donacion === 'MATERIAL') {
      await client.query(
        `UPDATE detalle_material
            SET categoria_id = $2, nombre_material = $3, estado_material = $4, unidad_medida_id = $5
          WHERE id_donacion = $1`,
        [id, d.categoria_id, d.nombre_item, d.estado_material, d.unidad_medida_id]
      );
    } else {
      await client.query(
        `UPDATE detalle_economico
            SET monto = $2, moneda_codigo = $3, metodo_pago = $4, referencia_pago = $5
          WHERE id_donacion = $1`,
        [id, d.monto, d.moneda_codigo, d.metodo_pago, d.referencia_pago]
      );
    }
  },

  async actualizarDonacion(
    client: Db,
    id: number,
    p: { cantidad: number; descripcion: string | null; campana_id: number | null; estado: EstadoDonacion }
  ): Promise<void> {
    await client.query(
      `UPDATE donacion
          SET cantidad = $2, descripcion = $3, campana_id = $4, estado = $5,
              version = version + 1, fecha_actualizacion = ${AHORA}
        WHERE id_donacion = $1`,
      [id, p.cantidad, p.descripcion, p.campana_id, p.estado]
    );
  },

  async actualizarEstado(client: Db, id: number, estado: EstadoDonacion): Promise<void> {
    await client.query(
      `UPDATE donacion SET estado = $2, version = version + 1, fecha_actualizacion = ${AHORA}
        WHERE id_donacion = $1`,
      [id, estado]
    );
  },

  async anularDonacion(client: Db, id: number, motivo: string, usuarioId: number): Promise<void> {
    await client.query(
      `UPDATE donacion
          SET estado = 'ANULADA', motivo_anulacion = $2, fecha_anulacion = ${AHORA},
              anulada_por_usuario_id = $3, version = version + 1, fecha_actualizacion = ${AHORA}
        WHERE id_donacion = $1`,
      [id, motivo, usuarioId]
    );
  },

  async insertarComprobante(client: Db, donacionId: number, emisorId: number): Promise<ComprobanteItem> {
    const r = await client.query(
      `INSERT INTO comprobante_donacion (donacion_id, numero_comprobante, emitido_por_usuario_id)
       VALUES ($1,
         'CD-' || to_char(${AHORA}, 'YYYY') || '-' || lpad(nextval('comprobante_donacion_seq')::text, 6, '0'),
         $2)
       RETURNING id_comprobante, numero_comprobante, tipo, ${TS('fecha_emision')} AS fecha_emision, estado`,
      [donacionId, emisorId]
    );
    return r.rows[0];
  },

  async anularComprobantes(client: Db, donacionId: number): Promise<void> {
    await client.query(`UPDATE comprobante_donacion SET estado = 'ANULADO' WHERE donacion_id = $1`, [donacionId]);
  },

  async insertarAsignacion(
    client: Db,
    p: {
      donacion_id: number;
      beneficiario_usuario_id: number;
      solicitud_ayuda_id: number | null;
      cantidad: number;
      administrador_usuario_id: number;
      observaciones: string | null;
    }
  ): Promise<number> {
    const r = await client.query(
      `INSERT INTO asignacion_donacion
         (donacion_id, beneficiario_usuario_id, solicitud_ayuda_id, cantidad, administrador_usuario_id, observaciones)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id_asignacion`,
      [p.donacion_id, p.beneficiario_usuario_id, p.solicitud_ayuda_id, p.cantidad, p.administrador_usuario_id, p.observaciones]
    );
    return Number(r.rows[0].id_asignacion);
  },

  async donacionDeAsignacion(client: Db, idAsignacion: number): Promise<number | null> {
    const r = await client.query(`SELECT donacion_id FROM asignacion_donacion WHERE id_asignacion = $1`, [idAsignacion]);
    return r.rows[0] ? Number(r.rows[0].donacion_id) : null;
  },

  async bloquearAsignacion(
    client: Db,
    idAsignacion: number
  ): Promise<{ id_asignacion: number; donacion_id: number; beneficiario_usuario_id: number; cantidad: number; estado: 'ACTIVA' | 'CANCELADA' } | null> {
    const r = await client.query(
      `SELECT id_asignacion, donacion_id, beneficiario_usuario_id, cantidad, estado
         FROM asignacion_donacion WHERE id_asignacion = $1 FOR UPDATE`,
      [idAsignacion]
    );
    if (r.rowCount === 0) return null;
    const f = r.rows[0] as Fila;
    return {
      id_asignacion: Number(f.id_asignacion),
      donacion_id: Number(f.donacion_id),
      beneficiario_usuario_id: Number(f.beneficiario_usuario_id),
      cantidad: numReq(f.cantidad),
      estado: f.estado as 'ACTIVA' | 'CANCELADA',
    };
  },

  async listarEntregasPendientes(): Promise<EntregaPendienteItem[]> {
    const r = await pool.query(`
      SELECT
        a.id_asignacion,
        a.donacion_id, a.solicitud_ayuda_id,
        d.codigo AS donacion_codigo,
        a.beneficiario_usuario_id,
        (u.nombre || ' ' || u.apellido) AS beneficiario_nombre,
        d.tipo_donacion,
        COALESCE(da.nombre_producto, dm.nombre_material) AS nombre_item,
        (SELECT COALESCE(SUM(ay.cantidad),0) FROM apoya_a ay WHERE ay.id_asignacion=a.id_asignacion AND ay.estado<>'Entregada') AS cantidad_reservada,
        a.cantidad AS cantidad_asignada,
        COALESCE(e.entregada, 0) AS cantidad_entregada,
        GREATEST(a.cantidad - COALESCE(e.entregada, 0), 0) AS cantidad_pendiente,
        COALESCE(i.disponible, 0) AS cantidad_disponible,
        COALESCE(um.codigo, '') AS unidad
      FROM asignacion_donacion a
      JOIN donacion d ON d.id_donacion = a.donacion_id
      JOIN usuario u ON u.id_usuario = a.beneficiario_usuario_id
      LEFT JOIN detalle_alimento da ON da.id_donacion = d.id_donacion
      LEFT JOIN detalle_material dm ON dm.id_donacion = d.id_donacion
      LEFT JOIN unidad_medida um ON um.id_unidad = COALESCE(da.unidad_medida_id, dm.unidad_medida_id)
      LEFT JOIN LATERAL (
        SELECT SUM(x.cantidad) AS entregada
          FROM inventario_destino x
         WHERE x.id_asignacion = a.id_asignacion AND x.estado = 'REGISTRADA'
      ) e ON TRUE
      LEFT JOIN LATERAL (
        SELECT SUM(inv.cantidad_disponible) AS disponible
          FROM inventario inv
         WHERE inv.id_donacion = d.id_donacion
      ) i ON TRUE
      WHERE a.estado = 'ACTIVA'
        AND d.tipo_donacion IN ('ALIMENTO', 'MATERIAL')
        AND a.cantidad - COALESCE(e.entregada, 0) > 0
      ORDER BY a.fecha_asignacion ASC, a.id_asignacion ASC
    `);

    return r.rows.map((x: Fila) => ({
      id_asignacion: Number(x.id_asignacion),
      donacion_id: Number(x.donacion_id),
      donacion_codigo: String(x.donacion_codigo),
      beneficiario_usuario_id: Number(x.beneficiario_usuario_id),
      beneficiario_nombre: String(x.beneficiario_nombre),
      tipo_donacion: x.tipo_donacion as 'ALIMENTO' | 'MATERIAL',
      nombre_item: (x.nombre_item as string | null) ?? null,
      cantidad_reservada: numReq(x.cantidad_reservada),
      solicitud_ayuda_id: num(x.solicitud_ayuda_id),
      cantidad_asignada: numReq(x.cantidad_asignada),
      cantidad_entregada: numReq(x.cantidad_entregada),
      cantidad_pendiente: numReq(x.cantidad_pendiente),
      cantidad_disponible: numReq(x.cantidad_disponible),
      unidad: String(x.unidad ?? ''),
    }));
  },

  async listarHistorialEntregas() {
    const r = await pool.query(`
      SELECT e.id_entrega,
             ${TS('e.fecha_entrega')} AS fecha_entrega,
             COALESCE(string_agg(DISTINCT (ub.nombre || ' ' || ub.apellido), ', '), '—') AS beneficiario_nombre,
             e.lugar_entrega,
             (ur.nombre || ' ' || ur.apellido) AS responsable_nombre,
             COALESCE(string_agg(DISTINCT COALESCE(i.nombre_item, d.codigo), ', '), '—') AS productos,
             COALESCE(SUM(x.cantidad) FILTER (WHERE x.estado = 'REGISTRADA'), 0) AS cantidad_total,
             e.estado,
             e.observaciones
        FROM entrega_donacion e
        JOIN administrador ad ON ad.id_usuario = e.responsable_usuario_id
        JOIN usuario ur ON ur.id_usuario = ad.id_usuario
        LEFT JOIN inventario_destino x ON x.id_entrega = e.id_entrega
        LEFT JOIN inventario i ON i.id_inventario = x.id_inventario
        LEFT JOIN donacion d ON d.id_donacion = x.id_donacion
        LEFT JOIN asignacion_donacion a ON a.id_asignacion = x.id_asignacion
        LEFT JOIN usuario ub ON ub.id_usuario = a.beneficiario_usuario_id
       GROUP BY e.id_entrega, e.fecha_entrega, e.lugar_entrega,
                ur.nombre, ur.apellido, e.estado, e.observaciones
       ORDER BY e.fecha_entrega DESC, e.id_entrega DESC
       LIMIT 500
    `);
    return r.rows.map((x: Fila) => ({
      id_entrega: Number(x.id_entrega),
      fecha_entrega: String(x.fecha_entrega),
      beneficiario_nombre: String(x.beneficiario_nombre),
      lugar_entrega: String(x.lugar_entrega),
      responsable_nombre: String(x.responsable_nombre),
      productos: String(x.productos),
      cantidad_total: numReq(x.cantidad_total),
      estado: String(x.estado),
      observaciones: (x.observaciones as string | null) ?? null,
    }));
  },

  async reservadoParaAyudas(client: Db, asignacion: number, excluirApoyo?: number): Promise<number> {
    const r = await client.query(`SELECT COALESCE(SUM(cantidad),0) AS total FROM apoya_a
      WHERE id_asignacion=$1 AND estado <> 'Entregada' AND id_apoyo IS DISTINCT FROM $2::int`, [asignacion, excluirApoyo ?? null]);
    return Number(r.rows[0].total);
  },

  async cantidadEntregadaAsignacion(client: Db, idAsignacion: number): Promise<number> {
    const r = await client.query(
      `SELECT COALESCE(SUM(cantidad), 0) AS total
         FROM inventario_destino
        WHERE id_asignacion = $1 AND estado = 'REGISTRADA'`,
      [idAsignacion]
    );
    return numReq(r.rows[0]?.total);
  },

  async registrarEntrega(
    client: Db,
    p: { id_asignacion: number; cantidad: number; lugar_entrega: string; observaciones: string | null; usuario_id: number; id_apoyo?: number; fecha_entrega?: string }
  ): Promise<number> {
    const asignacion = await client.query(
      `SELECT a.id_asignacion, a.donacion_id, a.cantidad, a.estado, d.tipo_donacion
         FROM asignacion_donacion a JOIN donacion d ON d.id_donacion = a.donacion_id
        WHERE a.id_asignacion = $1 FOR UPDATE OF a, d`,
      [p.id_asignacion]
    );
    if (!asignacion.rowCount) throw new Error('La asignación no existe.');
    const a = asignacion.rows[0];
    if (a.estado !== 'ACTIVA') throw new Error('La asignación no está activa.');
    if (!['ALIMENTO', 'MATERIAL'].includes(String(a.tipo_donacion))) throw new Error('Solo se pueden entregar bienes físicos.');

    const yaEntregada = await this.cantidadEntregadaAsignacion(client, p.id_asignacion);
    const reservado = await this.reservadoParaAyudas(client,p.id_asignacion,p.id_apoyo);
    const pendiente = Math.round((Number(a.cantidad) - yaEntregada - reservado) * 100) / 100;
    if (p.cantidad > pendiente + 0.00001) throw new Error(`La cantidad supera lo pendiente de entregar (${pendiente}).`);

    const partidas = await client.query(
      `SELECT id_inventario, id_donacion, cantidad_disponible
         FROM inventario WHERE id_donacion = $1 AND cantidad_disponible > 0
        ORDER BY fecha_ingreso ASC, id_inventario ASC FOR UPDATE`,
      [a.donacion_id]
    );
    const disponible = partidas.rows.reduce((total: number, x: Fila) => total + numReq(x.cantidad_disponible), 0);
    if (p.cantidad > disponible + 0.00001) throw new Error(`Inventario insuficiente. Disponible: ${disponible}.`);

    const cabecera = await client.query(
      `INSERT INTO entrega_donacion (lugar_entrega, responsable_usuario_id, observaciones,fecha_entrega)
       VALUES ($1, $2, $3, COALESCE($4::date, (now() AT TIME ZONE 'America/La_Paz')::date) + (now() AT TIME ZONE 'America/La_Paz')::time) RETURNING id_entrega`,
      [p.lugar_entrega, p.usuario_id, p.observaciones,p.fecha_entrega ?? null]
    );
    const idEntrega = Number(cabecera.rows[0].id_entrega);

    let restante = p.cantidad;
    for (const partida of partidas.rows as Fila[]) {
      if (restante <= 0.00001) break;
      const cantidad = Math.min(restante, numReq(partida.cantidad_disponible));
      await client.query(
        `INSERT INTO inventario_destino
           (id_inventario, id_donacion, campana_id, solicitud_ayuda_id, id_asignacion, id_entrega, cantidad, registrado_por_usuario_id, observaciones)
         VALUES ($1, $2, NULL, NULL, $3, $4, $5, $6, $7)`,
        [partida.id_inventario, partida.id_donacion, p.id_asignacion, idEntrega, cantidad, p.usuario_id, p.observaciones]
      );
      restante = Math.round((restante - cantidad) * 100) / 100;
    }

    await this.registrarAuditoria(client, {
      donacion_id: Number(a.donacion_id),
      entidad_tipo: 'ENTREGA',
      entidad_id: idEntrega,
      usuario_id: p.usuario_id,
      accion: 'REGISTRAR_ENTREGA',
      datos_nuevos: { id_entrega: idEntrega, id_asignacion: p.id_asignacion, cantidad: p.cantidad, lugar_entrega: p.lugar_entrega },
    });

    return idEntrega;
  },

  async cancelarAsignacion(client: Db, idAsignacion: number, motivo: string, usuarioId: number): Promise<void> {
    await client.query(
      `UPDATE asignacion_donacion
          SET estado = 'CANCELADA', motivo_cancelacion = $2,
              fecha_cancelacion = ${AHORA}, cancelada_por_usuario_id = $3
        WHERE id_asignacion = $1`,
      [idAsignacion, motivo, usuarioId]
    );
  },

  async snapshot(client: Db, donacionId: number): Promise<Record<string, unknown> | null> {
    const r = await client.query(
      `SELECT to_jsonb(d) || COALESCE(to_jsonb(da), '{}'::jsonb)
                          || COALESCE(to_jsonb(dm), '{}'::jsonb)
                          || COALESCE(to_jsonb(de), '{}'::jsonb) AS snap
         FROM donacion d
         LEFT JOIN detalle_alimento  da ON da.id_donacion = d.id_donacion
         LEFT JOIN detalle_material  dm ON dm.id_donacion = d.id_donacion
         LEFT JOIN detalle_economico de ON de.id_donacion = d.id_donacion
        WHERE d.id_donacion = $1`,
      [donacionId]
    );
    return r.rows[0]?.snap ?? null;
  },

  async registrarAuditoria(
    client: Db,
    p: { donacion_id: number; entidad_tipo: string; entidad_id: number; usuario_id: number; accion: string; datos_anteriores?: unknown; datos_nuevos?: unknown; motivo?: string | null }
  ): Promise<void> {
    await client.query(
      `INSERT INTO auditoria_donacion
         (donacion_id, entidad_tipo, entidad_id, usuario_id, accion, datos_anteriores, datos_nuevos, motivo)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8)`,
      [
        p.donacion_id, p.entidad_tipo, p.entidad_id, p.usuario_id, p.accion,
        p.datos_anteriores === undefined ? null : JSON.stringify(p.datos_anteriores),
        p.datos_nuevos === undefined ? null : JSON.stringify(p.datos_nuevos),
        p.motivo ?? null,
      ]
    );
  },

  async insertarFoto(p: { id_donacion: number; nombre_original: string; clave_almacenamiento: string; mime_type: string; tamanio_bytes: number; usuario_id: number }) {
    const r = await pool.query(
      `INSERT INTO donacion_fotos
         (id_donacion, nombre_original, clave_almacenamiento, mime_type, tamanio_bytes, subido_por_usuario_id)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING id_foto, nombre_original, mime_type, tamanio_bytes`,
      [p.id_donacion, p.nombre_original, p.clave_almacenamiento, p.mime_type, p.tamanio_bytes, p.usuario_id]
    );
    return r.rows[0];
  },

  async listarFotos(idDonacion: number) {
    const r = await pool.query(
      `SELECT id_foto, nombre_original, mime_type, tamanio_bytes,
              to_char(fecha_subida,'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_subida
         FROM donacion_fotos WHERE id_donacion=$1 ORDER BY fecha_subida`,
      [idDonacion]
    );
    return r.rows;
  },

  async obtenerFoto(idDonacion: number, idFoto: number) {
    const r = await pool.query(
      `SELECT clave_almacenamiento, nombre_original, mime_type
         FROM donacion_fotos WHERE id_donacion=$1 AND id_foto=$2`,
      [idDonacion, idFoto]
    );
    return r.rows[0] ?? null;
  },

  async listarInventario() {
    const r = await pool.query(`
      SELECT i.id_inventario, i.id_donacion, d.codigo AS donacion_codigo,
             i.id_recepcion, i.tipo_item, i.nombre_item,
             i.cantidad_ingresada, i.cantidad_disponible,
             COALESCE(um.codigo, '') AS unidad,
             i.ubicacion, i.id_estante, i.posicion_detalle,
             e.codigo AS estante_codigo, e.nombre AS estante_nombre,
             e.pasillo AS estante_pasillo, e.nivel AS estante_nivel,
             i.estado,
             to_char(i.fecha_ingreso, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_ingreso,
             COALESCE((SELECT SUM(x.cantidad) FROM inventario_destino x
                        WHERE x.id_inventario = i.id_inventario AND x.estado = 'REGISTRADA'), 0) AS destinado
        FROM inventario i
        JOIN donacion d ON d.id_donacion = i.id_donacion
        LEFT JOIN unidad_medida um ON um.id_unidad = i.unidad_medida_id
        LEFT JOIN almacen_estante e ON e.id_estante = i.id_estante
       ORDER BY i.fecha_ingreso DESC, i.id_inventario DESC
    `);
    return r.rows.map((x: Fila) => ({
      id_inventario: Number(x.id_inventario),
      id_donacion: Number(x.id_donacion),
      donacion_codigo: String(x.donacion_codigo),
      id_recepcion: Number(x.id_recepcion),
      tipo_item: String(x.tipo_item),
      nombre_item: (x.nombre_item as string | null) ?? null,
      cantidad_ingresada: numReq(x.cantidad_ingresada),
      cantidad_disponible: numReq(x.cantidad_disponible),
      unidad: String(x.unidad ?? ''),
      ubicacion: String(x.ubicacion),
      id_estante: num(x.id_estante),
      posicion_detalle: (x.posicion_detalle as string | null) ?? null,
      estante_codigo: (x.estante_codigo as string | null) ?? null,
      estante_nombre: (x.estante_nombre as string | null) ?? null,
      estante_pasillo: (x.estante_pasillo as string | null) ?? null,
      estante_nivel: (x.estante_nivel as string | null) ?? null,
      estado: String(x.estado),
      fecha_ingreso: String(x.fecha_ingreso),
      destinado: numReq(x.destinado),
    }));
  },
};

const SELECT_ASIGNACION = `
  SELECT a.id_asignacion, a.donacion_id, d.codigo AS donacion_codigo, d.tipo_donacion,
         COALESCE(um.codigo, de.moneda_codigo) AS unidad,
         a.beneficiario_usuario_id, (ub.nombre || ' ' || ub.apellido) AS beneficiario_nombre,
         a.solicitud_ayuda_id, a.cantidad, ${TS('a.fecha_asignacion')} AS fecha_asignacion,
         a.estado, a.observaciones, a.motivo_cancelacion, ${TS('a.fecha_cancelacion')} AS fecha_cancelacion
    FROM asignacion_donacion a
    JOIN donacion d  ON d.id_donacion = a.donacion_id
    JOIN usuario  ub ON ub.id_usuario = a.beneficiario_usuario_id
    LEFT JOIN detalle_alimento  da ON da.id_donacion = d.id_donacion
    LEFT JOIN detalle_material  dm ON dm.id_donacion = d.id_donacion
    LEFT JOIN detalle_economico de ON de.id_donacion = d.id_donacion
    LEFT JOIN unidad_medida um ON um.id_unidad = COALESCE(da.unidad_medida_id, dm.unidad_medida_id)
`;
