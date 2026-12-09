// src/repositories/campanaRepository.ts
// ============================================================================
// CAPA: Acceso a datos de Campañas y Actividades (PostgreSQL con pool).
// ============================================================================
import type { PoolClient } from 'pg';
import { pool } from '../config/database';
import type {
  Campana,
  CampanaCrearDTO,
  CampanaActualizarDTO,
  Actividad,
  ActividadCrearDTO,
  ActividadActualizarDTO,
  ActividadFoto,
  ParticipacionItem,
  ResultadoRevisionSolicitudActividad,
  RegistroAsistenciaDTO,
} from '../models/campanaModel';
import { AppError } from '../utils/AppError';

// ============================================================================
// Helpers de mapeo de actividades
// ============================================================================

const SELECT_ACTIVIDAD = `
  a.id_actividad,
  a.nombre,
  a.descripcion,
  to_char(a.fecha, 'YYYY-MM-DD') AS fecha,
  to_char(a.hora_inicio, 'HH24:MI') AS hora_inicio,
  to_char(a.hora_fin, 'HH24:MI') AS hora_fin,
  a.lugar,
  a.max_voluntarios,
  a.tipo_actividad,
  a.solicitud_ayuda_id,
  a.id_donacion,
  a.latitud,
  a.longitud,
  a.es_recoleccion,
  a.estado,
  a.creado_por_usuario_id,
  (u.nombre || ' ' || u.apellido) AS creador_nombre,
  to_char(a.fecha_creacion, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_creacion,
  to_char(a.fecha_actualizacion, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_actualizacion,
  COALESCE(p_count.inscritos, 0) AS voluntarios_inscritos,
  GREATEST(a.max_voluntarios - COALESCE(p_count.inscritos, 0), 0) AS cupos_disponibles,
  s.id_solicitud AS sa_id_solicitud,
  ('SOL-' || lpad(s.id_solicitud::text, 6, '0')) AS sa_codigo,
  s.estado AS sa_estado,
  s.tipo_ayuda AS sa_tipo_ayuda,
  s.prioridad AS sa_prioridad,
  (bu.nombre || ' ' || bu.apellido) AS sa_beneficiario_nombre,
  d.id_donacion AS don_id_donacion,
  d.codigo AS don_codigo,
  d.tipo_donacion AS don_tipo_donacion,
  d.estado AS don_estado,
  d.descripcion AS don_descripcion,
  (du.nombre || ' ' || du.apellido) AS don_donante_nombre,
  dr.direccion_recojo AS rec_direccion,
  dr.estado_recojo AS rec_estado,
  to_char(dr.fecha_programada, 'YYYY-MM-DD') AS rec_fecha_programada,
  to_char(dr.hora_inicio, 'HH24:MI') AS rec_hora_inicio,
  to_char(dr.hora_fin, 'HH24:MI') AS rec_hora_fin,
  dr.descripcion_carga AS rec_descripcion_carga,
  dr.tamano_carga AS rec_tamano_carga,
  dr.tipo_transporte AS rec_tipo_transporte,
  dr.costo_transporte_bob AS rec_costo_transporte_bob,
  dr.financiado_por AS rec_financiado_por,
  dr.latitud AS rec_latitud,
  dr.longitud AS rec_longitud,
  dr.voluntario_usuario_id AS rec_voluntario_id,
  (vu.nombre || ' ' || vu.apellido) AS rec_voluntario_nombre,
  a.max_voluntarios AS rec_voluntarios_requeridos,
  (SELECT COUNT(*)::int FROM actividad_foto f WHERE f.id_actividad = a.id_actividad) AS total_fotos
`;

const JOINS_ACTIVIDAD = `
  JOIN usuario u ON u.id_usuario = a.creado_por_usuario_id
  LEFT JOIN LATERAL (
    SELECT COUNT(p.id_participacion) AS inscritos
    FROM participa p
    WHERE p.id_actividad = a.id_actividad
      AND p.estado IN ('Inscrito', 'Confirmado', 'Asistio', 'No_Asistio')
  ) p_count ON TRUE
  LEFT JOIN solicitud_ayuda s ON s.id_solicitud = a.solicitud_ayuda_id
  LEFT JOIN usuario bu ON bu.id_usuario = s.beneficiario_usuario_id
  LEFT JOIN donacion d ON d.id_donacion = a.id_donacion
  LEFT JOIN donante don ON don.id_usuario = d.donante_usuario_id
  LEFT JOIN usuario du ON du.id_usuario = don.id_usuario
  LEFT JOIN donacion_recojo dr ON dr.id_donacion = a.id_donacion
  LEFT JOIN usuario vu ON vu.id_usuario = dr.voluntario_usuario_id
`;

const mapearActividad = (r: any): Actividad => ({
  id_actividad: Number(r.id_actividad),
  nombre: r.nombre,
  descripcion: r.descripcion,
  fecha: r.fecha,
  hora_inicio: r.hora_inicio,
  hora_fin: r.hora_fin,
  lugar: r.lugar,
  max_voluntarios: Number(r.max_voluntarios),
  tipo_actividad: r.tipo_actividad,
  solicitud_ayuda_id: r.solicitud_ayuda_id === null ? null : Number(r.solicitud_ayuda_id),
  id_donacion: r.id_donacion === null ? null : Number(r.id_donacion),
  latitud: r.latitud === null || r.latitud === undefined ? null : Number(r.latitud),
  longitud: r.longitud === null || r.longitud === undefined ? null : Number(r.longitud),
  es_recoleccion: Boolean(r.es_recoleccion),
  estado: r.estado,
  creado_por_usuario_id: Number(r.creado_por_usuario_id),
  creador_nombre: r.creador_nombre,
  fecha_creacion: r.fecha_creacion,
  fecha_actualizacion: r.fecha_actualizacion,
  voluntarios_inscritos: Number(r.voluntarios_inscritos || 0),
  cupos_disponibles: Number(r.cupos_disponibles || 0),
  total_fotos: Number(r.total_fotos || 0),
  solicitud_ayuda: r.sa_id_solicitud
    ? {
        id_solicitud: Number(r.sa_id_solicitud),
        codigo: r.sa_codigo,
        estado: r.sa_estado,
        tipo_ayuda: r.sa_tipo_ayuda,
        prioridad: r.sa_prioridad,
        beneficiario_nombre: r.sa_beneficiario_nombre,
      }
    : null,
  donacion: r.don_id_donacion
    ? {
        id_donacion: Number(r.don_id_donacion),
        codigo: r.don_codigo,
        tipo_donacion: r.don_tipo_donacion,
        estado: r.don_estado,
        descripcion: r.don_descripcion,
        donante_nombre: r.don_donante_nombre,
        recojo: r.rec_direccion
          ? {
              direccion_recojo: r.rec_direccion,
              estado_recojo: r.rec_estado,
              fecha_programada: r.rec_fecha_programada,
              hora_inicio: r.rec_hora_inicio,
              hora_fin: r.rec_hora_fin,
              descripcion_carga: r.rec_descripcion_carga,
              tamano_carga: r.rec_tamano_carga,
              tipo_transporte: r.rec_tipo_transporte,
              costo_transporte_bob: Number(r.rec_costo_transporte_bob ?? 0),
              financiado_por: r.rec_financiado_por,
              latitud: r.rec_latitud === null ? null : Number(r.rec_latitud),
              longitud: r.rec_longitud === null ? null : Number(r.rec_longitud),
              voluntario_usuario_id:
                r.rec_voluntario_id === null ? null : Number(r.rec_voluntario_id),
              voluntario_nombre: r.rec_voluntario_nombre,
              voluntarios_requeridos: Number(r.rec_voluntarios_requeridos ?? 1),
            }
          : null,
      }
    : null,
});

