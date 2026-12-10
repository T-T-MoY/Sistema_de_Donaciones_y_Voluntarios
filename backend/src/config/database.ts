/**
 * ============================================================================
 * ARCHIVO: database.ts
 * CAPA: Configuración (Config/)
 *
 * PROPÓSITO:
 * Gestiona la conexión a PostgreSQL (pool de 'pg'), sin ORM.
 *
 * SOPORTA dos modos de configuración:
 * 1. DATABASE_URL (Neon / producción): connection string completo con SSL.
 * 2. Variables individuales DB_HOST, DB_PORT, etc. (Docker local).
 *
 * NOTA SOBRE EL .env:
 * El archivo .env vive en la raíz del proyecto (compartido con Docker
 * Compose). Cuando el backend corre en local se carga ese archivo y, si
 * DB_HOST viene como "db" (nombre del servicio de Docker), se traduce a
 * "localhost" para que también funcione fuera de los contenedores.
 * ============================================================================
 */

import { Pool } from 'pg';
import type { PoolConfig } from 'pg';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

// .env de la raíz del proyecto (backend/src/config -> ../../../.env)
const envRaiz = path.resolve(__dirname, '../../../.env');
if (fs.existsSync(envRaiz)) {
  dotenv.config({ path: envRaiz });
}
// Permite además un .env propio del backend si algún día se agrega.
dotenv.config();

const estaEnDocker = fs.existsSync('/.dockerenv');

// ============================================================================
// CONFIGURACIÓN DE CONEXIÓN
// Prioridad: DATABASE_URL (Neon/producción) → variables individuales (Docker)
// ============================================================================
let dbConfig: PoolConfig;

if (process.env.DATABASE_URL) {
  // Neon y otros proveedores en la nube usan un connection string con SSL
  dbConfig = {
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  };
} else {
  const hostConfigurado = process.env.DB_HOST;
  const host =
    !estaEnDocker && hostConfigurado === 'db' ? 'localhost' : hostConfigurado;

  // 1. Configuración de credenciales del pool de conexiones (solo desde variables de entorno)
  dbConfig = {
    host,
    port: process.env.DB_PORT ? Number(process.env.DB_PORT) : undefined,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    // Número máximo de clientes simultáneos en el pool
    max: 20,
    // Tiempo máximo (en milisegundos) que un cliente puede estar inactivo
    idleTimeoutMillis: 30000,
    // Tiempo máximo de espera para obtener una conexión del pool
    connectionTimeoutMillis: 5000,
  };
}

// 2. Instanciación del Pool
export const pool = new Pool(dbConfig);

// 3. Evento informativo: cuando un cliente nuevo se conecta al pool
pool.on('connect', () => {
  // Conexión exitosa al pool
});

// 4. Manejo de errores imprevistos en clientes inactivos
pool.on('error', (err: Error) => {
  console.error('🔴 [PostgreSQL] Error inesperado en cliente inactivo del pool:', err);
  process.exit(-1);
});

/**
 * Función auxiliar para verificar la conectividad con la base de datos al iniciar el servidor.
 */
