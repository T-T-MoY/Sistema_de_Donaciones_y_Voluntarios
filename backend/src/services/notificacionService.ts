import { pool } from '../config/database';

export interface NotificarParams {
  destinatarios: number[];
  tipo: string;
  titulo: string;
  mensaje: string;
  entidad?: string | null;
  idEntidad?: number | null;
  deduplicarSegundos?: number;
}

export interface RolesFiltro {
  admins?: boolean;
  coordinadores?: boolean;
  voluntariosTodos?: boolean;
  voluntariosAprobados?: boolean;
  donantes?: boolean;
  beneficiariosVerificados?: boolean;
  excluirUsuarioId?: number | null;
}

export const notificacionService = {
  async obtenerIdsPorRol(filtro: RolesFiltro): Promise<number[]> {
    const subqueries: string[] = [];

    if (filtro.admins) {
      subqueries.push(
        `SELECT a.id_usuario FROM administrador a JOIN usuario u ON u.id_usuario = a.id_usuario WHERE u.estado = 'Activo'`
      );
    }
    if (filtro.coordinadores) {
      subqueries.push(
        `SELECT v.id_usuario FROM voluntario v JOIN usuario u ON u.id_usuario = v.id_usuario WHERE v.es_coordinador = TRUE AND v.estado = 'Aprobado' AND u.estado = 'Activo'`
      );
    }
    if (filtro.voluntariosTodos) {
      subqueries.push(
        `SELECT v.id_usuario FROM voluntario v JOIN usuario u ON u.id_usuario = v.id_usuario WHERE v.estado IN ('Aprobado', 'Pendiente') AND u.estado = 'Activo'`
      );
    } else if (filtro.voluntariosAprobados) {
      subqueries.push(
        `SELECT v.id_usuario FROM voluntario v JOIN usuario u ON u.id_usuario = v.id_usuario WHERE v.estado = 'Aprobado' AND u.estado = 'Activo'`
      );
    }
    if (filtro.donantes) {
      subqueries.push(
        `SELECT d.id_usuario FROM donante d JOIN usuario u ON u.id_usuario = d.id_usuario WHERE u.estado = 'Activo'`
      );
    }
    if (filtro.beneficiariosVerificados) {
      subqueries.push(
        `SELECT b.id_usuario FROM beneficiario b JOIN usuario u ON u.id_usuario = b.id_usuario WHERE b.estado = 'Verificado' AND u.estado = 'Activo'`
      );
    }

    if (subqueries.length === 0) return [];

    try {
      const unionSql = subqueries.join(' UNION ');
      const { rows } = await pool.query(`SELECT DISTINCT id_usuario FROM (${unionSql}) roles`);
      const excluir = filtro.excluirUsuarioId ? Number(filtro.excluirUsuarioId) : null;
      return rows
        .map((r) => Number(r.id_usuario))
        .filter((id) => Number.isInteger(id) && id > 0 && id !== excluir);
    } catch (err) {
      console.warn('⚠️ [Notificaciones] No se pudieron consultar destinatarios por rol:', (err as Error).message);
      return [];
    }
  },

  async nombreUsuario(idUsuario: number): Promise<string> {
    try {
      const { rows } = await pool.query(
        `SELECT (nombre || ' ' || apellido) AS nombre_completo FROM usuario WHERE id_usuario = $1`,
        [idUsuario]
      );
      return rows[0]?.nombre_completo || `Usuario #${idUsuario}`;
    } catch {
      return `Usuario #${idUsuario}`;
    }
  },

  async notificarUsuarios(params: NotificarParams): Promise<number> {
    const ids = [...new Set(params.destinatarios.map(Number).filter((n) => Number.isInteger(n) && n > 0))];
    if (ids.length === 0) return 0;

    const tipo = String(params.tipo || 'SISTEMA').slice(0, 40);
    const titulo = String(params.titulo || 'Notificación').slice(0, 180);
    const mensaje = String(params.mensaje || '');
    const entidad = params.entidad ? String(params.entidad).slice(0, 40) : null;
    const idEntidad = params.idEntidad ?? null;
    const deduplicarSeg = params.deduplicarSegundos ?? 5;

    try {
      const sql = `
        INSERT INTO notificacion_usuario (id_usuario, tipo, titulo, mensaje, entidad, id_entidad)
        SELECT u.id_usuario, $2, $3, $4, $5, $6
        FROM usuario u
        WHERE u.id_usuario = ANY($1::int[])
          AND u.estado = 'Activo'
          AND (
            $7::int <= 0
            OR NOT EXISTS (
              SELECT 1 FROM notificacion_usuario n
              WHERE n.id_usuario = u.id_usuario
                AND n.tipo = $2
                AND COALESCE(n.entidad, '') = COALESCE($5, '')
                AND COALESCE(n.id_entidad, 0) = COALESCE($6, 0)
                AND n.fecha_creacion >= (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz') - ($7::int * INTERVAL '1 second')
            )
          )
      `;
      const res = await pool.query(sql, [
        ids,
        tipo,
        titulo,
        mensaje,
        entidad,
        idEntidad,
        deduplicarSeg,
      ]);
      return res.rowCount ?? 0;
    } catch (err) {
      console.warn('⚠️ [Notificaciones] Error al insertar notificación interna:', (err as Error).message);
      return 0;
    }
  },

  /** Dispara notificaciones por roles sin bloquear ni propagar errores a la operación principal. */
  async notificarRoles(
    filtro: RolesFiltro,
    evento: Omit<NotificarParams, 'destinatarios'>
  ): Promise<void> {
    const destinatarios = await this.obtenerIdsPorRol(filtro);
    if (destinatarios.length > 0) {
      await this.notificarUsuarios({ ...evento, destinatarios });
    }
  },
};