export const campanaRepository = {
  // ==========================================================================
  // CAMPAÑAS
  // ==========================================================================

  async listar(filtros: { estado?: string; q?: string } = {}): Promise<Campana[]> {
    let query = `
      SELECT
        c.id_campana,
        c.nombre,
        c.descripcion,
        c.portada_url,
        to_char(c.fecha_inicio, 'YYYY-MM-DD') AS fecha_inicio,
        to_char(c.fecha_fin, 'YYYY-MM-DD') AS fecha_fin,
        c.objetivo_recaudacion,
        c.estado,
        c.id_administrador,
        (u.nombre || ' ' || u.apellido) AS administrador_nombre,
        to_char(c.fecha_creacion, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_creacion,
        to_char(c.fecha_actualizacion, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_actualizacion,
        COALESCE(don.total_recaudado, 0) AS total_recaudado,
        COALESCE(don.total_donaciones, 0) AS total_donaciones,
        COALESCE(act.total_actividades, 0) AS total_actividades,
        COALESCE(vol.total_voluntarios, 0) AS total_voluntarios
      FROM campana c
      JOIN usuario u ON u.id_usuario = c.id_administrador
      LEFT JOIN LATERAL (
        SELECT
          COUNT(d.id_donacion) AS total_donaciones,
          COALESCE(SUM(CASE WHEN d.tipo_donacion = 'ECONOMICO' THEN de.monto ELSE d.cantidad_recibida END), 0) AS total_recaudado
        FROM donacion d
        LEFT JOIN detalle_economico de ON de.id_donacion = d.id_donacion
        WHERE d.campana_id = c.id_campana AND d.estado <> 'ANULADA'
      ) don ON TRUE
      LEFT JOIN LATERAL (
        SELECT COUNT(ac.id_actividad) AS total_actividades
        FROM actividad_campana ac
        JOIN actividad a ON a.id_actividad = ac.id_actividad
        WHERE ac.id_campana = c.id_campana AND a.estado <> 'Cancelada'
      ) act ON TRUE
      LEFT JOIN LATERAL (
        SELECT COUNT(DISTINCT p.id_voluntario) AS total_voluntarios
        FROM actividad_campana ac2
        JOIN actividad a2 ON a2.id_actividad = ac2.id_actividad
        JOIN participa p ON p.id_actividad = ac2.id_actividad
        WHERE ac2.id_campana = c.id_campana
          AND a2.estado <> 'Cancelada'
          AND p.estado IN ('Inscrito', 'Confirmado', 'Asistio', 'No_Asistio')
      ) vol ON TRUE
      WHERE 1=1
    `;
    const params: any[] = [];

    if (filtros.estado) {
      params.push(filtros.estado);
      query += ` AND c.estado = $${params.length}`;
    } else {
      // Por defecto, ocultar campañas canceladas (soft delete)
      query += ` AND c.estado <> 'Cancelada'`;
    }

    if (filtros.q) {
      params.push(`%${filtros.q}%`);
      query += ` AND (c.nombre ILIKE $${params.length} OR c.descripcion ILIKE $${params.length})`;
    }

    query += ` ORDER BY c.fecha_inicio DESC, c.id_campana DESC`;

    const { rows } = await pool.query(query, params);
    return rows.map((r) => ({
      ...r,
      total_recaudado: Number(r.total_recaudado || 0),
      total_donaciones: Number(r.total_donaciones || 0),
      total_actividades: Number(r.total_actividades || 0),
      total_voluntarios: Number(r.total_voluntarios || 0),
      objetivo_recaudacion: r.objetivo_recaudacion ? Number(r.objetivo_recaudacion) : null,
    }));
  },

  async obtenerPorId(idCampana: number): Promise<Campana | null> {
    const query = `
      SELECT
        c.id_campana,
        c.nombre,
        c.descripcion,
        c.portada_url,
        to_char(c.fecha_inicio, 'YYYY-MM-DD') AS fecha_inicio,
        to_char(c.fecha_fin, 'YYYY-MM-DD') AS fecha_fin,
        c.objetivo_recaudacion,
        c.estado,
        c.id_administrador,
        (u.nombre || ' ' || u.apellido) AS administrador_nombre,
        to_char(c.fecha_creacion, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_creacion,
        to_char(c.fecha_actualizacion, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_actualizacion,
        COALESCE(don.total_recaudado, 0) AS total_recaudado,
        COALESCE(don.total_donaciones, 0) AS total_donaciones,
        COALESCE(act.total_actividades, 0) AS total_actividades,
        COALESCE(vol.total_voluntarios, 0) AS total_voluntarios
      FROM campana c
      JOIN usuario u ON u.id_usuario = c.id_administrador
      LEFT JOIN LATERAL (
        SELECT
          COUNT(d.id_donacion) AS total_donaciones,
          COALESCE(SUM(CASE WHEN d.tipo_donacion = 'ECONOMICO' THEN de.monto ELSE d.cantidad_recibida END), 0) AS total_recaudado
        FROM donacion d
        LEFT JOIN detalle_economico de ON de.id_donacion = d.id_donacion
        WHERE d.campana_id = c.id_campana AND d.estado <> 'ANULADA'
      ) don ON TRUE
      LEFT JOIN LATERAL (
        SELECT COUNT(ac.id_actividad) AS total_actividades
        FROM actividad_campana ac
        JOIN actividad a ON a.id_actividad = ac.id_actividad
        WHERE ac.id_campana = c.id_campana AND a.estado <> 'Cancelada'
      ) act ON TRUE
      LEFT JOIN LATERAL (
        SELECT COUNT(DISTINCT p.id_voluntario) AS total_voluntarios
        FROM actividad_campana ac2
        JOIN actividad a2 ON a2.id_actividad = ac2.id_actividad
        JOIN participa p ON p.id_actividad = ac2.id_actividad
        WHERE ac2.id_campana = c.id_campana
          AND a2.estado <> 'Cancelada'
          AND p.estado IN ('Inscrito', 'Confirmado', 'Asistio', 'No_Asistio')
      ) vol ON TRUE
      WHERE c.id_campana = $1
    `;
    const { rows } = await pool.query(query, [idCampana]);
    if (rows.length === 0) return null;
    const r = rows[0];
    return {
      ...r,
      total_recaudado: Number(r.total_recaudado || 0),
      total_donaciones: Number(r.total_donaciones || 0),
      total_actividades: Number(r.total_actividades || 0),
      total_voluntarios: Number(r.total_voluntarios || 0),
      objetivo_recaudacion: r.objetivo_recaudacion ? Number(r.objetivo_recaudacion) : null,
    };
  },

  async crear(data: CampanaCrearDTO, idAdmin: number): Promise<Campana> {
    const query = `
      INSERT INTO campana (nombre, descripcion, portada_url, fecha_inicio, fecha_fin, objetivo_recaudacion, estado, id_administrador)
      VALUES ($1, $2, $3, $4, $5, $6, COALESCE($7, 'Planificada'), $8)
      RETURNING id_campana
    `;
    const values = [
      data.nombre,
      data.descripcion ?? null,
      data.portada_url ?? null,
      data.fecha_inicio,
      data.fecha_fin ?? null,
      data.objetivo_recaudacion ?? null,
      data.estado ?? 'Planificada',
      idAdmin,
    ];
    const { rows } = await pool.query(query, values);
    return (await this.obtenerPorId(rows[0].id_campana))!;
  },

  async actualizar(idCampana: number, data: CampanaActualizarDTO): Promise<Campana | null> {
    const updates: string[] = [];
    const values: any[] = [];

    if (data.nombre !== undefined) {
      values.push(data.nombre);
      updates.push(`nombre = $${values.length}`);
    }
    if (data.descripcion !== undefined) {
      values.push(data.descripcion);
      updates.push(`descripcion = $${values.length}`);
    }
    if (data.portada_url !== undefined) {
      values.push(data.portada_url);
      updates.push(`portada_url = $${values.length}`);
    }
    if (data.fecha_inicio !== undefined) {
      values.push(data.fecha_inicio);
      updates.push(`fecha_inicio = $${values.length}`);
    }
    if (data.fecha_fin !== undefined) {
      values.push(data.fecha_fin);
      updates.push(`fecha_fin = $${values.length}`);
    }
    if (data.objetivo_recaudacion !== undefined) {
      values.push(data.objetivo_recaudacion);
      updates.push(`objetivo_recaudacion = $${values.length}`);
    }
    if (data.estado !== undefined) {
      values.push(data.estado);
      updates.push(`estado = $${values.length}`);
    }

    if (updates.length === 0) return this.obtenerPorId(idCampana);

    values.push(idCampana);
    const query = `
      UPDATE campana
      SET ${updates.join(', ')}, fecha_actualizacion = (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz')
      WHERE id_campana = $${values.length}
      RETURNING id_campana
    `;
    const { rows } = await pool.query(query, values);
    if (rows.length === 0) return null;
    return this.obtenerPorId(idCampana);
  },

  async eliminar(idCampana: number): Promise<boolean> {
    const { rowCount } = await pool.query(
      `UPDATE campana
         SET estado = 'Cancelada',
             fecha_actualizacion = (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz')
       WHERE id_campana = $1 AND estado <> 'Cancelada'`,
      [idCampana]
    );
    return Boolean(rowCount && rowCount > 0);
  },

  // ==========================================================================
  // ACTIVIDADES
  // ==========================================================================

  async listarActividades(
    filtros: {
      id_campana?: number;
      id_solicitud?: number;
      tipo?: string;
      estado?: string;
      usuario_id?: number;
      q?: string;
      solo_recoleccion?: boolean;
      sin_asociacion?: boolean;
    } = {}
  ): Promise<Actividad[]> {
    let query = `
      SELECT ${SELECT_ACTIVIDAD}
      FROM actividad a
      ${JOINS_ACTIVIDAD}
      WHERE 1=1
    `;
    const params: any[] = [];

    if (filtros.id_campana) {
      params.push(filtros.id_campana);
      query += ` AND EXISTS (SELECT 1 FROM actividad_campana ac WHERE ac.id_actividad = a.id_actividad AND ac.id_campana = $${params.length})`;
    }

    if (filtros.id_solicitud) {
      params.push(filtros.id_solicitud);
      query += ` AND a.solicitud_ayuda_id = $${params.length}`;
    }

    if (filtros.tipo) {
      params.push(filtros.tipo);
      query += ` AND a.tipo_actividad = $${params.length}`;
    }

    if (filtros.estado) {
      params.push(filtros.estado);
      query += ` AND a.estado = $${params.length}`;
    } else {
      // Por defecto, ocultar actividades canceladas (soft delete)
      query += ` AND a.estado <> 'Cancelada'`;
    }

    if (filtros.solo_recoleccion) {
      query += ` AND a.es_recoleccion = TRUE`;
    }

    if (filtros.sin_asociacion) {
      query += ` AND a.solicitud_ayuda_id IS NULL
                 AND NOT EXISTS (
                   SELECT 1 FROM actividad_campana ac
                    WHERE ac.id_actividad = a.id_actividad
                 )`;
    }

    if (filtros.q) {
      params.push(`%${filtros.q}%`);
      query += ` AND (a.nombre ILIKE $${params.length} OR a.descripcion ILIKE $${params.length} OR a.lugar ILIKE $${params.length})`;
    }

    query += ` ORDER BY a.fecha ASC, a.hora_inicio ASC`;

    const { rows } = await pool.query(query, params);
    const actividades = rows.map(mapearActividad);

    // Adjuntar campañas asociadas y participación del usuario si corresponde
    for (const act of actividades) {
      const campanasRes = await pool.query(
        `SELECT c.id_campana, c.nombre, c.estado
         FROM actividad_campana ac
         JOIN campana c ON c.id_campana = ac.id_campana
         WHERE ac.id_actividad = $1`,
        [act.id_actividad]
      );
      act.campanas_asociadas = campanasRes.rows;

      if (filtros.usuario_id) {
        const miPartRes = await pool.query(
          `SELECT
             p.id_participacion, p.id_voluntario, p.id_actividad,
             to_char(p.fecha_inscripcion, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_inscripcion,
             p.asistio, p.estado, p.observaciones, p.horas_acreditadas,
             to_char(p.fecha_asistencia, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_asistencia
           FROM participa p
           WHERE p.id_actividad = $1 AND p.id_voluntario = $2 AND p.estado <> 'Cancelado'`,
          [act.id_actividad, filtros.usuario_id]
        );
        act.mi_participacion = miPartRes.rows.length > 0 ? miPartRes.rows[0] : null;
      }
    }

    return actividades;
  },

  async obtenerActividadPorId(idActividad: number, usuarioId?: number): Promise<Actividad | null> {
    const query = `
      SELECT ${SELECT_ACTIVIDAD}
      FROM actividad a
      ${JOINS_ACTIVIDAD}
      WHERE a.id_actividad = $1
    `;
    const { rows } = await pool.query(query, [idActividad]);
    if (rows.length === 0) return null;
    const act = mapearActividad(rows[0]);

    const campanasRes = await pool.query(
      `SELECT c.id_campana, c.nombre, c.estado
       FROM actividad_campana ac
       JOIN campana c ON c.id_campana = ac.id_campana
       WHERE ac.id_actividad = $1`,
      [act.id_actividad]
    );
    act.campanas_asociadas = campanasRes.rows;
    act.fotos = await this.listarFotosActividad(act.id_actividad);

    if (usuarioId) {
      const miPartRes = await pool.query(
        `SELECT
           p.id_participacion, p.id_voluntario, p.id_actividad,
           to_char(p.fecha_inscripcion, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_inscripcion,
           p.asistio, p.estado, p.observaciones, p.horas_acreditadas,
           to_char(p.fecha_asistencia, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_asistencia
         FROM participa p
         WHERE p.id_actividad = $1 AND p.id_voluntario = $2 AND p.estado <> 'Cancelado'`,
        [act.id_actividad, usuarioId]
      );
      act.mi_participacion = miPartRes.rows.length > 0 ? miPartRes.rows[0] : null;
    }

    return act;
  },

  /**
   * Tipo de actividad coherente con la asociación recibida. Solo se usa como
   * valor por defecto; la capa de servicio valida la coherencia definitiva.
   */
  tipoActividadPorDefecto(data: {
    id_campana?: number | null;
    solicitud_ayuda_id?: number | null;
    id_donacion?: number | null;
  }): 'CAMPANA' | 'SOLICITUD_AYUDA' | 'INVENTARIO' | 'GENERAL' {
    if (data.id_campana) return 'CAMPANA';
    if (data.solicitud_ayuda_id) return 'SOLICITUD_AYUDA';
    if (data.id_donacion) return 'INVENTARIO';
    return 'GENERAL';
  },

  async crearActividad(data: ActividadCrearDTO, creadorId: number): Promise<Actividad> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const idActividad = await this.crearActividadEnTransaccion(client, data, creadorId);
      await client.query('COMMIT');
      return (await this.obtenerActividadPorId(idActividad))!;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  },

  /**
   * Inserta una actividad dentro de una transacción ya abierta por otro
   * módulo (p. ej. donaciones al registrar un recojo). Devuelve el id.
   */
  async crearActividadEnTransaccion(
    client: PoolClient,
    data: ActividadCrearDTO,
    creadorId: number
  ): Promise<number> {
    const tipo = data.tipo_actividad ?? this.tipoActividadPorDefecto(data);
    const query = `
      INSERT INTO actividad (
        nombre, descripcion, fecha, hora_inicio, hora_fin, lugar, max_voluntarios,
        tipo_actividad, solicitud_ayuda_id, id_donacion, latitud, longitud,
        es_recoleccion, estado, creado_por_usuario_id
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, COALESCE($14, 'Planificada'), $15)
      RETURNING id_actividad
    `;
    const values = [
      data.nombre,
      data.descripcion ?? null,
      data.fecha,
      data.hora_inicio,
      data.hora_fin,
      data.lugar,
      data.max_voluntarios,
      tipo,
      data.solicitud_ayuda_id ?? null,
      data.id_donacion ?? null,
      data.latitud ?? null,
      data.longitud ?? null,
      data.es_recoleccion === true,
      data.estado ?? 'Planificada',
      creadorId,
    ];
    const { rows } = await client.query(query, values);
    const idActividad = Number(rows[0].id_actividad);

    if (data.id_campana) {
      await client.query(
        `INSERT INTO actividad_campana (id_actividad, id_campana) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [idActividad, data.id_campana]
      );
    }

    return idActividad;
  },

  async actualizarActividad(idActividad: number, data: ActividadActualizarDTO): Promise<Actividad | null> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const updates: string[] = [];
      const values: any[] = [];

      const asignar = (columna: string, valor: unknown) => {
        values.push(valor);
        updates.push(`${columna} = $${values.length}`);
      };

      if (data.nombre !== undefined) asignar('nombre', data.nombre);
      if (data.descripcion !== undefined) asignar('descripcion', data.descripcion);
      if (data.fecha !== undefined) asignar('fecha', data.fecha);
      if (data.hora_inicio !== undefined) asignar('hora_inicio', data.hora_inicio);
      if (data.hora_fin !== undefined) asignar('hora_fin', data.hora_fin);
      if (data.lugar !== undefined) asignar('lugar', data.lugar);
      if (data.max_voluntarios !== undefined) asignar('max_voluntarios', data.max_voluntarios);
      if (data.tipo_actividad !== undefined) asignar('tipo_actividad', data.tipo_actividad);
      if (data.estado !== undefined) asignar('estado', data.estado);
      if (data.solicitud_ayuda_id !== undefined) asignar('solicitud_ayuda_id', data.solicitud_ayuda_id);
      if (data.id_donacion !== undefined) asignar('id_donacion', data.id_donacion);
      if (data.latitud !== undefined) asignar('latitud', data.latitud);
      if (data.longitud !== undefined) asignar('longitud', data.longitud);
      if (data.es_recoleccion !== undefined) asignar('es_recoleccion', data.es_recoleccion);

      if (updates.length > 0) {
        values.push(idActividad);
        await client.query(
          `UPDATE actividad SET ${updates.join(', ')}, fecha_actualizacion = (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz') WHERE id_actividad = $${values.length}`,
          values
        );
      }

      // La relación con campaña es 1:N (una actividad puede pertenecer a una
      // campaña). Se reemplaza cuando se envía id_campana o cuando el tipo
      // deja de ser CAMPANA, evitando enlaces inconsistentes.
      const dejaDeSerCampana =
        data.tipo_actividad !== undefined && data.tipo_actividad !== 'CAMPANA';
      if (data.id_campana !== undefined || dejaDeSerCampana) {
        await client.query(`DELETE FROM actividad_campana WHERE id_actividad = $1`, [idActividad]);
        if (data.id_campana && !dejaDeSerCampana) {
          await client.query(
            `INSERT INTO actividad_campana (id_actividad, id_campana) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
            [idActividad, data.id_campana]
          );
        }
      }

      await client.query('COMMIT');
      return this.obtenerActividadPorId(idActividad);
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  },

  async eliminarActividad(idActividad: number): Promise<boolean> {
    const { rowCount } = await pool.query(
      `UPDATE actividad
         SET estado = 'Cancelada',
             fecha_actualizacion = (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz')
       WHERE id_actividad = $1 AND estado <> 'Cancelada'`,
      [idActividad]
    );
    return Boolean(rowCount && rowCount > 0);
  },

  // ==========================================================================
  // FOTOGRAFÍAS DE ACTIVIDADES
  // ==========================================================================

  async listarFotosActividad(idActividad: number): Promise<ActividadFoto[]> {
    const { rows } = await pool.query(
      `SELECT f.id_foto, f.id_actividad, f.nombre_original, f.mime_type,
              f.tamanio_bytes,
              to_char(f.fecha_subida, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_subida,
              (u.nombre || ' ' || u.apellido) AS subido_por_nombre
         FROM actividad_foto f
         JOIN usuario u ON u.id_usuario = f.subido_por_usuario_id
        WHERE f.id_actividad = $1
        ORDER BY f.fecha_subida ASC, f.id_foto ASC`,
      [idActividad]
    );
    return rows.map((r) => ({
      id_foto: Number(r.id_foto),
      id_actividad: Number(r.id_actividad),
      nombre_original: r.nombre_original,
      mime_type: r.mime_type,
      tamanio_bytes: Number(r.tamanio_bytes),
      fecha_subida: r.fecha_subida,
      subido_por_nombre: r.subido_por_nombre,
    }));
  },

  async insertarFotoActividad(p: {
    id_actividad: number;
    nombre_original: string;
    clave_almacenamiento: string;
    mime_type: string;
    tamanio_bytes: number;
    usuario_id: number;
  }): Promise<ActividadFoto> {
    const { rows } = await pool.query(
      `INSERT INTO actividad_foto
         (id_actividad, nombre_original, clave_almacenamiento, mime_type,
          tamanio_bytes, subido_por_usuario_id)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id_foto, id_actividad, nombre_original, mime_type, tamanio_bytes,
                 to_char(fecha_subida, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_subida`,
      [
        p.id_actividad,
        p.nombre_original,
        p.clave_almacenamiento,
        p.mime_type,
        p.tamanio_bytes,
        p.usuario_id,
      ]
    );
    return {
      ...rows[0],
      id_foto: Number(rows[0].id_foto),
      id_actividad: Number(rows[0].id_actividad),
      tamanio_bytes: Number(rows[0].tamanio_bytes),
    };
  },

  async obtenerFotoActividad(idActividad: number, idFoto: number) {
    const { rows } = await pool.query(
      `SELECT id_foto, id_actividad, nombre_original, clave_almacenamiento,
              mime_type, tamanio_bytes
         FROM actividad_foto
        WHERE id_actividad = $1 AND id_foto = $2`,
      [idActividad, idFoto]
    );
    return rows[0] ?? null;
  },

  async eliminarFotoActividad(idActividad: number, idFoto: number): Promise<boolean> {
    const { rowCount } = await pool.query(
      `DELETE FROM actividad_foto WHERE id_actividad = $1 AND id_foto = $2`,
      [idActividad, idFoto]
    );
    return Boolean(rowCount && rowCount > 0);
  },

  // ==========================================================================
  // INTEGRACIÓN CON CAMPAÑAS, SOLICITUDES Y DONACIONES
  // ==========================================================================

  async existeCampana(idCampana: number): Promise<boolean> {
    const { rowCount } = await pool.query(`SELECT 1 FROM campana WHERE id_campana = $1`, [idCampana]);
    return Boolean(rowCount && rowCount > 0);
  },

  async obtenerSolicitudResumen(idSolicitud: number) {
    const { rows } = await pool.query(
      `SELECT s.id_solicitud,
              'SOL-' || lpad(s.id_solicitud::text, 6, '0') AS codigo,
              s.estado, s.tipo_ayuda, s.prioridad,
              (u.nombre || ' ' || u.apellido) AS beneficiario_nombre
         FROM solicitud_ayuda s
         JOIN usuario u ON u.id_usuario = s.beneficiario_usuario_id
        WHERE s.id_solicitud = $1`,
      [idSolicitud]
    );
    return rows[0] ?? null;
  },

  async obtenerDonacionRecojo(idDonacion: number) {
    const { rows } = await pool.query(
      `SELECT d.id_donacion, d.codigo, d.tipo_donacion, d.estado, d.descripcion,
              (u.nombre || ' ' || u.apellido) AS donante_nombre,
              r.direccion_recojo, r.latitud, r.longitud, r.descripcion_carga,
              r.tamano_carga, r.estado_recojo, r.voluntario_usuario_id,
              (v.nombre || ' ' || v.apellido) AS voluntario_nombre
         FROM donacion d
         LEFT JOIN donante don ON don.id_usuario = d.donante_usuario_id
         LEFT JOIN usuario u ON u.id_usuario = don.id_usuario
         LEFT JOIN donacion_recojo r ON r.id_donacion = d.id_donacion
         LEFT JOIN usuario v ON v.id_usuario = r.voluntario_usuario_id
        WHERE d.id_donacion = $1`,
      [idDonacion]
    );
    return rows[0] ?? null;
  },

  /** Sincroniza el voluntario asignado al recojo con la actividad de recolección. */
  async sincronizarVoluntarioRecojo(
    idDonacion: number,
    idVoluntario: number | null,
    client?: PoolClient
  ): Promise<void> {
    await (client ?? pool).query(
      `UPDATE donacion_recojo
          SET voluntario_usuario_id = COALESCE(voluntario_usuario_id, $2)
        WHERE id_donacion = $1`,
      [idDonacion, idVoluntario]
    );
  },

  async limpiarVoluntarioRecojoSiRechazado(
    idDonacion: number,
    idVoluntario: number,
    client?: PoolClient
  ): Promise<void> {
    const db = client ?? pool;
    const otro = await db.query(
      `SELECT p.id_voluntario
         FROM actividad a
         JOIN participa p ON p.id_actividad = a.id_actividad
        WHERE a.id_donacion = $1
          AND a.es_recoleccion = TRUE
          AND p.estado IN ('Inscrito', 'Confirmado', 'Asistio')
          AND p.id_voluntario <> $2
        ORDER BY p.fecha_inscripcion ASC
        LIMIT 1`,
      [idDonacion, idVoluntario]
    );
    const reemplazo = otro.rows[0]?.id_voluntario ?? null;
    await db.query(
      `UPDATE donacion_recojo
          SET voluntario_usuario_id = $3
        WHERE id_donacion = $1
          AND voluntario_usuario_id = $2
          AND estado_recojo = 'PENDIENTE'`,
      [idDonacion, idVoluntario, reemplazo]
    );
  },

  /** Deriva el estado de la actividad de recolección desde el estado del recojo. */
  async actualizarEstadoActividadPorDonacion(
    idDonacion: number,
    estadoRecojo: string,
    client?: PoolClient
  ): Promise<void> {
    const mapa: Record<string, string> = {
      PENDIENTE: 'Planificada',
      EN_CAMINO: 'En_Curso',
      RECOGIDA: 'En_Curso',
      ENTREGADA_ALMACEN: 'Finalizada',
    };
    const estado = mapa[estadoRecojo];
    if (!estado) return;
    await (client ?? pool).query(
      `UPDATE actividad
          SET estado = $2,
              fecha_actualizacion = (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz')
        WHERE id_donacion = $1
          AND es_recoleccion = TRUE
          AND estado <> 'Cancelada'`,
      [idDonacion, estado]
    );
  },

  // ==========================================================================
  // PARTICIPACIONES (VOLUNTARIADO)
  // ==========================================================================

  async inscribirVoluntario(
    idActividad: number,
    idUsuario: number,
    observaciones?: string,
    estadoInicial: 'Pendiente' | 'Confirmado' = 'Pendiente'
  ): Promise<ParticipacionItem> {
    // Validación: voluntario bloqueado no puede inscribirse
    const volBloqueado = await pool.query(
      `SELECT bloqueado, tipo_bloqueo, motivo_bloqueo FROM voluntario WHERE id_usuario = $1`,
      [idUsuario]
    );
    if (volBloqueado.rows.length > 0 && volBloqueado.rows[0].bloqueado) {
      throw new AppError(`No se puede inscribir a un voluntario bloqueado (${volBloqueado.rows[0].tipo_bloqueo}: ${volBloqueado.rows[0].motivo_bloqueo})`, 403);
    }

    const query = `
      INSERT INTO participa (id_voluntario, id_actividad, estado, calificacion, observaciones)
      VALUES ($1, $2, $4, NULL, $3)
      ON CONFLICT (id_voluntario, id_actividad)
      DO UPDATE SET
        estado = CASE
          WHEN participa.estado IN ('Cancelado', 'Rechazado') OR $4 = 'Confirmado' THEN $4
          ELSE participa.estado
        END,
        fecha_inscripcion = CASE
          WHEN participa.estado IN ('Cancelado', 'Rechazado')
            THEN (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz')
          ELSE participa.fecha_inscripcion
        END,
        observaciones = EXCLUDED.observaciones
      RETURNING id_participacion
    `;
    const { rows } = await pool.query(query, [idUsuario, idActividad, observaciones ?? null, estadoInicial]);
    return (await this.obtenerParticipacionPorId(rows[0].id_participacion))!;
  },

  async listarSolicitudesActividades(): Promise<ParticipacionItem[]> {
    const { rows } = await pool.query(`
      SELECT
        p.id_participacion,
        p.id_voluntario,
        (u.nombre || ' ' || u.apellido) AS voluntario_nombre,
        u.correo AS voluntario_correo,
        u.telefono AS voluntario_telefono,
        p.id_actividad,
        a.nombre AS actividad_nombre,
        to_char(a.fecha, 'YYYY-MM-DD') AS actividad_fecha,
        a.lugar AS actividad_lugar,
        to_char(a.hora_inicio, 'HH24:MI') AS actividad_hora_inicio,
        to_char(a.hora_fin, 'HH24:MI') AS actividad_hora_fin,
        a.max_voluntarios AS actividad_cupo_maximo,
        GREATEST(
          a.max_voluntarios - (
            SELECT COUNT(*)::int
            FROM participa ocupada
            WHERE ocupada.id_actividad = a.id_actividad
              AND ocupada.estado IN ('Inscrito', 'Confirmado', 'Asistio', 'No_Asistio')
          ),
          0
        ) AS actividad_cupos_disponibles,
        to_char(p.fecha_inscripcion, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_inscripcion,
        p.asistio,
        p.estado,
        p.observaciones,
        p.horas_acreditadas,
        p.calificacion,
        to_char(p.fecha_asistencia, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_asistencia,
        p.marcado_por_usuario_id
      FROM participa p
      JOIN usuario u ON u.id_usuario = p.id_voluntario
      JOIN actividad a ON a.id_actividad = p.id_actividad
      WHERE p.estado = 'Pendiente'
      ORDER BY p.fecha_inscripcion ASC
    `);
    return rows;
  },

  async revisarSolicitudActividad(
    idParticipacion: number,
    estado: 'Confirmado' | 'Rechazado'
  ): Promise<ResultadoRevisionSolicitudActividad> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const solicitud = await client.query(
        `SELECT p.estado, p.id_actividad, a.max_voluntarios, a.estado AS estado_actividad,
                EXISTS (
                  SELECT 1
                  FROM actividad_campana ac
                  JOIN campana c ON c.id_campana = ac.id_campana
                  WHERE ac.id_actividad = a.id_actividad
                    AND c.estado IN ('Finalizada', 'Cancelada')
                ) AS campana_cerrada
         FROM participa p
         JOIN actividad a ON a.id_actividad = p.id_actividad
         WHERE p.id_participacion = $1
         FOR UPDATE OF a, p`,
        [idParticipacion]
      );

      if (!solicitud.rowCount) {
        await client.query('ROLLBACK');
        return { tipo: 'no_encontrada' };
      }

      const fila = solicitud.rows[0];
      if (['Asistio', 'No_Asistio', 'Cancelado'].includes(fila.estado)) {
        await client.query('ROLLBACK');
        return { tipo: 'no_pendiente' };
      }

      if (estado === 'Confirmado') {
        if (
          fila.estado_actividad === 'Finalizada' ||
          fila.estado_actividad === 'Cancelada' ||
          fila.campana_cerrada
        ) {
          await client.query('ROLLBACK');
          return { tipo: 'actividad_cerrada' };
        }
        const yaOcupaCupo = ['Inscrito', 'Confirmado'].includes(fila.estado);
        if (!yaOcupaCupo) {
          const ocupacion = await client.query(
            `SELECT COUNT(*)::int AS inscritos
             FROM participa
             WHERE id_actividad = $1
               AND estado IN ('Inscrito', 'Confirmado', 'Asistio', 'No_Asistio')`,
            [fila.id_actividad]
          );
          if (Number(ocupacion.rows[0].inscritos) >= Number(fila.max_voluntarios)) {
            await client.query('ROLLBACK');
            return { tipo: 'sin_cupos' };
          }
        }
      }

      await client.query(
        `UPDATE participa SET estado = $1 WHERE id_participacion = $2`,
        [estado, idParticipacion]
      );
      await client.query('COMMIT');
      const participacion = await this.obtenerParticipacionPorId(idParticipacion);
      if (!participacion) return { tipo: 'no_encontrada' };
      return { tipo: 'actualizada', participacion };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  },

  async desinscribirVoluntario(idActividad: number, idUsuario: number): Promise<boolean> {
    const { rowCount } = await pool.query(
      `DELETE FROM participa WHERE id_actividad = $1 AND id_voluntario = $2 AND asistio = FALSE`,
      [idActividad, idUsuario]
    );
    return Boolean(rowCount && rowCount > 0);
  },

  async obtenerParticipacionPorId(idParticipacion: number): Promise<ParticipacionItem | null> {
    const query = `
      SELECT
        p.id_participacion,
        p.id_voluntario,
        (u.nombre || ' ' || u.apellido) AS voluntario_nombre,
        u.correo AS voluntario_correo,
        u.telefono AS voluntario_telefono,
        p.id_actividad,
        a.nombre AS actividad_nombre,
        to_char(a.fecha, 'YYYY-MM-DD') AS actividad_fecha,
        a.lugar AS actividad_lugar,
        to_char(p.fecha_inscripcion, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_inscripcion,
        p.asistio,
        p.estado,
        p.observaciones,
        p.horas_acreditadas,
        p.calificacion,
        to_char(p.fecha_asistencia, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_asistencia,
        p.marcado_por_usuario_id
      FROM participa p
      JOIN usuario u ON u.id_usuario = p.id_voluntario
      JOIN actividad a ON a.id_actividad = p.id_actividad
      WHERE p.id_participacion = $1
    `;
    const { rows } = await pool.query(query, [idParticipacion]);
    return rows.length > 0 ? rows[0] : null;
  },

  async listarVoluntariosPorActividad(idActividad: number): Promise<ParticipacionItem[]> {
    const query = `
      SELECT
        p.id_participacion,
        p.id_voluntario,
        (u.nombre || ' ' || u.apellido) AS voluntario_nombre,
        u.correo AS voluntario_correo,
        u.telefono AS voluntario_telefono,
        p.id_actividad,
        to_char(p.fecha_inscripcion, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_inscripcion,
        p.asistio,
        p.estado,
        p.observaciones,
        p.horas_acreditadas,
        p.calificacion,
        to_char(p.fecha_asistencia, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_asistencia,
        p.marcado_por_usuario_id
      FROM participa p
      JOIN usuario u ON u.id_usuario = p.id_voluntario
      WHERE p.id_actividad = $1
        AND p.estado <> 'Cancelado'
      ORDER BY
        CASE
          WHEN p.estado = 'Pendiente' THEN 0
          WHEN p.estado IN ('Inscrito', 'Confirmado') THEN 1
          WHEN p.estado IN ('Asistio', 'No_Asistio') THEN 2
          ELSE 3
        END,
        p.fecha_inscripcion ASC
    `;
    const { rows } = await pool.query(query, [idActividad]);
    return rows.map((r) => ({
      ...r,
      horas_acreditadas: Number(r.horas_acreditadas || 0),
    }));
  },

  async listarActividadesPorVoluntario(idUsuario: number): Promise<ParticipacionItem[]> {
    const query = `
      SELECT
        p.id_participacion,
        p.id_voluntario,
        (u.nombre || ' ' || u.apellido) AS voluntario_nombre,
        u.correo AS voluntario_correo,
        u.telefono AS voluntario_telefono,
        p.id_actividad,
        a.nombre AS actividad_nombre,
        to_char(a.fecha, 'YYYY-MM-DD') AS actividad_fecha,
        a.lugar AS actividad_lugar,
        to_char(p.fecha_inscripcion, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_inscripcion,
        p.asistio,
        p.estado,
        p.observaciones,
        p.horas_acreditadas,
        p.calificacion,
        to_char(p.fecha_asistencia, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_asistencia,
        p.marcado_por_usuario_id
      FROM participa p
      JOIN usuario u ON u.id_usuario = p.id_voluntario
      JOIN actividad a ON a.id_actividad = p.id_actividad
      WHERE p.id_voluntario = $1 AND p.estado <> 'Cancelado'
      ORDER BY a.fecha DESC, a.hora_inicio DESC
    `;
    const { rows } = await pool.query(query, [idUsuario]);
    return rows;
  },

  async obtenerVoluntarioBloqueado(idUsuario: number): Promise<{ bloqueado: boolean; motivo_bloqueo?: string; tipo_bloqueo?: string } | null> {
    const { rows } = await pool.query(
      `SELECT bloqueado, motivo_bloqueo, tipo_bloqueo FROM voluntario WHERE id_usuario = $1`,
      [idUsuario]
    );
    if (rows.length === 0) return null;
    const vol = rows[0];
    return {
      bloqueado: vol.bloqueado,
      motivo_bloqueo: vol.motivo_bloqueo,
      tipo_bloqueo: vol.tipo_bloqueo,
    };
  },

  async bloquearVoluntario(idUsuario: number, motivo: string, tipo: 'MANUAL' | 'AUTOMATICO', administradorId: number): Promise<void> {
    await pool.query(
      `UPDATE voluntario SET bloqueado = TRUE, motivo_bloqueo = $1, tipo_bloqueo = $2 WHERE id_usuario = $3`,
      [motivo, tipo, idUsuario]
    );
  },

  async registrarHistorialBloqueo(idUsuario: number, motivo: string, tipo: string, administradorId: number | null): Promise<void> {
    await pool.query(
      `INSERT INTO historial_voluntario (id_voluntario, accion, motivo, tipo, realizado_por_usuario_id, fecha) VALUES ($1, 'bloqueo', $2, $3, $4, CURRENT_TIMESTAMP)`,
      [idUsuario, motivo, tipo, administradorId]
    );
  },

  async desbloquearVoluntario(idUsuario: number, motivo: string, administradorId: number): Promise<void> {
    await pool.query(
      `UPDATE voluntario SET bloqueado = FALSE, motivo_bloqueo = NULL, tipo_bloqueo = NULL WHERE id_usuario = $1`,
      [idUsuario]
    );
    await pool.query(
      `INSERT INTO historial_voluntario (id_voluntario, accion, motivo, tipo, realizado_por_usuario_id, fecha) VALUES ($1, 'desbloqueo', $2, NULL, $3, CURRENT_TIMESTAMP)`,
      [idUsuario, motivo, administradorId]
    );
  },

  async listarVoluntariosBloqueados(): Promise<ParticipacionItem[]> {
    const { rows } = await pool.query(`
      SELECT
        p.id_participacion,
        p.id_voluntario,
        (u.nombre || ' ' || u.apellido) AS voluntario_nombre,
        u.correo AS voluntario_correo,
        u.telefono AS voluntario_telefono,
        p.id_actividad,
        a.nombre AS actividad_nombre,
        to_char(a.fecha, 'YYYY-MM-DD') AS actividad_fecha,
        to_char(p.fecha_inscripcion, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_inscripcion,
        p.asistio,
        p.estado,
        p.observaciones,
        p.horas_acreditadas,
        p.calificacion,
        to_char(p.fecha_asistencia, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_asistencia,
        p.marcado_por_usuario_id
      FROM participa p
      JOIN usuario u ON u.id_usuario = p.id_voluntario
      JOIN actividad a ON a.id_actividad = p.id_actividad
      WHERE p.id_voluntario IN (
        SELECT id_usuario FROM voluntario WHERE bloqueado = TRUE
      )
      ORDER BY p.fecha_inscripcion DESC
    `);
    return rows;
  },

  async registrarAsistencia(idParticipacion: number, data: RegistroAsistenciaDTO, marcadoPorId: number): Promise<ParticipacionItem | null> {
    const estado = data.estado ?? (data.asistio ? 'Asistio' : 'No_Asistio');
    const horas = data.asistio ? (data.horas_acreditadas ?? 2) : 0;
    const justificada = data.asistio ? false : Boolean(data.justificada ?? false);
    const query = `
      UPDATE participa
      SET
        asistio = $1,
        estado = $2,
        horas_acreditadas = $3,
        observaciones = COALESCE($4, observaciones),
        fecha_asistencia = CASE WHEN $1 = TRUE THEN (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz') ELSE NULL END,
        marcado_por_usuario_id = $5,
        justificada = $6
      WHERE id_participacion = $7
        AND estado IN ('Inscrito', 'Confirmado', 'Asistio', 'No_Asistio')
      RETURNING id_participacion
    `;
    const { rows } = await pool.query(query, [
      data.asistio,
      estado,
      horas,
      data.observaciones ?? null,
      marcadoPorId,
      justificada,
      idParticipacion,
    ]);
    if (!rows[0]) return null;
    return this.obtenerParticipacionPorId(rows[0].id_participacion);
  },

  async contarInasistenciasInjustificadas(idUsuario: number): Promise<number> {
    const { rows } = await pool.query(`
      SELECT COUNT(*) AS total
      FROM participa
      WHERE id_voluntario = $1
        AND estado = 'No_Asistio'
        AND justificada = FALSE
    `, [idUsuario]);
    return parseInt(rows[0].total, 10);
  },

  async crearNotificacion(usuarioId: number, tipo: string, titulo: string, mensaje: string, usuarioCreadorId: number | null): Promise<void> {
    await pool.query(
      `INSERT INTO notificaciones (usuario_id, tipo, titulo, mensaje, usuario_creador_id, leida, fecha_creacion) VALUES ($1, $2, $3, $4, $5, FALSE, CURRENT_TIMESTAMP)`,
      [usuarioId, tipo, titulo, mensaje, usuarioCreadorId]
    );
  },

  async obtenerNotificacionesNoLeidas(usuarioId: number): Promise<any[]> {
    const { rows } = await pool.query(
      `SELECT * FROM notificaciones WHERE usuario_id = $1 AND leida = FALSE ORDER BY fecha_creacion DESC`,
      [usuarioId]
    );
    return rows;
  },

  async marcarNotificacionLeida(idNotificacion: number): Promise<void> {
    await pool.query(
      `UPDATE notificaciones SET leida = TRUE WHERE id_notificacion = $1`,
      [idNotificacion]
    );
  },

  async listarNotificaciones(usuarioId: number, soloNoLeidas: boolean = false): Promise<any[]> {
    let query = `SELECT * FROM notificaciones WHERE usuario_id = $1`;
    let params: any[] = [usuarioId];

    if (soloNoLeidas) {
      query += ` AND leida = FALSE`;
    }

    query += ` ORDER BY fecha_creacion DESC`;

    const { rows } = await pool.query(query, params);
    return rows;
  },
};
