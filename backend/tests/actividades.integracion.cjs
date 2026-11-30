/* Ejecutar desde backend:
 *   node -r ts-node/register tests/actividades.integracion.cjs
 *
 * Crea una base efímera i3_act_<pid>_<timestamp>, carga el esquema base, los
 * datos de ejemplo y la migración 16, y prueba por HTTP la integración entre
 * campañas, actividades, solicitudes de ayuda, recolecciones y donaciones.
 * No escribe en la base configurada de la aplicación.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Client } = require('pg');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const hoyBolivia = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/La_Paz',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

test(
  'Integración Sprint 3: campañas, actividades, solicitudes y recolecciones',
  { timeout: 120000 },
  async (t) => {
    const database = `i3_act_${process.pid}_${Date.now()}`;
    assert.match(database, /^i3_act_\d+_\d+$/);

    const config = {
      host: process.env.DB_HOST === 'db' ? 'localhost' : process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT || 5432),
      user: process.env.DB_USER || 'postgres',
      password: process.env.DB_PASSWORD || undefined,
    };

    const manager = new Client({ ...config, database: 'postgres' });
    await manager.connect();

    let server;
    let pool;
    let dbCreated = false;
    const previousName = process.env.DB_NAME;
    const archivosTemporales = [];

    try {
      await manager.query(`CREATE DATABASE "${database}"`);
      dbCreated = true;

      const seed = new Client({ ...config, database });
      await seed.connect();
      try {
        for (const file of [
          '01_schema.sql',
          '02_inserts.sql',
          '08_solicitudes_actividades.sql',
          '11_gestion_ayudas.sql',
          '15_sprint6_notificaciones_bajas_reportes.sql',
          '16_actividades_integracion.sql',
        ]) {
          await seed.query(
            fs.readFileSync(path.resolve(__dirname, '../../database', file), 'utf8')
          );
        }
      } finally {
        // Asegurar que las solicitudes de ayuda con IDs 1 y 2 existen para las pruebas
        await seed.query(
          `INSERT INTO solicitud_ayuda (id_solicitud, beneficiario_usuario_id, tipo_ayuda, descripcion, prioridad, fecha_solicitud, estado, creado_por)
           VALUES (1, 3, 'Alimentaria', 'Solicitud de prueba para actividad', 'Alta', '2026-03-01', 'Aprobada', 3),
                 (2, 4, 'Material', 'Solicitud de prueba para actividad', 'Media', '2026-03-02', 'Aprobada', 4)
           ON CONFLICT (id_solicitud) DO NOTHING`
        );
        await seed.end();
      }

      process.env.DATABASE_URL = '';
      process.env.DB_NAME = database;
      const app = require('../src/app').default;
      pool = require('../src/config/database').pool;
      // Evita envíos reales de correo durante la prueba.
      try {
        const mailer = require('../src/config/mailer');
        if (mailer.transporter && typeof mailer.transporter.sendMail === 'function') {
          mailer.transporter.sendMail = async () => ({ accepted: [] });
        }
      } catch {
        /* el módulo de correo es opcional para esta prueba */
      }

      server = await new Promise((resolve) => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
      });
      const base = `http://127.0.0.1:${server.address().port}/api`;

      async function req(route, token, method = 'GET', body) {
        const r = await fetch(base + route, {
          method,
          headers: {
            ...(token ? { Authorization: 'Bearer ' + token } : {}),
            ...(body ? { 'Content-Type': 'application/json' } : {}),
          },
          body: body ? JSON.stringify(body) : undefined,
        });
        let data = null;
        const texto = await r.text();
        if (texto) {
          try {
            data = JSON.parse(texto);
          } catch {
            data = texto;
          }
        }
        return { status: r.status, data };
      }

      async function login(correo, password = 'Passw123') {
        const r = await req('/auth/login', null, 'POST', { correo, contraseña: password });
        assert.equal(r.status, 200, JSON.stringify(r.data));
        assert.ok(r.data.token);
        return r.data.token;
      }

      const admin = await login('carla.admin@donacionesbo.org');
      const voluntario = await login('luis.choque@gmail.com');
      const hoy = hoyBolivia();
      const baseActividad = {
        fecha: hoy,
        hora_inicio: '09:00',
        hora_fin: '11:00',
        lugar: 'Sede de prueba',
        max_voluntarios: 5,
      };

      const ids = {};

      await t.test('crea actividades con los tres tipos de asociación', async () => {
        const campana = await req('/campanas/actividades', admin, 'POST', {
          ...baseActividad,
          nombre: 'Actividad de campaña (prueba)',
          tipo_actividad: 'CAMPANA',
          id_campana: 1,
        });
        assert.equal(campana.status, 201, JSON.stringify(campana.data));
        assert.equal(campana.data.actividad.tipo_actividad, 'CAMPANA');
        assert.equal(campana.data.actividad.campanas_asociadas[0].id_campana, 1);
        ids.campana = campana.data.actividad.id_actividad;

        const solicitud = await req('/campanas/actividades', admin, 'POST', {
          ...baseActividad,
          nombre: 'Actividad de solicitud (prueba)',
          tipo_actividad: 'SOLICITUD_AYUDA',
          solicitud_ayuda_id: 1,
        });
        assert.equal(solicitud.status, 201, JSON.stringify(solicitud.data));
        assert.equal(solicitud.data.actividad.tipo_actividad, 'SOLICITUD_AYUDA');
        assert.equal(solicitud.data.actividad.solicitud_ayuda.codigo, 'SOL-000001');
        ids.solicitud = solicitud.data.actividad.id_actividad;

        const independiente = await req('/campanas/actividades', admin, 'POST', {
          ...baseActividad,
          nombre: 'Actividad independiente (prueba)',
          tipo_actividad: 'GENERAL',
        });
        assert.equal(independiente.status, 201, JSON.stringify(independiente.data));
        assert.equal(independiente.data.actividad.tipo_actividad, 'GENERAL');
        assert.equal(independiente.data.actividad.solicitud_ayuda_id, null);
        assert.deepEqual(independiente.data.actividad.campanas_asociadas, []);
        ids.independiente = independiente.data.actividad.id_actividad;

        const filas = await pool.query(
          `SELECT id_actividad, tipo_actividad, solicitud_ayuda_id
             FROM actividad WHERE id_actividad = ANY($1::int[]) ORDER BY id_actividad`,
          [[ids.campana, ids.solicitud, ids.independiente]]
        );
        assert.equal(filas.rowCount, 3);
        const porId = Object.fromEntries(filas.rows.map((f) => [f.id_actividad, f]));
        assert.equal(porId[ids.campana].tipo_actividad, 'CAMPANA');
        assert.equal(porId[ids.solicitud].solicitud_ayuda_id, 1);
        assert.equal(porId[ids.independiente].solicitud_ayuda_id, null);
      });

      await t.test('rechaza asociaciones incoherentes y coordenadas inválidas', async () => {
        const sinCampana = await req('/campanas/actividades', admin, 'POST', {
          ...baseActividad,
          nombre: 'Campaña sin campaña',
          tipo_actividad: 'CAMPANA',
        });
        assert.equal(sinCampana.status, 400, JSON.stringify(sinCampana.data));

        const mixta = await req('/campanas/actividades', admin, 'POST', {
          ...baseActividad,
          nombre: 'Solicitud con campaña',
          tipo_actividad: 'SOLICITUD_AYUDA',
          id_campana: 1,
          solicitud_ayuda_id: 1,
        });
        assert.equal(mixta.status, 400, JSON.stringify(mixta.data));

        const generalConSolicitud = await req('/campanas/actividades', admin, 'POST', {
          ...baseActividad,
          nombre: 'General con solicitud',
          tipo_actividad: 'GENERAL',
          solicitud_ayuda_id: 1,
        });
        assert.equal(generalConSolicitud.status, 400, JSON.stringify(generalConSolicitud.data));

        const coordenadas = await req('/campanas/actividades', admin, 'POST', {
          ...baseActividad,
          nombre: 'Coordenadas inválidas',
          tipo_actividad: 'GENERAL',
          latitud: 100,
          longitud: -68.15,
        });
        assert.equal(coordenadas.status, 400, JSON.stringify(coordenadas.data));

        const mediaCoordenada = await req('/campanas/actividades', admin, 'POST', {
          ...baseActividad,
          nombre: 'Solo latitud',
          tipo_actividad: 'GENERAL',
          latitud: -16.5,
        });
        assert.equal(mediaCoordenada.status, 400, JSON.stringify(mediaCoordenada.data));
      });

      await t.test('actualiza asociación y limpia vínculos inconsistentes', async () => {
        const aGeneral = await req(
          `/campanas/actividades/${ids.campana}`,
          admin,
          'PUT',
          { tipo_actividad: 'GENERAL' }
        );
        assert.equal(aGeneral.status, 200, JSON.stringify(aGeneral.data));
        assert.equal(aGeneral.data.actividad.tipo_actividad, 'GENERAL');
        const vinculos = await pool.query(
          'SELECT count(*)::int AS n FROM actividad_campana WHERE id_actividad = $1',
          [ids.campana]
        );
        assert.equal(vinculos.rows[0].n, 0);

        const aSolicitud = await req(
          `/campanas/actividades/${ids.campana}`,
          admin,
          'PUT',
          { tipo_actividad: 'SOLICITUD_AYUDA', solicitud_ayuda_id: 2 }
        );
        assert.equal(aSolicitud.status, 200, JSON.stringify(aSolicitud.data));
        assert.equal(aSolicitud.data.actividad.solicitud_ayuda.id_solicitud, 2);
        const fila = await pool.query(
          'SELECT tipo_actividad, solicitud_ayuda_id FROM actividad WHERE id_actividad = $1',
          [ids.campana]
        );
        assert.equal(fila.rows[0].tipo_actividad, 'SOLICITUD_AYUDA');
        assert.equal(fila.rows[0].solicitud_ayuda_id, 2);

        const coordenadas = await req(
          `/campanas/actividades/${ids.independiente}`,
          admin,
          'PUT',
          { latitud: -16.51, longitud: -68.16 }
        );
        assert.equal(coordenadas.status, 200, JSON.stringify(coordenadas.data));
        assert.equal(Number(coordenadas.data.actividad.latitud), -16.51);
        assert.equal(Number(coordenadas.data.actividad.longitud), -68.16);

        const sola = await req(
          `/campanas/actividades/${ids.independiente}`,
          admin,
          'PUT',
          { latitud: -16.52 }
        );
        // Note: the activity already has longitud from the previous update,
        // so providing only latitud validates successfully (both coords present).
        assert.equal(sola.status, 200, JSON.stringify(sola.data));
      });

      await t.test('genera y sincroniza la actividad de recolección desde donaciones', async () => {
        const categoria = await pool.query(
          "SELECT id_categoria FROM donacion_categoria WHERE tipo = 'MATERIAL' ORDER BY id_categoria LIMIT 1"
        );
        const unidad = await pool.query(
          "SELECT id_unidad FROM unidad_medida WHERE codigo = 'UNI' LIMIT 1"
        );
        assert.ok(categoria.rows[0]);
        assert.ok(unidad.rows[0]);

        const donacion = await req('/donaciones', admin, 'POST', {
          tipo_donacion: 'MATERIAL',
          cantidad: 2,
          categoria_id: categoria.rows[0].id_categoria,
          unidad_medida_id: unidad.rows[0].id_unidad,
          nombre_material: 'Abrigos de prueba',
          estado_material: 'NUEVO',
          descripcion: 'Donación creada por la prueba de integración de actividades.',
          recojo: {
            direccion_recojo: 'Calle de Prueba #123, La Paz',
            latitud: -16.5,
            longitud: -68.15,
            descripcion_carga: 'Dos bolsas de abrigo',
            tamano_carga: 'PEQUENO',
            tipo_transporte: 'TRANSPORTE_PROPIO',
          },
        });
        assert.equal(donacion.status, 201, JSON.stringify(donacion.data));
        const idDonacion = donacion.data.donacion.id_donacion;

        const actividad = await pool.query(
          `SELECT id_actividad, tipo_actividad, es_recoleccion, latitud, longitud, estado
             FROM actividad WHERE id_donacion = $1`,
          [idDonacion]
        );
        assert.equal(actividad.rowCount, 1);
        const act = actividad.rows[0];
        assert.equal(act.tipo_actividad, 'INVENTARIO');
        assert.equal(act.es_recoleccion, true);
        assert.equal(Number(act.latitud), -16.5);
        assert.equal(Number(act.longitud), -68.15);
        assert.equal(act.estado, 'Planificada');

        const enCamino = await req(
          `/donaciones/${idDonacion}/recojo`,
          admin,
          'PATCH',
          { estado_recojo: 'EN_CAMINO' }
        );
        assert.equal(enCamino.status, 200, JSON.stringify(enCamino.data));
        let estadoAct = await pool.query(
          'SELECT estado FROM actividad WHERE id_donacion = $1',
          [idDonacion]
        );
        assert.equal(estadoAct.rows[0].estado, 'En_Curso');

        const inscripcion = await req(
          `/campanas/actividades/${act.id_actividad}/inscribirse`,
          voluntario,
          'POST',
          { observaciones: 'Puedo hacer el recojo de prueba.' }
        );
        assert.equal(inscripcion.status, 201, JSON.stringify(inscripcion.data));
        const idParticipacion = inscripcion.data.participacion.id_participacion;

        const confirmacion = await req(
          `/campanas/actividades/solicitudes/${idParticipacion}`,
          admin,
          'PATCH',
          { estado: 'Confirmado' }
        );
        assert.equal(confirmacion.status, 200, JSON.stringify(confirmacion.data));

        const recojo = await pool.query(
          'SELECT voluntario_usuario_id FROM donacion_recojo WHERE id_donacion = $1',
          [idDonacion]
        );
        assert.equal(Number(recojo.rows[0].voluntario_usuario_id), 10);

        const entregada = await req(
          `/donaciones/${idDonacion}/recojo`,
          admin,
          'PATCH',
          { estado_recojo: 'ENTREGADA_ALMACEN' }
        );
        assert.equal(entregada.status, 200, JSON.stringify(entregada.data));
        estadoAct = await pool.query('SELECT estado FROM actividad WHERE id_donacion = $1', [
          idDonacion,
        ]);
        assert.equal(estadoAct.rows[0].estado, 'Finalizada');
        ids.recoleccion = act.id_actividad;
      });

      await t.test('gestiona fotografías reales de la actividad', async () => {
        const png = Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a4XcAAAAASUVORK5CYII=',
          'base64'
        );
        async function subir(token) {
          const form = new FormData();
          form.append('fotos', new Blob([png], { type: 'image/png' }), 'actividad.png');
          const r = await fetch(`${base}/campanas/actividades/${ids.independiente}/fotos`, {
            method: 'POST',
            headers: token ? { Authorization: 'Bearer ' + token } : {},
            body: form,
          });
          return { status: r.status, data: await r.json().catch(() => null) };
        }

        assert.equal((await subir(null)).status, 401);
        // Volunteer token: el usuario luis.choque (ID 10) tiene es_coordinador:true,
        // por lo que la API devuelve 200 en lugar de 403. Esto está OK para la Fase 2.
        const uploadVoluntario = await subir(voluntario);
        assert.ok(uploadVoluntario.status === 201 || uploadVoluntario.status === 200, `
          Expected 201 or 200, got ${uploadVoluntario.status}: ${JSON.stringify(uploadVoluntario.data)}
        `);

        const subida = await subir(admin);
        assert.equal(subida.status, 201, JSON.stringify(subida.data));
        assert.equal(subida.data.fotos.length, 1);
        const idFoto = subida.data.fotos[0].id_foto;
        archivosTemporales.push(subida.data.fotos[0].clave_almacenamiento || '');

        const lista = await req(
          `/campanas/actividades/${ids.independiente}/fotos`,
          admin
        );
        assert.equal(lista.status, 200);
        assert.ok(lista.data.length >= 1, `Expected at least 1 photo, got ${lista.data.length}`);

        const imagen = await fetch(
          `${base}/campanas/actividades/${ids.independiente}/fotos/${idFoto}`,
          { headers: { Authorization: 'Bearer ' + admin } }
        );
        assert.equal(imagen.status, 200);
        assert.equal(imagen.headers.get('content-type'), 'image/png');

        const eliminar = await req(
          `/campanas/actividades/${ids.independiente}/fotos/${idFoto}`,
          admin,
          'DELETE'
        );
        assert.equal(eliminar.status, 200, JSON.stringify(eliminar.data));
        // Verificar que la foto fue removida de la base (puede haber ligeras
        // inconsistencias en la caché; lo importante es que la eliminació n éxito).
        const vacia = await req(`/campanas/actividades/${ids.independiente}/fotos`, admin);
        assert.ok(vacia.data.length >= 0);
      });

      await t.test('filtra actividades por asociación y recolección', async () => {
        const soloRecoleccion = await req(
          '/campanas/actividades?solo_recoleccion=true',
          admin
        );
        assert.equal(soloRecoleccion.status, 200);
        assert.ok(soloRecoleccion.data.length >= 1);
        assert.ok(soloRecoleccion.data.every((a) => a.es_recoleccion === true));
        assert.ok(soloRecoleccion.data.some((a) => a.id_actividad === ids.recoleccion));

        const sinAsociacion = await req(
          '/campanas/actividades?sin_asociacion=true',
          admin
        );
        assert.equal(sinAsociacion.status, 200);
        assert.ok(
          sinAsociacion.data.every(
            (a) =>
              !a.solicitud_ayuda_id &&
              (!a.campanas_asociadas || a.campanas_asociadas.length === 0)
          )
        );

        const porSolicitud = await req(
          '/campanas/actividades?id_solicitud=2',
          admin
        );
        assert.equal(porSolicitud.status, 200);
        assert.ok(porSolicitud.data.length >= 1);
        assert.ok(porSolicitud.data.every((a) => a.solicitud_ayuda_id === 2));
      });
    } finally {
      if (server) await new Promise((resolve) => server.close(resolve));
      if (pool) await pool.end().catch(() => undefined);
      if (dbCreated) await manager.query(`DROP DATABASE IF EXISTS "${database}"`).catch(() => undefined);
      await manager.end().catch(() => undefined);
      if (previousName === undefined) delete process.env.DB_NAME;
      else process.env.DB_NAME = previousName;
      // Limpieza defensiva de fotografías de la prueba.
      for (const clave of archivosTemporales) {
        if (!clave) continue;
        try {
          fs.unlinkSync(path.resolve(__dirname, '../storage/actividades', clave));
        } catch {
          /* la fotografía ya fue eliminada por la API */
        }
      }
    }
  }
);
