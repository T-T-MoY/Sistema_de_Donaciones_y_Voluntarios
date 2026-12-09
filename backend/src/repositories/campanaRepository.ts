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
  ReporteCampana,
  ReporteActividad,
  DonacionAlimentoItem,
  DonacionMaterialItem,
  SolicitudAyudaResumenItem,
  DonacionEconomicaItem,
  VoluntarioResumen,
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
  (SELECT COUNT(*)::int FROM actividad_foto f WHERE f.id_actividad = a.id_actividad) AS total_fotos,
  (SELECT f.id_foto FROM actividad_foto f WHERE f.id_actividad = a.id_actividad ORDER BY f.fecha_subida ASC, f.id_foto ASC LIMIT 1) AS portada_foto_id
`;

const JOINS_ACTIVIDAD = `
  JOIN usuario u ON u.id_usuario = a.creado_por_usuario_id
  LEFT JOIN LATERAL (
    SELECT COUNT(p.id_participacion) AS inscritos
    FROM participa p
    WHERE p.id_actividad = a.id_actividad
      AND p.estado IN ('Inscrito', 'Confirmado', 'Pendiente', 'Asistio', 'No_Asistio')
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
  portada_foto_id: r.portada_foto_id ? Number(r.portada_foto_id) : null,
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
    const volBloqueado = await this.obtenerVoluntarioBloqueado(idUsuario);
    if (volBloqueado && volBloqueado.bloqueado) {
      throw new AppError(`No se puede inscribir a un voluntario bloqueado (${volBloqueado.tipo_bloqueo || 'MANUAL'}: ${volBloqueado.motivo_bloqueo || 'sin motivo'})`, 403);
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
        calificacion = CASE
          WHEN participa.estado IN ('Cancelado', 'Rechazado') THEN NULL
          ELSE participa.calificacion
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
    try {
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
          p.justificada,
          to_char(p.fecha_asistencia, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_asistencia,
          p.marcado_por_usuario_id
        FROM participa p
        JOIN usuario u ON u.id_usuario = p.id_voluntario
        JOIN actividad a ON a.id_actividad = p.id_actividad
        WHERE p.id_participacion = $1
      `;
      const { rows } = await pool.query(query, [idParticipacion]);
      return rows.length > 0 ? rows[0] : null;
    } catch (err: any) {
      if (err?.code === '42703') {
        const fallbackQuery = `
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
            NULL::smallint AS calificacion,
            FALSE AS justificada,
            to_char(p.fecha_asistencia, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_asistencia,
            p.marcado_por_usuario_id
          FROM participa p
          JOIN usuario u ON u.id_usuario = p.id_voluntario
          JOIN actividad a ON a.id_actividad = p.id_actividad
          WHERE p.id_participacion = $1
        `;
        const { rows } = await pool.query(fallbackQuery, [idParticipacion]);
        return rows.length > 0 ? rows[0] : null;
      }
      throw err;
    }
  },

  async listarVoluntariosPorActividad(idActividad: number): Promise<ParticipacionItem[]> {
    try {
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
          p.justificada,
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
    } catch (err: any) {
      if (err?.code === '42703') {
        const fallback = `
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
            NULL::smallint AS calificacion,
            FALSE AS justificada,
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
        const { rows } = await pool.query(fallback, [idActividad]);
        return rows.map((r) => ({
          ...r,
          horas_acreditadas: Number(r.horas_acreditadas || 0),
        }));
      }
      throw err;
    }
  },

  async listarActividadesPorVoluntario(idUsuario: number): Promise<ParticipacionItem[]> {
    try {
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
          p.justificada,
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
    } catch (err: any) {
      if (err?.code === '42703') {
        const fallback = `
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
            NULL::smallint AS calificacion,
            FALSE AS justificada,
            to_char(p.fecha_asistencia, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_asistencia,
            p.marcado_por_usuario_id
          FROM participa p
          JOIN usuario u ON u.id_usuario = p.id_voluntario
          JOIN actividad a ON a.id_actividad = p.id_actividad
          WHERE p.id_voluntario = $1 AND p.estado <> 'Cancelado'
          ORDER BY a.fecha DESC, a.hora_inicio DESC
        `;
        const { rows } = await pool.query(fallback, [idUsuario]);
        return rows;
      }
      throw err;
    }
  },

  async obtenerVoluntarioBloqueado(idUsuario: number): Promise<{ bloqueado: boolean; motivo_bloqueo?: string; tipo_bloqueo?: string } | null> {
    try {
      const { rows } = await pool.query(
        `SELECT bloqueado, motivo_bloqueo, tipo_bloqueo FROM voluntario WHERE id_usuario = $1`,
        [idUsuario]
      );
      if (rows.length === 0) return null;
      const vol = rows[0];
      return {
        bloqueado: Boolean(vol.bloqueado),
        motivo_bloqueo: vol.motivo_bloqueo,
        tipo_bloqueo: vol.tipo_bloqueo,
      };
    } catch (err: any) {
      if (err?.code === '42703' || err?.code === '42P01') {
        return null;
      }
      throw err;
    }
  },

  async bloquearVoluntario(idUsuario: number, motivo: string, tipo: 'MANUAL' | 'AUTOMATICO', administradorId: number): Promise<void> {
    await pool.query(
      `UPDATE voluntario SET bloqueado = TRUE, motivo_bloqueo = $1, tipo_bloqueo = $2 WHERE id_usuario = $3`,
      [motivo, tipo, idUsuario]
    );
    await this.registrarHistorialBloqueo(idUsuario, `BLOQUEO (${tipo}): ${motivo}`, tipo, administradorId || null);
  },

  async registrarHistorialBloqueo(idUsuario: number, motivo: string, _tipo: string, administradorId: number | null): Promise<void> {
    try {
      const { rows } = await pool.query(`SELECT estado FROM voluntario WHERE id_usuario = $1`, [idUsuario]);
      const estadoActual = rows[0]?.estado || 'Aprobado';
      const estadoValido = ['Pendiente', 'Aprobado', 'Rechazado', 'Baja'].includes(estadoActual)
        ? estadoActual
        : 'Aprobado';
      await pool.query(
        `INSERT INTO historial_voluntario (id_voluntario, estado_anterior, estado_nuevo, cambiado_por, motivo, fecha_cambio)
         VALUES ($1, $2, $2, $3, $4, (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz'))`,
        [idUsuario, estadoValido, administradorId || null, motivo]
      );
    } catch (err) {
      console.warn('⚠️ Nota historial bloqueo:', (err as Error).message);
    }
  },

  async desbloquearVoluntario(idUsuario: number, motivo: string, administradorId: number): Promise<void> {
    await pool.query(
      `UPDATE voluntario SET bloqueado = FALSE, motivo_bloqueo = NULL, tipo_bloqueo = NULL WHERE id_usuario = $1`,
      [idUsuario]
    );
    await this.registrarHistorialBloqueo(idUsuario, `DESBLOQUEO: ${motivo}`, 'MANUAL', administradorId || null);
  },

  async listarResumenVoluntarios(): Promise<VoluntarioResumen[]> {
    try {
      const { rows } = await pool.query(`
        SELECT
          u.id_usuario,
          u.nombre,
          u.apellido,
          (u.nombre || ' ' || u.apellido) AS nombre_completo,
          u.correo,
          u.telefono,
          v.estado,
          COALESCE(v.es_coordinador, FALSE) AS es_coordinador,
          COALESCE(v.bloqueado, FALSE) AS bloqueado,
          v.tipo_bloqueo,
          v.motivo_bloqueo,
          ROUND(AVG(p.calificacion) FILTER (WHERE p.calificacion IS NOT NULL), 2)::float AS calificacion_promedio,
          COUNT(p.id_participacion) FILTER (WHERE p.estado <> 'Cancelado')::int AS total_actividades,
          COUNT(p.id_participacion) FILTER (WHERE p.asistio = TRUE OR p.estado = 'Asistio')::int AS total_asistencias,
          COUNT(p.id_participacion) FILTER (WHERE p.estado = 'No_Asistio' AND (p.justificada = FALSE OR p.justificada IS NULL))::int AS inasistencias_injustificadas,
          COALESCE(SUM(p.horas_acreditadas) FILTER (WHERE p.asistio = TRUE OR p.estado = 'Asistio'), 0)::float AS horas_totales,
          (
            SELECT p2.observaciones
            FROM participa p2
            WHERE p2.id_voluntario = u.id_usuario
              AND p2.observaciones IS NOT NULL
              AND trim(p2.observaciones) <> ''
            ORDER BY COALESCE(p2.fecha_asistencia, p2.fecha_inscripcion) DESC
            LIMIT 1
          ) AS ultima_observacion
        FROM voluntario v
        JOIN usuario u ON u.id_usuario = v.id_usuario
        LEFT JOIN participa p ON p.id_voluntario = v.id_usuario
        WHERE u.estado <> 'Eliminado'
        GROUP BY u.id_usuario, u.nombre, u.apellido, u.correo, u.telefono, v.estado, v.es_coordinador, v.bloqueado, v.tipo_bloqueo, v.motivo_bloqueo
        ORDER BY COALESCE(v.bloqueado, FALSE) DESC, inasistencias_injustificadas DESC, u.nombre ASC
      `);
      return rows.map((r) => ({
        id_usuario: Number(r.id_usuario),
        nombre: r.nombre,
        apellido: r.apellido,
        nombre_completo: r.nombre_completo,
        correo: r.correo,
        telefono: r.telefono ?? null,
        estado: r.estado,
        es_coordinador: Boolean(r.es_coordinador),
        bloqueado: Boolean(r.bloqueado),
        tipo_bloqueo: r.tipo_bloqueo ?? null,
        motivo_bloqueo: r.motivo_bloqueo ?? null,
        calificacion_promedio: r.calificacion_promedio !== null ? Number(r.calificacion_promedio) : null,
        total_actividades: Number(r.total_actividades || 0),
        total_asistencias: Number(r.total_asistencias || 0),
        inasistencias_injustificadas: Number(r.inasistencias_injustificadas || 0),
        horas_totales: Number(r.horas_totales || 0),
        ultima_observacion: r.ultima_observacion ?? null,
      }));
    } catch (err: any) {
      if (err?.code === '42703') {
        const { rows } = await pool.query(`
          SELECT
            u.id_usuario, u.nombre, u.apellido, (u.nombre || ' ' || u.apellido) AS nombre_completo,
            u.correo, u.telefono, v.estado, COALESCE(v.es_coordinador, FALSE) AS es_coordinador
          FROM voluntario v
          JOIN usuario u ON u.id_usuario = v.id_usuario
          WHERE u.estado <> 'Eliminado'
          ORDER BY u.nombre ASC
        `);
        return rows.map((r) => ({
          id_usuario: Number(r.id_usuario),
          nombre: r.nombre,
          apellido: r.apellido,
          nombre_completo: r.nombre_completo,
          correo: r.correo,
          telefono: r.telefono ?? null,
          estado: r.estado,
          es_coordinador: Boolean(r.es_coordinador),
          bloqueado: false,
          tipo_bloqueo: null,
          motivo_bloqueo: null,
          calificacion_promedio: null,
          total_actividades: 0,
          total_asistencias: 0,
          inasistencias_injustificadas: 0,
          horas_totales: 0,
          ultima_observacion: null,
        }));
      }
      throw err;
    }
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
    // IMPORTANTE: si asistio=true, justificada debe ser false (no null) para respetar NOT NULL en Postgres
    const justificada = data.asistio ? false : Boolean(data.justificada ?? false);
    const calificacion = data.asistio && data.calificacion !== undefined ? data.calificacion : null;
    try {
      const query = `
        UPDATE participa
        SET
          asistio = $1,
          estado = $2,
          horas_acreditadas = $3,
          observaciones = COALESCE($4, observaciones),
          fecha_asistencia = CASE WHEN $1 = TRUE THEN (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz') ELSE NULL END,
          marcado_por_usuario_id = $5,
          justificada = $6,
          calificacion = CASE WHEN $1 = TRUE THEN COALESCE($7, calificacion) ELSE NULL END
        WHERE id_participacion = $8
          AND estado IN ('Inscrito', 'Confirmado', 'Pendiente', 'Asistio', 'No_Asistio')
        RETURNING id_participacion
      `;
      const { rows } = await pool.query(query, [
        data.asistio,
        estado,
        horas,
        data.observaciones ?? null,
        marcadoPorId,
        justificada,
        calificacion,
        idParticipacion,
      ]);
      if (!rows[0]) return null;
      return this.obtenerParticipacionPorId(rows[0].id_participacion);
    } catch (err: any) {
      if (err?.code === '42703') {
        const fallbackQuery = `
          UPDATE participa
          SET
            asistio = $1,
            estado = $2,
            horas_acreditadas = $3,
            observaciones = COALESCE($4, observaciones),
            fecha_asistencia = CASE WHEN $1 = TRUE THEN (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz') ELSE NULL END,
            marcado_por_usuario_id = $5
          WHERE id_participacion = $6
            AND estado IN ('Inscrito', 'Confirmado', 'Pendiente', 'Asistio', 'No_Asistio')
          RETURNING id_participacion
        `;
        const { rows } = await pool.query(fallbackQuery, [
          data.asistio,
          estado,
          horas,
          data.observaciones ?? null,
          marcadoPorId,
          idParticipacion,
        ]);
        if (!rows[0]) return null;
        return this.obtenerParticipacionPorId(rows[0].id_participacion);
      }
      throw err;
    }
  },

  async contarInasistenciasInjustificadas(idUsuario: number): Promise<number> {
    const { rows } = await pool.query(`
      SELECT COUNT(*) AS total
      FROM participa
      WHERE id_voluntario = $1
        AND estado = 'No_Asistio'
        AND (justificada = FALSE OR justificada IS NULL)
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

  // ==========================================================================
  // REPORTES Y RESÚMENES DE CIERRE (CAMPAÑAS Y ACTIVIDADES)
  // ==========================================================================

  async obtenerReporteCampana(idCampana: number): Promise<ReporteCampana | null> {
    const campana = await this.obtenerPorId(idCampana);
    if (!campana) return null;

    // 1. Desglose de donaciones por tipo
    const desgloseRes = await pool.query(
      `SELECT
         d.tipo_donacion AS tipo,
         COUNT(d.id_donacion)::int AS cantidad,
         COALESCE(SUM(CASE WHEN d.tipo_donacion = 'ECONOMICO' THEN de.monto ELSE d.cantidad_recibida END), 0)::numeric AS total
       FROM donacion d
       LEFT JOIN detalle_economico de ON de.id_donacion = d.id_donacion
       WHERE d.campana_id = $1 AND d.estado <> 'ANULADA'
       GROUP BY d.tipo_donacion
       ORDER BY total DESC`,
      [idCampana]
    );

    // 2. Desglose económico por método de pago
    let desgloseMetodo: Array<{ metodo_pago: string; cantidad: number; total: number }> = [];
    try {
      const metodoRes = await pool.query(
        `SELECT
           COALESCE(de.metodo_pago, 'EFECTIVO') AS metodo_pago,
           COUNT(d.id_donacion)::int AS cantidad,
           COALESCE(SUM(de.monto), 0)::numeric AS total
         FROM donacion d
         JOIN detalle_economico de ON de.id_donacion = d.id_donacion
         WHERE d.campana_id = $1 AND d.estado <> 'ANULADA'
         GROUP BY de.metodo_pago
         ORDER BY total DESC`,
        [idCampana]
      );
      desgloseMetodo = metodoRes.rows.map((r) => ({
        metodo_pago: r.metodo_pago,
        cantidad: Number(r.cantidad || 0),
        total: Number(r.total || 0),
      }));
    } catch {
      desgloseMetodo = [];
    }

    // 3. Desglose económico por moneda
    let desgloseMoneda: Array<{ moneda: string; cantidad: number; total: number }> = [];
    try {
      const monedaRes = await pool.query(
        `SELECT
           COALESCE(de.moneda_codigo, 'BOB') AS moneda,
           COUNT(d.id_donacion)::int AS cantidad,
           COALESCE(SUM(de.monto), 0)::numeric AS total
         FROM donacion d
         JOIN detalle_economico de ON de.id_donacion = d.id_donacion
         WHERE d.campana_id = $1 AND d.estado <> 'ANULADA'
         GROUP BY de.moneda_codigo`,
        [idCampana]
      );
      desgloseMoneda = monedaRes.rows.map((r) => ({
        moneda: r.moneda,
        cantidad: Number(r.cantidad || 0),
        total: Number(r.total || 0),
      }));
    } catch {
      desgloseMoneda = [];
    }

    // 4. Donaciones económicas registradas
    const ultimasDonRes = await pool.query(
      `SELECT
         d.id_donacion,
         d.codigo,
         d.tipo_donacion,
         (u.nombre || ' ' || u.apellido) AS donante_nombre,
         COALESCE(CASE WHEN d.tipo_donacion = 'ECONOMICO' THEN de.monto ELSE d.cantidad_recibida END, 0)::numeric AS monto_o_cantidad,
         de.moneda_codigo AS moneda,
         de.metodo_pago,
         de.referencia_pago,
         to_char(d.fecha_donacion, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_donacion,
         d.descripcion
       FROM donacion d
       JOIN donante don ON don.id_usuario = d.donante_usuario_id
       JOIN usuario u ON u.id_usuario = don.id_usuario
       LEFT JOIN detalle_economico de ON de.id_donacion = d.id_donacion
       WHERE d.campana_id = $1 AND d.estado <> 'ANULADA'
       ORDER BY d.fecha_donacion DESC
       LIMIT 15`,
      [idCampana]
    );

    // 5. Bienes Donados: Alimentos y Víveres
    let alimentosDonados: DonacionAlimentoItem[] = [];
    try {
      const alimRes = await pool.query(
        `SELECT
           d.id_donacion,
           d.codigo,
           (u.nombre || ' ' || u.apellido) AS donante_nombre,
           COALESCE(da.nombre_producto, 'Alimento') AS producto,
           COALESCE(dc.nombre, 'General') AS categoria,
           COALESCE(NULLIF(d.cantidad_recibida, 0), d.cantidad)::numeric AS cantidad,
           COALESCE(um.nombre, 'Unidades') AS unidad,
           to_char(da.fecha_vencimiento, 'YYYY-MM-DD') AS fecha_vencimiento,
           to_char(d.fecha_donacion, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_donacion
         FROM donacion d
         JOIN detalle_alimento da ON da.id_donacion = d.id_donacion
         JOIN donante don ON don.id_usuario = d.donante_usuario_id
         JOIN usuario u ON u.id_usuario = don.id_usuario
         LEFT JOIN donacion_categoria dc ON dc.id_categoria = da.categoria_id
         LEFT JOIN unidad_medida um ON um.id_unidad = da.unidad_medida_id
         WHERE d.campana_id = $1 AND d.estado <> 'ANULADA'
         ORDER BY d.fecha_donacion DESC`,
        [idCampana]
      );
      alimentosDonados = alimRes.rows.map((r) => ({
        id_donacion: Number(r.id_donacion),
        codigo: r.codigo,
        donante_nombre: r.donante_nombre,
        producto: r.producto,
        categoria: r.categoria,
        cantidad: Number(r.cantidad || 0),
        unidad: r.unidad,
        fecha_vencimiento: r.fecha_vencimiento,
        fecha_donacion: r.fecha_donacion,
      }));
    } catch (e) {
      console.warn('Nota: no se pudo consultar detalle_alimento:', e);
      alimentosDonados = [];
    }

    // 6. Bienes Donados: Materiales y Suministros
    let materialesDonados: DonacionMaterialItem[] = [];
    try {
      const matRes = await pool.query(
        `SELECT
           d.id_donacion,
           d.codigo,
           (u.nombre || ' ' || u.apellido) AS donante_nombre,
           COALESCE(dm.nombre_material, 'Material') AS material,
           COALESCE(dc.nombre, 'General') AS categoria,
           COALESCE(NULLIF(d.cantidad_recibida, 0), d.cantidad)::numeric AS cantidad,
           COALESCE(um.nombre, 'Unidades') AS unidad,
           COALESCE(dm.estado_material, 'NUEVO') AS estado_material,
           to_char(d.fecha_donacion, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_donacion
         FROM donacion d
         JOIN detalle_material dm ON dm.id_donacion = d.id_donacion
         JOIN donante don ON don.id_usuario = d.donante_usuario_id
         JOIN usuario u ON u.id_usuario = don.id_usuario
         LEFT JOIN donacion_categoria dc ON dc.id_categoria = dm.categoria_id
         LEFT JOIN unidad_medida um ON um.id_unidad = dm.unidad_medida_id
         WHERE d.campana_id = $1 AND d.estado <> 'ANULADA'
         ORDER BY d.fecha_donacion DESC`,
        [idCampana]
      );
      materialesDonados = matRes.rows.map((r) => ({
        id_donacion: Number(r.id_donacion),
        codigo: r.codigo,
        donante_nombre: r.donante_nombre,
        material: r.material,
        categoria: r.categoria,
        cantidad: Number(r.cantidad || 0),
        unidad: r.unidad,
        estado_material: r.estado_material,
        fecha_donacion: r.fecha_donacion,
      }));
    } catch (e) {
      console.warn('Nota: no se pudo consultar detalle_material:', e);
      materialesDonados = [];
    }

    // Totales agregados de bienes
    const catMap = new Map<string, { categoria: string; tipo: string; cantidad: number }>();
    alimentosDonados.forEach((a) => {
      const key = `alim-${a.categoria}`;
      const prev = catMap.get(key) || { categoria: a.categoria, tipo: 'ALIMENTO', cantidad: 0 };
      prev.cantidad += a.cantidad;
      catMap.set(key, prev);
    });
    materialesDonados.forEach((m) => {
      const key = `mat-${m.categoria}`;
      const prev = catMap.get(key) || { categoria: m.categoria, tipo: 'MATERIAL', cantidad: 0 };
      prev.cantidad += m.cantidad;
      catMap.set(key, prev);
    });

    const bienesTotales = {
      total_alimentos_items: alimentosDonados.reduce((acc, a) => acc + a.cantidad, 0),
      total_materiales_items: materialesDonados.reduce((acc, m) => acc + m.cantidad, 0),
      total_bienes: alimentosDonados.length + materialesDonados.length,
      categorias_principales: Array.from(catMap.values()),
    };

    // 7. Solicitudes de Ayuda Vinculadas a la campaña (vía apoya_a o vía actividades)
    let solicitudesAyuda: SolicitudAyudaResumenItem[] = [];
    try {
      const solRes = await pool.query(
        `SELECT DISTINCT
           s.id_solicitud,
           ('SOL-' || LPAD(s.id_solicitud::text, 4, '0')) AS codigo,
           (u.nombre || ' ' || u.apellido) AS beneficiario_nombre,
           COALESCE(b.tipo_beneficiario, 'Persona') AS beneficiario_tipo,
           u.telefono AS beneficiario_telefono,
           b.documento AS beneficiario_documento,
           b.direccion,
           s.tipo_ayuda,
           s.prioridad,
           s.estado,
           s.descripcion,
           a.nombre AS actividad_nombre,
           ap.estado AS estado_apoyo
         FROM solicitud_ayuda s
         JOIN beneficiario b ON b.id_usuario = s.beneficiario_usuario_id
         JOIN usuario u ON u.id_usuario = b.id_usuario
         LEFT JOIN apoya_a ap ON ap.id_solicitud = s.id_solicitud AND ap.id_campana = $1
         LEFT JOIN (
           SELECT act.id_actividad, act.nombre, act.solicitud_ayuda_id
           FROM actividad act
           JOIN actividad_campana ac ON ac.id_actividad = act.id_actividad
           WHERE ac.id_campana = $1
         ) a ON a.solicitud_ayuda_id = s.id_solicitud
         WHERE ap.id_campana = $1 OR a.id_actividad IS NOT NULL
         ORDER BY s.id_solicitud DESC`,
        [idCampana]
      );
      solicitudesAyuda = solRes.rows.map((r) => ({
        id_solicitud: Number(r.id_solicitud),
        codigo: r.codigo,
        beneficiario_nombre: r.beneficiario_nombre,
        beneficiario_tipo: r.beneficiario_tipo,
        beneficiario_telefono: r.beneficiario_telefono,
        beneficiario_documento: r.beneficiario_documento,
        direccion: r.direccion,
        tipo_ayuda: r.tipo_ayuda,
        prioridad: r.prioridad,
        estado: r.estado,
        descripcion: r.descripcion,
        actividad_nombre: r.actividad_nombre,
        estado_apoyo: r.estado_apoyo,
      }));
    } catch (e) {
      console.warn('Nota: no se pudo consultar solicitudes_ayuda vinculadas a campaña:', e);
      solicitudesAyuda = [];
    }

    const solTiposMap = new Map<string, number>();
    const solPrioridadMap = new Map<string, number>();
    solicitudesAyuda.forEach((s) => {
      solTiposMap.set(s.tipo_ayuda, (solTiposMap.get(s.tipo_ayuda) || 0) + 1);
      solPrioridadMap.set(s.prioridad, (solPrioridadMap.get(s.prioridad) || 0) + 1);
    });

    // 8. Actividades asociadas a la campaña
    const actividades = await this.listarActividades({ id_campana: idCampana });
    const actividadesResumen = {
      total: actividades.length,
      finalizadas: actividades.filter((a) => a.estado === 'Finalizada').length,
      en_curso: actividades.filter((a) => a.estado === 'En_Curso').length,
      planificadas: actividades.filter((a) => a.estado === 'Planificada').length,
      canceladas: actividades.filter((a) => a.estado === 'Cancelada').length,
      lista: actividades.map((a) => ({
        id_actividad: a.id_actividad,
        nombre: a.nombre,
        fecha: a.fecha,
        lugar: a.lugar,
        estado: a.estado,
        max_voluntarios: a.max_voluntarios,
        voluntarios_inscritos: a.voluntarios_inscritos || 0,
      })),
    };

    // 9. Estadísticas de voluntariado en las actividades de la campaña
    const volStatsRes = await pool.query(
      `SELECT
         COUNT(DISTINCT p.id_voluntario)::int AS total_voluntarios_unicos,
         COUNT(p.id_participacion)::int AS total_inscripciones,
         COUNT(CASE WHEN p.asistio = TRUE OR p.estado = 'Asistio' THEN 1 END)::int AS total_asistencias,
         COUNT(CASE WHEN p.estado = 'No_Asistio' THEN 1 END)::int AS total_inasistencias,
         COUNT(CASE WHEN p.estado = 'No_Asistio' AND p.justificada = TRUE THEN 1 END)::int AS total_justificadas,
         COUNT(CASE WHEN p.estado = 'No_Asistio' AND (p.justificada = FALSE OR p.justificada IS NULL) THEN 1 END)::int AS total_injustificadas,
         COALESCE(SUM(p.horas_acreditadas), 0)::numeric AS total_horas_acreditadas,
         COALESCE(AVG(p.calificacion), 0)::numeric(3,2) AS calificacion_promedio
       FROM actividad_campana ac
       JOIN actividad a ON a.id_actividad = ac.id_actividad
       JOIN participa p ON p.id_actividad = ac.id_actividad
       WHERE ac.id_campana = $1
         AND a.estado <> 'Cancelada'
         AND p.estado IN ('Inscrito', 'Confirmado', 'Pendiente', 'Asistio', 'No_Asistio')`,
      [idCampana]
    );
    const volStats = volStatsRes.rows[0] || {};
    const totalInscripciones = Number(volStats.total_inscripciones || 0);
    const totalAsistencias = Number(volStats.total_asistencias || 0);
    const tasaAsistencia = totalInscripciones > 0 ? Math.round((totalAsistencias / totalInscripciones) * 100) : 0;

    const meta = Number(campana.objetivo_recaudacion || 0);
    const totalRecaudado = Number(campana.total_recaudado || 0);
    const pctCumplimiento = meta > 0 ? Math.min(Math.round((totalRecaudado / meta) * 100), 100) : 0;

    return {
      campana,
      recaudacion: {
        meta,
        total_recaudado: totalRecaudado,
        porcentaje_cumplimiento: pctCumplimiento,
        total_donaciones: Number(campana.total_donaciones || 0),
        desglose_por_tipo: desgloseRes.rows.map((r) => ({
          tipo: r.tipo,
          cantidad: Number(r.cantidad || 0),
          total: Number(r.total || 0),
        })),
        desglose_por_metodo: desgloseMetodo,
        desglose_por_moneda: desgloseMoneda,
        ultimas_donaciones: ultimasDonRes.rows.map((r) => ({
          id_donacion: Number(r.id_donacion),
          codigo: r.codigo,
          tipo_donacion: r.tipo_donacion,
          donante_nombre: r.donante_nombre,
          monto_o_cantidad: Number(r.monto_o_cantidad || 0),
          moneda: r.moneda || 'BOB',
          metodo_pago: r.metodo_pago || 'EFECTIVO',
          referencia_pago: r.referencia_pago || null,
          fecha_donacion: r.fecha_donacion,
          descripcion: r.descripcion,
        })),
      },
      bienes_donados: {
        alimentos: alimentosDonados,
        materiales: materialesDonados,
        totales: bienesTotales,
      },
      solicitudes_ayuda: {
        total_solicitudes: solicitudesAyuda.length,
        total_beneficiarios: new Set(solicitudesAyuda.map((s) => s.beneficiario_nombre)).size,
        desglose_por_tipo: Array.from(solTiposMap.entries()).map(([tipo_ayuda, cantidad]) => ({ tipo_ayuda, cantidad })),
        desglose_por_prioridad: Array.from(solPrioridadMap.entries()).map(([prioridad, cantidad]) => ({ prioridad, cantidad })),
        lista: solicitudesAyuda,
      },
      actividades: actividadesResumen,
      voluntariado: {
        total_voluntarios_unicos: Number(volStats.total_voluntarios_unicos || 0),
        total_inscripciones: totalInscripciones,
        total_asistencias: totalAsistencias,
        total_inasistencias: Number(volStats.total_inasistencias || 0),
        total_justificadas: Number(volStats.total_justificadas || 0),
        total_injustificadas: Number(volStats.total_injustificadas || 0),
        tasa_asistencia_porcentaje: tasaAsistencia,
        total_horas_acreditadas: Number(volStats.total_horas_acreditadas || 0),
        calificacion_promedio: Number(volStats.calificacion_promedio || 0),
      },
    };
  },

  async obtenerReporteActividad(idActividad: number): Promise<ReporteActividad | null> {
    const actividad = await this.obtenerActividadPorId(idActividad);
    if (!actividad) return null;

    const voluntarios = await this.listarVoluntariosPorActividad(idActividad);

    const totalInscritos = voluntarios.length;
    const totalAsistieron = voluntarios.filter((v) => v.asistio || v.estado === 'Asistio').length;
    const totalNoAsistieron = voluntarios.filter((v) => v.estado === 'No_Asistio').length;
    const totalJustificadas = voluntarios.filter((v) => v.estado === 'No_Asistio' && v.justificada).length;
    const totalInjustificadas = voluntarios.filter((v) => v.estado === 'No_Asistio' && !v.justificada).length;
    const totalPendientes = voluntarios.filter((v) => !v.asistio && v.estado !== 'No_Asistio').length;
    const tasaAsistencia = totalInscritos > 0 ? Math.round((totalAsistieron / totalInscritos) * 100) : 0;
    const totalHoras = voluntarios.reduce((acc, v) => acc + Number(v.horas_acreditadas || 0), 0);

    const calificaciones = voluntarios
      .map((v) => v.calificacion)
      .filter((c): c is number => c !== null && c !== undefined && c > 0);
    const promCalificacion =
      calificaciones.length > 0
        ? Number((calificaciones.reduce((acc, c) => acc + c, 0) / calificaciones.length).toFixed(2))
        : 0;

    const maxVol = Number(actividad.max_voluntarios || 0);
    const pctOcupacion = maxVol > 0 ? Math.min(Math.round((totalInscritos / maxVol) * 100), 100) : 0;

    // 1. Solicitud de Ayuda vinculada a la actividad (si existe)
    let solicitudAyuda: any = null;
    if (actividad.solicitud_ayuda_id) {
      try {
        const solRes = await pool.query(
          `SELECT
             s.id_solicitud,
             ('SOL-' || LPAD(s.id_solicitud::text, 4, '0')) AS codigo,
             (u.nombre || ' ' || u.apellido) AS beneficiario_nombre,
             COALESCE(b.tipo_beneficiario, 'Persona') AS beneficiario_tipo,
             u.telefono AS beneficiario_telefono,
             b.documento AS beneficiario_documento,
             b.direccion,
             s.tipo_ayuda,
             s.prioridad,
             s.estado,
             s.descripcion
           FROM solicitud_ayuda s
           JOIN beneficiario b ON b.id_usuario = s.beneficiario_usuario_id
           JOIN usuario u ON u.id_usuario = b.id_usuario
           WHERE s.id_solicitud = $1`,
          [actividad.solicitud_ayuda_id]
        );
        if (solRes.rows.length > 0) {
          const row = solRes.rows[0];
          solicitudAyuda = {
            id_solicitud: Number(row.id_solicitud),
            codigo: row.codigo,
            beneficiario_nombre: row.beneficiario_nombre,
            beneficiario_tipo: row.beneficiario_tipo,
            beneficiario_telefono: row.beneficiario_telefono,
            beneficiario_documento: row.beneficiario_documento,
            direccion: row.direccion,
            tipo_ayuda: row.tipo_ayuda,
            prioridad: row.prioridad,
            estado: row.estado,
            descripcion: row.descripcion,
          };
        }
      } catch (e) {
        console.warn('Nota: error consultando solicitud_ayuda en actividad:', e);
      }
    }

    // 2. Donación / Recolección vinculada a la actividad (si existe)
    let donacionAsociada: any = null;
    if (actividad.id_donacion) {
      try {
        const donRes = await pool.query(
          `SELECT
             d.id_donacion,
             d.codigo,
             (u.nombre || ' ' || u.apellido) AS donante_nombre,
             d.tipo_donacion,
             d.modalidad,
             COALESCE(NULLIF(d.cantidad_recibida, 0), d.cantidad)::numeric AS cantidad,
             dr.direccion_recojo,
             dr.descripcion_carga,
             dr.tamano_carga,
             dr.tipo_transporte,
             dgr.monto_bob AS gasto_recojo_bob
           FROM donacion d
           JOIN donante don ON don.id_usuario = d.donante_usuario_id
           JOIN usuario u ON u.id_usuario = don.id_usuario
           LEFT JOIN donacion_recojo dr ON dr.id_donacion = d.id_donacion
           LEFT JOIN donacion_gasto_recojo dgr ON dgr.id_recojo = dr.id_recojo
           WHERE d.id_donacion = $1`,
          [actividad.id_donacion]
        );
        if (donRes.rows.length > 0) {
          const row = donRes.rows[0];
          donacionAsociada = {
            id_donacion: Number(row.id_donacion),
            codigo: row.codigo,
            donante_nombre: row.donante_nombre,
            tipo_donacion: row.tipo_donacion,
            modalidad: row.modalidad,
            cantidad: Number(row.cantidad || 0),
            direccion_recojo: row.direccion_recojo,
            descripcion_carga: row.descripcion_carga,
            tamano_carga: row.tamano_carga,
            tipo_transporte: row.tipo_transporte,
            gasto_recojo_bob: row.gasto_recojo_bob ? Number(row.gasto_recojo_bob) : null,
          };
        }
      } catch (e) {
        console.warn('Nota: error consultando donacion vinculada en actividad:', e);
      }
    }

    // 3. Campaña vinculada
    let campanaAsociada: any = null;
    try {
      const campRes = await pool.query(
        `SELECT
           c.id_campana,
           c.nombre,
           c.estado,
           to_char(c.fecha_inicio, 'YYYY-MM-DD') AS fecha_inicio,
           to_char(c.fecha_fin, 'YYYY-MM-DD') AS fecha_fin
         FROM actividad_campana ac
         JOIN campana c ON c.id_campana = ac.id_campana
         WHERE ac.id_actividad = $1
         LIMIT 1`,
        [idActividad]
      );
      if (campRes.rows.length > 0) {
        const row = campRes.rows[0];
        campanaAsociada = {
          id_campana: Number(row.id_campana),
          nombre: row.nombre,
          estado: row.estado,
          fecha_inicio: row.fecha_inicio,
          fecha_fin: row.fecha_fin,
        };
      }
    } catch (e) {
      console.warn('Nota: error consultando campana asociada en actividad:', e);
    }

    return {
      actividad,
      metricas: {
        cupo_maximo: maxVol,
        total_inscritos: totalInscritos,
        cupos_disponibles: Math.max(maxVol - totalInscritos, 0),
        porcentaje_ocupacion: pctOcupacion,
        total_asistieron: totalAsistieron,
        total_no_asistieron: totalNoAsistieron,
        total_justificadas: totalJustificadas,
        total_injustificadas: totalInjustificadas,
        total_pendientes: totalPendientes,
        tasa_asistencia_porcentaje: tasaAsistencia,
        total_horas_acreditadas: totalHoras,
        calificacion_promedio: promCalificacion,
      },
      solicitud_ayuda: solicitudAyuda,
      donacion_asociada: donacionAsociada,
      campana_asociada: campanaAsociada,
      voluntarios,
      fotos: actividad.fotos,
    };
  },
};