export const testDatabaseConnection = async (): Promise<boolean> => {
  try {
    const client = await pool.connect();
    const result = await client.query('SELECT NOW() as current_time, current_database() as db_name');

    // Auto-migración idempotente de columnas, tablas y fotos iniciales
    try {
      await client.query(`
        DO $$
        BEGIN
          IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'participa') THEN
            ALTER TABLE participa ADD COLUMN IF NOT EXISTS calificacion SMALLINT;
            ALTER TABLE participa ADD COLUMN IF NOT EXISTS justificada BOOLEAN DEFAULT FALSE;
            BEGIN
              ALTER TABLE participa ALTER COLUMN justificada DROP NOT NULL;
            EXCEPTION WHEN OTHERS THEN NULL;
            END;
            BEGIN
              ALTER TABLE participa ALTER COLUMN justificada SET DEFAULT FALSE;
            EXCEPTION WHEN OTHERS THEN NULL;
            END;
          END IF;
          IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'voluntario') THEN
            ALTER TABLE voluntario ADD COLUMN IF NOT EXISTS bloqueado BOOLEAN NOT NULL DEFAULT FALSE;
            ALTER TABLE voluntario ADD COLUMN IF NOT EXISTS motivo_bloqueo TEXT;
            ALTER TABLE voluntario ADD COLUMN IF NOT EXISTS tipo_bloqueo VARCHAR(20);
          END IF;
          IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'donacion_recojo') THEN
            ALTER TABLE donacion_recojo ADD COLUMN IF NOT EXISTS fecha_programada DATE;
            ALTER TABLE donacion_recojo ADD COLUMN IF NOT EXISTS hora_inicio TIME;
            ALTER TABLE donacion_recojo ADD COLUMN IF NOT EXISTS hora_fin TIME;
            UPDATE donacion_recojo
            SET fecha_programada = COALESCE(fecha_programada, CURRENT_DATE),
                hora_inicio = COALESCE(hora_inicio, TIME '09:00'),
                hora_fin = COALESCE(hora_fin, TIME '18:00')
            WHERE fecha_programada IS NULL OR hora_inicio IS NULL OR hora_fin IS NULL;
            ALTER TABLE donacion_recojo ALTER COLUMN fecha_programada SET NOT NULL;
            ALTER TABLE donacion_recojo ALTER COLUMN hora_inicio SET NOT NULL;
            ALTER TABLE donacion_recojo ALTER COLUMN hora_fin SET NOT NULL;
            IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_recojo_horario') THEN
              ALTER TABLE donacion_recojo ADD CONSTRAINT chk_recojo_horario CHECK (hora_fin > hora_inicio);
            END IF;
            CREATE INDEX IF NOT EXISTS idx_recojo_disponibilidad
              ON donacion_recojo(fecha_programada, hora_inicio, hora_fin, estado_recojo);
          END IF;
        END $$;

        CREATE TABLE IF NOT EXISTS notificacion_usuario (
          id_notificacion BIGSERIAL PRIMARY KEY,
          id_usuario      INT NOT NULL REFERENCES usuario(id_usuario) ON DELETE CASCADE,
          tipo            VARCHAR(40)  NOT NULL,
          titulo          VARCHAR(180) NOT NULL,
          mensaje         TEXT         NOT NULL,
          entidad         VARCHAR(40),
          id_entidad      INT,
          leida           BOOLEAN      NOT NULL DEFAULT FALSE,
          fecha_creacion  TIMESTAMP    NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz'),
          fecha_lectura   TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_notif_usuario_bandeja
          ON notificacion_usuario (id_usuario, leida, fecha_creacion DESC);
        CREATE INDEX IF NOT EXISTS idx_notif_usuario_tipo_entidad
          ON notificacion_usuario (tipo, entidad, id_entidad);

        CREATE TABLE IF NOT EXISTS actividad_foto (
          id_foto                 SERIAL PRIMARY KEY,
          id_actividad            INT NOT NULL REFERENCES actividad(id_actividad) ON DELETE CASCADE,
          nombre_original         VARCHAR(255) NOT NULL,
          clave_almacenamiento    VARCHAR(500) NOT NULL UNIQUE,
          mime_type               VARCHAR(80)  NOT NULL
                                  CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
          tamanio_bytes           INT NOT NULL CHECK (tamanio_bytes > 0 AND tamanio_bytes <= 5242880),
          subido_por_usuario_id   INT NOT NULL REFERENCES usuario(id_usuario) ON DELETE RESTRICT,
          fecha_subida            TIMESTAMP NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz')
        );
        CREATE INDEX IF NOT EXISTS idx_actividad_foto_actividad
          ON actividad_foto(id_actividad);
      `);

      // Seed idempotente de fotos iniciales locales para actividades existentes que aún no tengan foto
      const fs = await import('fs/promises');
      const path = await import('path');
      const storageDir = path.resolve(process.cwd(), 'storage', 'actividades');
      const { rows: actsSinFoto } = await client.query(`
        SELECT a.id_actividad, a.creado_por_usuario_id
        FROM actividad a
        WHERE a.id_actividad BETWEEN 1 AND 19
          AND NOT EXISTS (SELECT 1 FROM actividad_foto f WHERE f.id_actividad = a.id_actividad)
      `);
      for (const row of actsSinFoto) {
        const idAct = Number(row.id_actividad);
        const clave = `seed-actividad-${idAct}.png`;
        const ruta = path.join(storageDir, clave);
        try {
          const stat = await fs.stat(ruta);
          if (stat.isFile() && stat.size > 0) {
            await client.query(
              `INSERT INTO actividad_foto (id_actividad, nombre_original, clave_almacenamiento, mime_type, tamanio_bytes, subido_por_usuario_id)
               VALUES ($1, $2, $3, 'image/png', $4, $5)
               ON CONFLICT (clave_almacenamiento) DO NOTHING`,
              [idAct, `actividad-${idAct}.png`, clave, stat.size, Number(row.creado_por_usuario_id) || 1]
            );
          }
        } catch {
          // Si el archivo seed no existe en disco en este entorno, omitir sin romper arranque
        }
      }

      // Backfill idempotente: vincular actividades de donación con su campaña (si la donación tiene campana_id)
      await client.query(`
        UPDATE actividad a
        SET tipo_actividad = 'CAMPANA'
        FROM donacion d
        WHERE a.id_donacion = d.id_donacion
          AND d.campana_id IS NOT NULL
          AND a.solicitud_ayuda_id IS NULL
          AND a.tipo_actividad = 'INVENTARIO'
          AND a.estado <> 'Cancelada'
      `);
      await client.query(`
        INSERT INTO actividad_campana (id_actividad, id_campana)
        SELECT a.id_actividad, d.campana_id
        FROM actividad a
        JOIN donacion d ON d.id_donacion = a.id_donacion
        WHERE d.campana_id IS NOT NULL
          AND a.solicitud_ayuda_id IS NULL
          AND a.estado <> 'Cancelada'
        ON CONFLICT DO NOTHING
      `);

      // Backfill idempotente: actividades vinculadas a donaciones sin foto reciben las fotos de la donación o una portada local inicial
      const { rows: actsDonSinFoto } = await client.query(`
        SELECT a.id_actividad, a.id_donacion, a.creado_por_usuario_id
        FROM actividad a
        WHERE a.id_donacion IS NOT NULL
          AND a.estado <> 'Cancelada'
          AND NOT EXISTS (SELECT 1 FROM actividad_foto f WHERE f.id_actividad = a.id_actividad)
      `);
      if (actsDonSinFoto.length > 0) {
        await fs.mkdir(storageDir, { recursive: true });
        const donDir = path.resolve(process.cwd(), 'storage', 'donaciones');
        const crypto = await import('crypto');

        for (const row of actsDonSinFoto) {
          const idAct = Number(row.id_actividad);
          const idDon = Number(row.id_donacion);
          const creadorId = Number(row.creado_por_usuario_id) || 1;
          let copiada = false;

          const { rows: fotosDon } = await client.query(
            `SELECT nombre_original, clave_almacenamiento, mime_type, tamanio_bytes, subido_por_usuario_id
             FROM donacion_fotos
             WHERE id_donacion = $1
             ORDER BY fecha_subida ASC, id_foto ASC`,
            [idDon]
          );
          for (const fd of fotosDon) {
            try {
              const ext = fd.mime_type === 'image/jpeg' ? '.jpg' : fd.mime_type === 'image/webp' ? '.webp' : '.png';
              const nuevaClave = `${crypto.randomUUID()}${ext}`;
              await fs.copyFile(path.join(donDir, fd.clave_almacenamiento), path.join(storageDir, nuevaClave));
              await client.query(
                `INSERT INTO actividad_foto (id_actividad, nombre_original, clave_almacenamiento, mime_type, tamanio_bytes, subido_por_usuario_id)
                 VALUES ($1, $2, $3, $4, $5, $6)`,
                [idAct, fd.nombre_original, nuevaClave, fd.mime_type, Number(fd.tamanio_bytes), Number(fd.subido_por_usuario_id) || creadorId]
              );
              copiada = true;
            } catch {
              // Si falta el archivo físico en donaciones, continuar con fallback
            }
          }

          if (!copiada) {
            for (const nombreSeed of ['seed-actividad-4.png', 'seed-actividad-1.png', 'seed-actividad-2.png']) {
              try {
                const rutaSeed = path.join(storageDir, nombreSeed);
                const st = await fs.stat(rutaSeed);
                if (st.isFile() && st.size > 0) {
                  const nuevaClave = `${crypto.randomUUID()}.png`;
                  await fs.copyFile(rutaSeed, path.join(storageDir, nuevaClave));
                  await client.query(
                    `INSERT INTO actividad_foto (id_actividad, nombre_original, clave_almacenamiento, mime_type, tamanio_bytes, subido_por_usuario_id)
                     VALUES ($1, $2, $3, 'image/png', $4, $5)`,
                    [idAct, 'recojo-domicilio-predeterminada.png', nuevaClave, st.size, creadorId]
                  );
                  break;
                }
              } catch {
                // Probar siguiente candidata
              }
            }
          }
        }
      }
    } catch (migError) {
      console.warn('⚠️ [PostgreSQL] Nota: no se pudieron verificar migraciones automáticas:', (migError as Error).message);
    }

    client.release(); // Siempre liberar el cliente de vuelta al pool
    console.log(`✅ [PostgreSQL] Conexión exitosa a la base de datos '${result.rows[0].db_name}'`);
    return true;
  } catch (error) {
    console.error('⚠️ [PostgreSQL] No se pudo conectar a la base de datos:', (error as Error).message);
    console.info('💡 Asegúrate de tener levantado Docker con: docker compose up -d db');
    return false;
  }
};
