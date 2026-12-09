/* Ejecutar desde backend: node -r ts-node/register tests/ayudas.integration.cjs
 * Crea y elimina exclusivamente una base efímera i5_test_<pid>_<timestamp>.
 * No escribe en la base configurada de la aplicación.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Client } = require('pg');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

test(
  'Iteración 5: integración HTTP, persistencia y aislamiento',
  { timeout: 90000 },
  async (t) => {
    const database = `i5_test_${process.pid}_${Date.now()}`;
    assert.match(database, /^i5_test_\d+_\d+$/);
    const config = {
      host: process.env.DB_HOST === 'db' ? 'localhost' : process.env.DB_HOST,
      port: Number(process.env.DB_PORT || 5432),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
    };
    const manager = new Client({ ...config, database: 'postgres' });
    await manager.connect();
    let server,
      pool,
      transporter,
      dbCreated = false;
    const previousName = process.env.DB_NAME;
    try {
      await manager.query(`CREATE DATABASE "${database}"`);
      dbCreated = true;
      const seed = new Client({ ...config, database });
      await seed.connect();
      try {
        for (const file of ['schemas.sql', 'inserts.sql']) {
          await seed.query(
            fs.readFileSync(path.resolve(__dirname, '../../database', file), 'utf8'),
          );
        }
        await seed.query(`
          DELETE FROM apoyo_evidencia;
          DELETE FROM solicitud_ayuda_adjunto;
          DELETE FROM apoyo_historial;
          DELETE FROM apoya_a;
          DELETE FROM evaluacion_ayuda;
          UPDATE asignacion_donacion SET solicitud_ayuda_id = NULL;
          DELETE FROM solicitud_ayuda;
          DELETE FROM beneficiario_solicitud_documento;
          DELETE FROM beneficiario_ayuda_ficha WHERE id_usuario NOT IN (3, 4, 5);
          DELETE FROM beneficiario WHERE id_usuario NOT IN (3, 4, 5);
        `);
      } finally {
        await seed.end();
      }
      process.env.DATABASE_URL = '';
      process.env.DB_NAME = database;
      const app = require('../src/app').default;
      pool = require('../src/config/database').pool;
      transporter = require('../src/config/mailer').transporter;
      server = await new Promise((resolve) => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
      });
      const base = `http://127.0.0.1:${server.address().port}/api`;
      const png = Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a4XcAAAAASUVORK5CYII=',
        'base64',
      );
      async function subirFoto(token, id, contenido = png, mime = 'image/png') {
        const form = new FormData();
        if (contenido !== null)
          form.append(
            'foto',
            new Blob([contenido], { type: mime }),
            'entrega.png',
          );
        form.append('descripcion', 'Fotografía de la entrega de prueba.');
        const r = await fetch(`${base}/ayudas/apoyos/${id}/evidencias`, {
          method: 'POST',
          headers: token ? { Authorization: 'Bearer ' + token } : {},
          body: form,
        });
        return { status: r.status, data: await r.json() };
      }
      async function req(route, token, method = 'GET', body) {
        const r = await fetch(base + route, {
          method,
          headers: {
            ...(token ? { Authorization: 'Bearer ' + token } : {}),
            ...(body ? { 'Content-Type': 'application/json' } : {}),
          },
          body: body ? JSON.stringify(body) : undefined,
        });
        const data = await r.json();
        return { status: r.status, data };
      }
      async function login(correo, password = 'Passw123') {
        const r = await req('/auth/login', null, 'POST', {
          correo,
          contraseña: password,
        });
        assert.equal(r.status, 200, JSON.stringify(r.data));
        assert.ok(r.data.token);
        return r.data.token;
      }
      const admin = await login('carla.admin@donacionesbo.org'),
        rosa = await login('rosa.chambi@gmail.com'),
        hector = await login('hector.poma@gmail.com'),
        donante = await login('diego.ramirez@gmail.com');
      const today = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/La_Paz',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date());
      const tomorrow = new Date(Date.parse(today + 'T12:00:00Z') + 86400000)
        .toISOString()
        .slice(0, 10);
      await pool.query(
        "UPDATE actividad SET estado='Cancelada' WHERE id_actividad=2",
      );
      await pool.query(
        'UPDATE asignacion_donacion SET beneficiario_usuario_id=3 WHERE id_asignacion=2',
      );
      const fichaBase = (await req('/ayudas/beneficiarios', admin)).data.find(
        (f) => f.id_usuario === 3,
      );
      const ficha = {
        ...fichaBase,
        tipo_documento_complementario: 'Otro',
      };
      const fotoPerfil =
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a4XcAAAAASUVORK5CYII=';
      let nuevaFicha, solicitud, apoyo, adjunto;
      await t.test(
        'requiere autenticación y limita al beneficiario a su ficha',
        async () => {
          assert.equal((await req('/ayudas/beneficiarios')).status, 401);
          assert.equal(
            (await req('/ayudas/beneficiarios', donante)).status,
            403,
          );
          const r = await req('/ayudas/beneficiarios', rosa);
          assert.equal(r.status, 200);
          assert.deepEqual(
            r.data.map((f) => f.id_usuario),
            [3],
          );
          assert.equal(
            (await req('/ayudas/beneficiarios/5', rosa, 'PUT', ficha)).status,
            404,
          );
          assert.equal(
            (
              await req('/ayudas/beneficiarios/3', rosa, 'PUT', {
                ...ficha,
                estado: 'Rechazado',
              })
            ).status,
            403,
          );
        },
      );
      await t.test(
        'documento duplicado revierte también la creación de cuenta',
        async () => {
          const before = Number(
            (await pool.query('SELECT count(*) n FROM usuario')).rows[0].n,
          );
          const r = await req('/ayudas/beneficiarios', admin, 'POST', {
            ...ficha,
            correo: 'duplicado@example.test',
            password: 'Prueba123',
          });
          assert.equal(r.status, 400, JSON.stringify(r.data));
          assert.equal(
            Number(
              (await pool.query('SELECT count(*) n FROM usuario')).rows[0].n,
            ),
            before,
          );
        },
      );
      await t.test(
        'registra ficha nueva e inicia sesión con su cuenta',
        async () => {
          const r = await req('/ayudas/beneficiarios', admin, 'POST', {
            ...ficha,
            nombre: 'Prueba',
            apellido: 'Beneficiaria',
            tipo_documento_complementario: 'Otro',
            foto_perfil: fotoPerfil,
            documento: '987654321',
            correo: 'beneficiaria@example.test',
            password: 'Prueba123',
          });
          assert.equal(r.status, 201, JSON.stringify(r.data));
          nuevaFicha = r.data;
          assert.equal(nuevaFicha.estado, 'Verificado');
          const token = await login('beneficiaria@example.test', 'Prueba123');
          const edit = await req(
            `/ayudas/beneficiarios/${nuevaFicha.id_usuario}`,
            token,
            'PUT',
            { ...nuevaFicha, documento: '987654322' },
          );
          assert.equal(edit.status, 200, JSON.stringify(edit.data));
          assert.equal(edit.data.estado, 'Pendiente');
          assert.equal(
            (
              await req(
                `/ayudas/beneficiarios/${nuevaFicha.id_usuario}`,
                token,
                'PUT',
                { ...edit.data, estado: 'Verificado' },
              )
            ).status,
            403,
          );
        },
      );
      await t.test(
        'vincula cuenta existente sin eliminar su rol de donante',
        async () => {
          const r = await req('/ayudas/beneficiarios', admin, 'POST', {
            ...ficha,
            nombre: 'Diego',
            apellido: 'Ramirez Soto',
            tipo_documento_complementario: 'Otro',
            foto_perfil: fotoPerfil,
            documento: '987654323',
            correo: 'diego.ramirez@gmail.com',
            usuario_existente_id: 6,
          });
          assert.equal(r.status, 201, JSON.stringify(r.data));
          assert.equal(r.data.id_usuario, 6);
          assert.equal(
            (await pool.query('SELECT 1 FROM donante WHERE id_usuario=6'))
              .rowCount,
            1,
          );
        },
      );
      await t.test('valida solicitud, titular y fecha real', async () => {
        const d = {
          beneficiario_usuario_id: 3,
          tipo_ayuda: 'Alimentaria',
          descripcion: 'Apoyo alimentario para la familia de prueba.',
          prioridad: 'Alta',
          fecha_solicitud: today,
        };
        assert.equal(
          (
            await req('/ayudas/solicitudes', rosa, 'POST', {
              ...d,
              beneficiario_usuario_id: 5,
            })
          ).status,
          403,
        );
        assert.equal(
          (
            await req('/ayudas/solicitudes', rosa, 'POST', {
              ...d,
              fecha_solicitud: tomorrow,
            })
          ).status,
          400,
        );
        assert.equal(
          (
            await req('/ayudas/solicitudes', rosa, 'POST', {
              ...d,
              descripcion: ' ',
            })
          ).status,
          400,
        );
        const r = await req('/ayudas/solicitudes', rosa, 'POST', d);
        assert.equal(r.status, 201, JSON.stringify(r.data));
        solicitud = r.data;
        assert.equal(solicitud.estado, 'Pendiente');
        assert.equal(
          (await req(`/ayudas/solicitudes/${solicitud.id_solicitud}`, hector))
            .status,
          404,
        );
        assert.deepEqual((await req('/ayudas/solicitudes', hector)).data, []);
      });
      await t.test(
        'adjuntos privados: rechaza MIME falso y bloquea acceso de otro beneficiario',
        async () => {
          const upload = async (blob, name) => {
            const form = new FormData();
            form.append('archivos', blob, name);
            const r = await fetch(
              `${base}/ayudas/solicitudes/${solicitud.id_solicitud}/adjuntos`,
              {
                method: 'POST',
                headers: { Authorization: 'Bearer ' + rosa },
                body: form,
              },
            );
            return { status: r.status, data: await r.json() };
          };
          assert.equal(
            (
              await upload(
                new Blob(['<script>bad</script>'], { type: 'application/pdf' }),
                'falso.pdf',
              )
            ).status,
            400,
          );
          const r = await upload(
            new Blob(['%PDF-1.4\n%%EOF'], { type: 'application/pdf' }),
            'documento.pdf',
          );
          assert.equal(r.status, 201, JSON.stringify(r.data));
          adjunto = r.data[0];
          assert.equal(
            (
              await fetch(`${base}/ayudas/adjuntos/${adjunto.id_adjunto}`, {
                headers: { Authorization: 'Bearer ' + hector },
              })
            ).status,
            404,
          );
          const own = await fetch(
            `${base}/ayudas/adjuntos/${adjunto.id_adjunto}`,
            { headers: { Authorization: 'Bearer ' + rosa } },
          );
          assert.equal(own.status, 200);
          assert.match(own.headers.get('content-disposition'), /attachment/);
          solicitud = (
            await req(`/ayudas/solicitudes/${solicitud.id_solicitud}`, rosa)
          ).data;
          assert.equal(solicitud.version, 2);
        },
      );
      await t.test(
        'mantener pendiente registra observaciones y bloquea versiones antiguas',
        async () => {
          const d = {
            estado: 'Pendiente',
            observaciones: 'Adjuntar constancia adicional para la revisión.',
            revisada: true,
            evaluada: true,
            version: solicitud.version,
          };
          assert.equal(
            (
              await req(
                `/ayudas/solicitudes/${solicitud.id_solicitud}/evaluaciones`,
                rosa,
                'POST',
                d,
              )
            ).status,
            403,
          );
          const r = await req(
            `/ayudas/solicitudes/${solicitud.id_solicitud}/evaluaciones`,
            admin,
            'POST',
            d,
          );
          assert.equal(r.status, 200, JSON.stringify(r.data));
          solicitud = r.data;
          assert.equal(solicitud.evaluaciones.length, 1);
          assert.equal(
            (
              await req(
                `/ayudas/solicitudes/${solicitud.id_solicitud}/evaluaciones`,
                admin,
                'POST',
                d,
              )
            ).status,
            409,
          );
          const edit = await req(
            `/ayudas/solicitudes/${solicitud.id_solicitud}`,
            rosa,
            'PUT',
            {
              ...solicitud,
              descripcion:
                'Descripción ampliada con la información solicitada.',
            },
          );
          assert.equal(edit.status, 200, JSON.stringify(edit.data));
          solicitud = edit.data;
        },
      );
      await t.test(
        'no aprueba beneficiario pendiente y permite rechazar con motivo',
        async () => {
          const r = await req('/ayudas/solicitudes', hector, 'POST', {
            tipo_ayuda: 'Material',
            descripcion: 'Necesito ropa de abrigo para mi familia.',
            prioridad: 'Media',
            fecha_solicitud: today,
          });
          assert.equal(r.status, 201);
          const d = {
            estado: 'Aprobada',
            observaciones: 'Información revisada por el administrador.',
            revisada: true,
            evaluada: true,
            version: r.data.version,
          };
          assert.equal(
            (
              await req(
                `/ayudas/solicitudes/${r.data.id_solicitud}/evaluaciones`,
                admin,
                'POST',
                d,
              )
            ).status,
            400,
          );
          const rejected = await req(
            `/ayudas/solicitudes/${r.data.id_solicitud}/evaluaciones`,
            admin,
            'POST',
            { ...d, estado: 'Rechazada' },
          );
          assert.equal(rejected.status, 200);
          assert.equal(rejected.data.estado, 'Rechazada');
        },
      );
      await t.test(
        'exige aceptar individualmente los adjuntos antes de aprobar',
        async () => {
          const r = await req(
            `/ayudas/solicitudes/${solicitud.id_solicitud}/evaluaciones`,
            admin,
            'POST',
            {
              estado: 'Aprobada',
              observaciones: 'Documentación pendiente de revisión.',
              revisada: true,
              evaluada: true,
              version: solicitud.version,
            },
          );
          assert.equal(r.status, 400);
        },
      );
      await t.test(
        'aprueba una vez y preserva evaluaciones; impide editar después',
        async () => {
          const r = await req(
            `/ayudas/solicitudes/${solicitud.id_solicitud}/evaluaciones`,
            admin,
            'POST',
            {
              estado: 'Aprobada',
              documentos: { [adjunto.id_adjunto]: 'Aceptado' },
              observaciones: 'Documentación completa y necesidad validada.',
              revisada: true,
              evaluada: true,
              version: solicitud.version,
            },
          );
          assert.equal(r.status, 200, JSON.stringify(r.data));
          solicitud = r.data;
          assert.equal(solicitud.evaluaciones.length, 2);
          assert.equal(
            (
              await req(
                `/ayudas/solicitudes/${solicitud.id_solicitud}`,
                rosa,
                'PUT',
                solicitud,
              )
            ).status,
            409,
          );
        },
      );
      await t.test(
        'asocia actividad y asignación de inventario; rechaza actividades canceladas y duplicados',
        async () => {
          const d = {
            id_solicitud: solicitud.id_solicitud,
            id_actividad: 2,
            cantidad: 1,
            unidad: 'KG',
            lugar_entrega: 'Centro de entrega',
            latitud: -16.5,
            longitud: -68.15,
            id_asignacion: 2,
            tipo_apoyo: 'Canasta familiar',
            descripcion: 'Entrega de una canasta alimentaria completa.',
            responsable_id: 1,
            fecha_programada: today,
          };
          assert.equal(
            (await req('/ayudas/apoyos', admin, 'POST', d)).status,
            400,
          );
          assert.equal(
            (
              await req('/ayudas/apoyos', rosa, 'POST', {
                ...d,
                id_actividad: 1,
              })
            ).status,
            403,
          );
          const r = await req('/ayudas/apoyos', admin, 'POST', {
            ...d,
            id_actividad: 1,
          });
          assert.equal(r.status, 201, JSON.stringify(r.data));
          apoyo = r.data;
          assert.equal(apoyo.fecha_entrega, null);
          assert.equal(apoyo.historial.length, 1);
          assert.equal(
            (
              await req('/ayudas/apoyos', admin, 'POST', {
                ...d,
                id_actividad: 1,
              })
            ).status,
            400,
          );
          assert.equal(
            (await req(`/ayudas/apoyos/${apoyo.id_apoyo}`, hector)).status,
            404,
          );
        },
      );
      await t.test(
        'preparación sin fecha ficticia y confirmación solo después de preparar',
        async () => {
          assert.equal((await subirFoto(admin, apoyo.id_apoyo)).status, 409);
          assert.equal(
            (
              await req(`/ayudas/apoyos/${apoyo.id_apoyo}`, admin, 'PUT', {
                ...apoyo,
                estado: 'Entregada',
                fecha_entrega: today,
              })
            ).status,
            409,
          );
          assert.equal(
            (
              await req(`/ayudas/apoyos/${apoyo.id_apoyo}`, admin, 'PUT', {
                ...apoyo,
                fecha_entrega: today,
              })
            ).status,
            400,
          );
          const r = await req(
            `/ayudas/apoyos/${apoyo.id_apoyo}`,
            admin,
            'PUT',
            { ...apoyo, estado: 'Preparada' },
          );
          assert.equal(r.status, 200, JSON.stringify(r.data));
          apoyo = r.data;
          assert.equal(apoyo.fecha_entrega, null);
          assert.equal(
            (
              await req(`/ayudas/apoyos/${apoyo.id_apoyo}`, admin, 'PUT', {
                ...apoyo,
                estado: 'Entregada',
                fecha_entrega: tomorrow,
              })
            ).status,
            400,
          );
        },
      );
      await t.test(
        'protege la reserva de la ayuda frente a otra entrega de Donaciones',
        async () => {
          const r = await req('/donaciones/entregas', admin, 'POST', {
            id_asignacion: 2,
            cantidad: 20,
            lugar_entrega: 'Centro de entrega',
          });
          assert.equal(r.status, 409, JSON.stringify(r.data));
        },
      );
      await t.test(
        'confirma una sola vez ante concurrencia y mantiene historial del beneficiario',
        async () => {
          const body = { ...apoyo, estado: 'Entregada', fecha_entrega: today };
          const results = await Promise.all([
            req(`/ayudas/apoyos/${apoyo.id_apoyo}`, admin, 'PUT', body),
            req(`/ayudas/apoyos/${apoyo.id_apoyo}`, admin, 'PUT', body),
          ]);
          assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
          apoyo = results.find((r) => r.status === 200).data;
          assert.equal(apoyo.historial.length, 3);
          assert.equal(apoyo.fecha_entrega, today);
          assert.ok(apoyo.id_entrega);
          const salida = await pool.query(
            'SELECT SUM(cantidad) AS cantidad FROM inventario_destino WHERE id_entrega=$1 AND id_asignacion=2',
            [apoyo.id_entrega],
          );
          assert.equal(Number(salida.rows[0].cantidad), 1);
          assert.equal(
            (await req(`/ayudas/apoyos/${apoyo.id_apoyo}`, admin, 'PUT', apoyo))
              .status,
            409,
          );
          const mine = await req('/ayudas/apoyos', rosa);
          assert.equal(mine.data.length, 1);
          assert.equal(mine.data[0].estado, 'Entregada');
          assert.deepEqual((await req('/ayudas/apoyos', hector)).data, []);
        },
      );
      await t.test(
        'evidencia: exige administrador, fotografía válida y límite de tamaño',
        async () => {
          assert.equal((await subirFoto(null, apoyo.id_apoyo)).status, 401);
          assert.equal((await subirFoto(rosa, apoyo.id_apoyo)).status, 403);
          assert.equal(
            (await subirFoto(admin, apoyo.id_apoyo, null)).status,
            400,
          );
          assert.equal(
            (await subirFoto(admin, apoyo.id_apoyo, Buffer.from('<svg></svg>')))
              .status,
            400,
          );
          assert.equal(
            (await subirFoto(admin, apoyo.id_apoyo, png, 'image/jpeg')).status,
            400,
          );
          assert.equal(
            (await subirFoto(admin, apoyo.id_apoyo, Buffer.alloc(5242881)))
              .status,
            400,
          );
        },
      );
      await t.test(
        'guarda foto una sola vez y conserva la entrega confirmada',
        async () => {
          const respuestas = await Promise.all([
            subirFoto(admin, apoyo.id_apoyo),
            subirFoto(admin, apoyo.id_apoyo),
          ]);
          assert.deepEqual(respuestas.map((r) => r.status).sort(), [201, 409]);
          const actual = respuestas.find((r) => r.status === 201).data;
          assert.equal(actual.evidencias.length, 1);
          assert.equal(actual.estado, 'Entregada');
          assert.equal(actual.fecha_entrega, apoyo.fecha_entrega);
          assert.equal(actual.version, apoyo.version);
          assert.equal(actual.historial.length, 4);
          assert.match(
            actual.historial[3].descripcion,
            /Evidencia fotográfica/,
          );
          apoyo = actual;
        },
      );
      await t.test(
        'fotografía privada: visible al titular y admin, nunca a otro beneficiario',
        async () => {
          const id = apoyo.evidencias[0].id_evidencia;
          assert.equal(
            (await fetch(`${base}/ayudas/evidencias/${id}`)).status,
            401,
          );
          assert.equal(
            (
              await fetch(`${base}/ayudas/evidencias/${id}`, {
                headers: { Authorization: 'Bearer ' + hector },
              })
            ).status,
            404,
          );
          for (const token of [admin, rosa]) {
            const r = await fetch(`${base}/ayudas/evidencias/${id}`, {
              headers: { Authorization: 'Bearer ' + token },
            });
            assert.equal(r.status, 200);
            assert.match(r.headers.get('content-type'), /image\/png/);
            assert.match(r.headers.get('cache-control'), /no-store/);
            assert.deepEqual(Buffer.from(await r.arrayBuffer()), png);
          }
          const detalle = await req(`/ayudas/apoyos/${apoyo.id_apoyo}`, rosa);
          assert.equal(
            detalle.data.evidencias[0].descripcion,
            'Fotografía de la entrega de prueba.',
          );
        },
      );
      await t.test(
        'no permite superar cinco evidencias por entrega',
        async () => {
          for (let i = 1; i <= 4; i++)
            await pool.query(
              `INSERT INTO apoyo_evidencia(id_apoyo,nombre,mime,contenido,sha256,subido_por) VALUES($1,$2,'image/png',$3,$4,1)`,
              [apoyo.id_apoyo, `fixture-${i}.png`, png, String(i).repeat(64)],
            );
          assert.equal((await subirFoto(admin, apoyo.id_apoyo)).status, 400);
          assert.equal(
            (await req(`/ayudas/apoyos/${apoyo.id_apoyo}`, admin)).data
              .evidencias.length,
            5,
          );
        },
      );
      await t.test(
        'adjunta y descarga el acta PDF aunque ya existan cinco fotografías',
        async () => {
          const pdf = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF');
          const r = await subirFoto(
            admin,
            apoyo.id_apoyo,
            pdf,
            'application/pdf',
          );
          assert.equal(r.status, 201, JSON.stringify(r.data));
          const acta = r.data.evidencias.find(
            (e) => e.mime === 'application/pdf',
          );
          assert.ok(acta);
          const descarga = await fetch(
            `${base}/ayudas/evidencias/${acta.id_evidencia}`,
            { headers: { Authorization: 'Bearer ' + rosa } },
          );
          assert.equal(descarga.status, 200);
          assert.deepEqual(Buffer.from(await descarga.arrayBuffer()), pdf);
        },
      );
      await t.test(
        'cuenta desactivada pierde acceso incluso con JWT vigente',
        async () => {
          await pool.query(
            "UPDATE usuario SET estado='Inactivo' WHERE id_usuario=3",
          );
          assert.equal((await req('/ayudas/solicitudes', rosa)).status, 403);
          await pool.query(
            "UPDATE usuario SET estado='Activo' WHERE id_usuario=3",
          );
        },
      );
      await t.test(
        'rutas existentes de usuarios, campañas y donaciones siguen funcionando',
        async () => {
          assert.equal((await req('/health')).status, 200);
          for (const route of ['/usuarios', '/campanas', '/donaciones'])
            assert.equal((await req(route, admin)).status, 200, route);
        },
      );
    } finally {
      if (server) {
        server.closeAllConnections();
        await new Promise((resolve) => server.close(resolve));
      }
      if (transporter) transporter.close();
      if (pool) await pool.end();
      process.env.DB_NAME = previousName;
      if (dbCreated && /^i5_test_\d+_\d+$/.test(database))
        await manager.query(`DROP DATABASE "${database}" WITH (FORCE)`);
      await manager.end();
    }
  },
);
