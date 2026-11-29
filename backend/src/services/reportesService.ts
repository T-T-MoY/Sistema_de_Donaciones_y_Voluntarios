// Reportes con filtros propios por tipo. Cada reporte devuelve una o varias secciones (tablas).
// Todos los valores llegan como parámetros SQL y las listas cerradas se validan antes de usarse.
import { pool } from '../config/database';

export type Fila = Record<string, unknown>;
export type Seccion = { id: string; titulo: string; nota?: string; filas: Fila[] };
export type Actor = { id: number; esAdmin: boolean; esCoord: boolean };
type Query = Record<string, unknown>;

export class ErrorReporte extends Error {
  constructor(public status: number, message: string) { super(message); }
}

// ---------------------------------------------------------------------------
// Validación de filtros
// ---------------------------------------------------------------------------
const entero = (v: unknown) => (typeof v === 'string' && /^\d{1,9}$/.test(v) && Number(v) > 0 ? Number(v) : null);
const texto = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 100) : null);
// Un valor fuera de la lista se rechaza: ignorarlo mostraría resultados sin el filtro pedido
function enLista(q: Query, campo: string, lista: readonly string[]): string | null {
  const v = q[campo];
  if (v === undefined || v === '') return null;
  if (typeof v !== 'string' || !lista.includes(v)) throw new ErrorReporte(400, `Valor no válido para el filtro "${campo}".`);
  return v;
}

const TIPOS_DONACION = ['ALIMENTO', 'MATERIAL', 'ECONOMICO'];
const ESTADOS_DONACION = ['REGISTRADA', 'ASIGNADA_PARCIAL', 'ASIGNADA_TOTAL', 'ANULADA'];
const MODALIDADES = ['ONLINE', 'PRESENCIAL'];
const ESTADOS_CAMPANA = ['Planificada', 'Activa', 'Pausada', 'Finalizada', 'Cancelada'];
const ESTADOS_PARTICIPA = ['Pendiente', 'Inscrito', 'Confirmado', 'Rechazado', 'Asistio', 'No_Asistio', 'Cancelado'];
const ESTADOS_ACTIVIDAD = ['Planificada', 'En_Curso', 'Finalizada', 'Cancelada'];
const TIPOS_ACTIVIDAD = ['CAMPANA', 'SOLICITUD_AYUDA', 'INVENTARIO', 'GENERAL'];
const TIPOS_AYUDA = ['Alimentaria', 'Material', 'Economica', 'Salud', 'Vivienda', 'Educacion', 'Otra'];
const PRIORIDADES = ['Baja', 'Media', 'Alta'];
const ESTADOS_SOLICITUD = ['Pendiente', 'Aprobada', 'Rechazada'];
const ROLES = ['administrador', 'coordinador', 'voluntario', 'donante', 'beneficiario'];
const ESTADOS_CUENTA = ['Activo', 'Inactivo', 'Eliminado'];
const ESTADOS_VOLUNTARIO = ['Pendiente', 'Aprobado', 'Rechazado', 'Baja'];
const ESTADOS_BENEFICIARIO = ['Pendiente', 'Verificado', 'Rechazado', 'Corregir'];
const TOPS = ['3', '5', '10', '20', '50'];

// Constructor de parámetros: p(valor) devuelve el marcador $n correspondiente
function consulta() {
  const params: unknown[] = [];
  const p = (v: unknown) => { params.push(v); return `$${params.length}`; };
  const ejecutar = async (sql: string): Promise<Fila[]> => (await pool.query(sql, params)).rows;
  return { p, ejecutar };
}
type P = ReturnType<typeof consulta>['p'];

type Definicion = { id: string; titulo: string; nota?: string; soloCoord?: boolean; filas: () => Promise<Fila[]> };

// ---------------------------------------------------------------------------
// Fragmentos comunes de donaciones
// ---------------------------------------------------------------------------
// Cada donación de alimento o material tiene un único producto en su tabla de detalle
const UNIR_DETALLE = `
  LEFT JOIN detalle_alimento da ON da.id_donacion = d.id_donacion AND d.tipo_donacion = 'ALIMENTO'
  LEFT JOIN detalle_material dm ON dm.id_donacion = d.id_donacion AND d.tipo_donacion = 'MATERIAL'
  LEFT JOIN detalle_economico de ON de.id_donacion = d.id_donacion AND d.tipo_donacion = 'ECONOMICO'
  LEFT JOIN donacion_categoria cat ON cat.id_categoria = COALESCE(da.categoria_id, dm.categoria_id)
  LEFT JOIN unidad_medida um ON um.id_unidad = COALESCE(da.unidad_medida_id, dm.unidad_medida_id)`;
const PRODUCTO = `COALESCE(NULLIF(btrim(da.nombre_producto), ''), NULLIF(btrim(dm.nombre_material), ''), cat.nombre)`;
const DONANTE = `CASE WHEN d.es_anonima THEN 'Donante Anónimo' ELSE u.nombre || ' ' || u.apellido END`;
const MONTO = (moneda: 'BOB' | 'USD') => `COALESCE(SUM(de.monto) FILTER (WHERE de.moneda_codigo = '${moneda}'), 0)`;

function filtrosDonacion(q: Query, actor: Actor, desde: string, hasta: string) {
  const sinCampana = q.campanaId === 'sin';
  const f = {
    desde, hasta, sinCampana,
    campanaId: sinCampana ? null : entero(q.campanaId),
    estadoCampana: enLista(q, 'estadoCampana', ESTADOS_CAMPANA),
    tipo: enLista(q, 'tipoDonacion', TIPOS_DONACION),
    estado: enLista(q, 'estado', ESTADOS_DONACION),
    modalidad: enLista(q, 'modalidad', MODALIDADES),
    categoriaId: entero(q.categoriaId),
    producto: texto(q.producto),
    busqueda: texto(q.busqueda),
    soloVoluntarios: q.soloVoluntarios === 'true',
    incluirAnuladas: q.incluirAnuladas === 'true',
  };
  // Condiciones sobre el alias d. Los totales y rankings siempre excluyen las anuladas.
  return (p: P, conAnuladas = false): string => {
    const c = [`d.fecha_donacion::date BETWEEN ${p(f.desde)}::date AND ${p(f.hasta)}::date`];
    if (!conAnuladas) c.push(`d.estado <> 'ANULADA'`);
    else if (!f.incluirAnuladas && f.estado !== 'ANULADA') c.push(`d.estado <> 'ANULADA'`);
    if (!actor.esCoord) c.push(`d.donante_usuario_id = ${p(actor.id)}`);
    if (f.sinCampana) c.push('d.campana_id IS NULL');
    if (f.campanaId) c.push(`d.campana_id = ${p(f.campanaId)}`);
    if (f.estadoCampana) c.push(`EXISTS (SELECT 1 FROM campana cx WHERE cx.id_campana = d.campana_id AND cx.estado = ${p(f.estadoCampana)})`);
    if (f.tipo) c.push(`d.tipo_donacion = ${p(f.tipo)}`);
    if (f.estado) c.push(`d.estado = ${p(f.estado)}`);
    if (f.modalidad) c.push(`d.modalidad = ${p(f.modalidad)}`);
    if (f.categoriaId || f.producto) {
      const cat = f.categoriaId ? `AND x.categoria_id = ${p(f.categoriaId)}` : '';
      const prod = f.producto ? `AND (x.nombre ILIKE ${p(`%${f.producto}%`)} OR k.nombre ILIKE ${p(`%${f.producto}%`)})` : '';
      c.push(`EXISTS (SELECT 1 FROM (
          SELECT id_donacion, categoria_id, nombre_producto AS nombre FROM detalle_alimento
          UNION ALL SELECT id_donacion, categoria_id, nombre_material FROM detalle_material) x
        JOIN donacion_categoria k ON k.id_categoria = x.categoria_id
        WHERE x.id_donacion = d.id_donacion ${cat} ${prod})`);
    }
    if (f.busqueda) {
      const patron = p(`%${f.busqueda}%`);
      // El nombre de un donante anónimo no se puede usar para encontrar su donación
      c.push(`(d.codigo ILIKE ${patron} OR (NOT d.es_anonima AND EXISTS (SELECT 1 FROM usuario ux WHERE ux.id_usuario = d.donante_usuario_id AND ux.nombre || ' ' || ux.apellido ILIKE ${patron})))`);
    }
    if (f.soloVoluntarios) c.push(`EXISTS (SELECT 1 FROM voluntario vx WHERE vx.id_usuario = d.donante_usuario_id AND vx.estado IN ('Aprobado','Baja'))`);
    return c.join(' AND ');
  };
}

// ---------------------------------------------------------------------------
// Reportes
// ---------------------------------------------------------------------------
function reporteDonaciones(q: Query, actor: Actor, desde: string, hasta: string, top: number): Definicion[] {
  const donde = filtrosDonacion(q, actor, desde, hasta);
  return [
    { id: 'detalle', titulo: 'Detalle de donaciones', filas: () => { const { p, ejecutar } = consulta(); return ejecutar(`
      SELECT to_char(d.fecha_donacion,'DD/MM/YYYY') AS fecha, d.codigo, ${DONANTE} AS donante, c.nombre AS campana,
             d.tipo_donacion AS tipo, replace(d.estado, '_', ' ') AS estado, d.modalidad, ${PRODUCTO} AS producto,
             CASE WHEN d.tipo_donacion <> 'ECONOMICO' THEN d.cantidad END AS ofrecido,
             CASE WHEN d.tipo_donacion <> 'ECONOMICO' THEN d.cantidad_recibida END AS recibido,
             um.nombre AS unidad, de.monto || ' ' || de.moneda_codigo AS monto
        FROM donacion d
        LEFT JOIN usuario u ON u.id_usuario = d.donante_usuario_id
        LEFT JOIN campana c ON c.id_campana = d.campana_id ${UNIR_DETALLE}
       WHERE ${donde(p, true)}
       ORDER BY d.fecha_donacion DESC, d.id_donacion DESC LIMIT 5000`); } },
    { id: 'productos', titulo: `Productos más donados (Top ${top} por unidad)`, nota: 'Ordenados por cantidad recibida dentro de cada unidad de medida.', filas: () => { const { p, ejecutar } = consulta(); const w = donde(p); return ejecutar(`
      WITH t AS (
        SELECT MIN(${PRODUCTO}) AS producto, um.nombre AS unidad, SUM(d.cantidad_recibida) AS recibido,
               SUM(d.cantidad) AS ofrecido, COUNT(*)::int AS donaciones
          FROM donacion d ${UNIR_DETALLE}
         WHERE ${w} AND d.tipo_donacion IN ('ALIMENTO','MATERIAL')
         GROUP BY lower(${PRODUCTO}), um.id_unidad, um.nombre),
      r AS (SELECT ROW_NUMBER() OVER (PARTITION BY unidad ORDER BY recibido DESC, ofrecido DESC, producto)::int AS posicion, * FROM t)
      SELECT posicion, producto, unidad, recibido, ofrecido, donaciones FROM r
       WHERE posicion <= ${p(top)} ORDER BY unidad, posicion`); } },
    { id: 'dinero', titulo: 'Dinero recibido por moneda y método de pago', filas: () => { const { p, ejecutar } = consulta(); return ejecutar(`
      SELECT de.moneda_codigo AS moneda, de.metodo_pago, COUNT(*)::int AS donaciones, SUM(de.monto) AS total
        FROM donacion d JOIN detalle_economico de ON de.id_donacion = d.id_donacion
       WHERE ${donde(p)} AND d.tipo_donacion = 'ECONOMICO'
       GROUP BY de.moneda_codigo, de.metodo_pago ORDER BY de.moneda_codigo, total DESC`); } },
    { id: 'campanas_donaciones', titulo: `Campañas con más donaciones (Top ${top})`, soloCoord: true, filas: () => { const { p, ejecutar } = consulta(); const w = donde(p); return ejecutar(`
      SELECT ROW_NUMBER() OVER (ORDER BY COUNT(*) DESC, c.nombre)::int AS posicion, c.nombre AS campana, c.estado,
             COUNT(*)::int AS donaciones,
             COUNT(DISTINCT d.donante_usuario_id) FILTER (WHERE NOT d.es_anonima)::int AS donantes_identificados,
             COUNT(*) FILTER (WHERE d.es_anonima)::int AS donaciones_anonimas
        FROM donacion d JOIN campana c ON c.id_campana = d.campana_id
       WHERE ${w} GROUP BY c.id_campana, c.nombre, c.estado ORDER BY 1 LIMIT ${p(top)}`); } },
    { id: 'campanas_recaudacion', titulo: `Campañas con mayor recaudación económica (Top ${top} por moneda)`, soloCoord: true, filas: () => { const { p, ejecutar } = consulta(); const w = donde(p); return ejecutar(`
      WITH r AS (
        SELECT ROW_NUMBER() OVER (PARTITION BY de.moneda_codigo ORDER BY SUM(de.monto) DESC, c.nombre)::int AS posicion,
               c.nombre AS campana, de.moneda_codigo AS moneda, SUM(de.monto) AS total_recaudado, COUNT(*)::int AS donaciones_economicas
          FROM donacion d JOIN campana c ON c.id_campana = d.campana_id
          JOIN detalle_economico de ON de.id_donacion = d.id_donacion
         WHERE ${w} AND d.tipo_donacion = 'ECONOMICO'
         GROUP BY c.id_campana, c.nombre, de.moneda_codigo)
      SELECT * FROM r WHERE posicion <= ${p(top)} ORDER BY moneda, posicion`); } },
    { id: 'gestores', titulo: `Voluntarios con más donaciones gestionadas (Top ${top})`, soloCoord: true, filas: () => { const { p, ejecutar } = consulta(); const w = donde(p); return ejecutar(`
      SELECT ROW_NUMBER() OVER (ORDER BY COUNT(*) DESC, u.nombre)::int AS posicion, u.nombre || ' ' || u.apellido AS voluntario,
             COUNT(*)::int AS donaciones_gestionadas, ${MONTO('BOB')} AS total_bob, ${MONTO('USD')} AS total_usd
        FROM donacion d
        JOIN voluntario v ON v.id_usuario = d.voluntario_usuario_id AND v.estado IN ('Aprobado','Baja')
        JOIN usuario u ON u.id_usuario = v.id_usuario
        LEFT JOIN detalle_economico de ON de.id_donacion = d.id_donacion AND d.tipo_donacion = 'ECONOMICO'
       WHERE ${w} GROUP BY u.id_usuario, u.nombre, u.apellido ORDER BY 1 LIMIT ${p(top)}`); } },
  ];
}

function reporteDonantes(q: Query, actor: Actor, desde: string, hasta: string, top: number): Definicion[] {
  const donde = filtrosDonacion(q, actor, desde, hasta);
  const orden = enLista(q, 'orden', ['donaciones', 'bob', 'usd']) || 'donaciones';
  const columna = orden === 'bob' ? 'total_bob' : orden === 'usd' ? 'total_usd' : 'donaciones';
  const criterio = orden === 'bob' ? 'dinero en BOB' : orden === 'usd' ? 'dinero en USD' : 'número de donaciones';
  // Al ordenar por dinero solo participan quienes donaron en esa moneda
  const ranking = (p: P) => `
    WITH t AS (
      SELECT d.donante_usuario_id AS uid, u.nombre || ' ' || u.apellido AS donante,
             CASE WHEN EXISTS (SELECT 1 FROM voluntario v WHERE v.id_usuario = d.donante_usuario_id AND v.estado IN ('Aprobado','Baja')) THEN 'Sí' ELSE 'No' END AS es_voluntario,
             COUNT(*)::int AS donaciones,
             COUNT(*) FILTER (WHERE d.tipo_donacion = 'ALIMENTO')::int AS alimento,
             COUNT(*) FILTER (WHERE d.tipo_donacion = 'MATERIAL')::int AS material,
             COUNT(*) FILTER (WHERE d.tipo_donacion = 'ECONOMICO')::int AS economicas,
             ${MONTO('BOB')} AS total_bob, ${MONTO('USD')} AS total_usd, MAX(d.fecha_donacion) AS ultima
        FROM donacion d JOIN usuario u ON u.id_usuario = d.donante_usuario_id
        LEFT JOIN detalle_economico de ON de.id_donacion = d.id_donacion AND d.tipo_donacion = 'ECONOMICO'
       WHERE ${donde(p)} AND NOT d.es_anonima
       GROUP BY d.donante_usuario_id, u.nombre, u.apellido),
    r AS (SELECT ROW_NUMBER() OVER (ORDER BY ${columna} DESC, donaciones DESC, donante)::int AS posicion, * FROM t WHERE ${columna} > 0),
    mejores AS (SELECT * FROM r WHERE posicion <= ${p(top)})`;
  return [
    { id: 'ranking', titulo: `Top ${top} donantes por ${criterio}`, nota: 'No incluye donaciones anónimas.', soloCoord: true, filas: () => { const { p, ejecutar } = consulta(); return ejecutar(`${ranking(p)}
      SELECT posicion, donante, es_voluntario, donaciones, alimento, material, economicas, total_bob, total_usd,
             to_char(ultima,'DD/MM/YYYY') AS ultima_donacion FROM mejores ORDER BY posicion`); } },
    { id: 'aportes', titulo: 'Qué aportó cada donante del ranking', soloCoord: true, filas: () => { const { p, ejecutar } = consulta(); const base = ranking(p); const w = donde(p); return ejecutar(`${base}
      SELECT m.posicion, m.donante, COALESCE(MIN(${PRODUCTO}), 'Dinero') AS aporte,
             COALESCE(um.nombre, de.moneda_codigo::text) AS unidad_o_moneda,
             SUM(COALESCE(de.monto, d.cantidad_recibida)) AS cantidad_recibida_o_monto, COUNT(*)::int AS donaciones
        FROM mejores m JOIN donacion d ON d.donante_usuario_id = m.uid ${UNIR_DETALLE}
       WHERE ${w} AND NOT d.es_anonima
       GROUP BY m.posicion, m.donante, lower(${PRODUCTO}), um.nombre, de.moneda_codigo
       ORDER BY m.posicion, aporte`); } },
  ];
}

function reporteCampanas(q: Query, desde: string, hasta: string, top: number): Definicion[] {
  const campanaId = entero(q.campanaId);
  const estado = enLista(q, 'estadoCampana', ESTADOS_CAMPANA);
  const tipo = enLista(q, 'tipoDonacion', TIPOS_DONACION);
  // sel: campañas cuyo periodo se cruza con el rango; don: sus donaciones fechadas dentro del rango
  const base = (p: P) => {
    const d1 = p(desde), d2 = p(hasta);
    return `
    WITH sel AS (
      SELECT * FROM campana c
       WHERE c.fecha_inicio <= ${d2}::date AND (c.fecha_fin IS NULL OR c.fecha_fin >= ${d1}::date)
         ${campanaId ? `AND c.id_campana = ${p(campanaId)}` : ''} ${estado ? `AND c.estado = ${p(estado)}` : ''}),
    don AS (
      SELECT d.*, de.monto, de.moneda_codigo FROM donacion d JOIN sel s ON s.id_campana = d.campana_id
        LEFT JOIN detalle_economico de ON de.id_donacion = d.id_donacion AND d.tipo_donacion = 'ECONOMICO'
       WHERE d.estado <> 'ANULADA' AND d.fecha_donacion::date BETWEEN ${d1}::date AND ${d2}::date
         ${tipo ? `AND d.tipo_donacion = ${p(tipo)}` : ''}),
    tot AS (
      SELECT campana_id, COUNT(*)::int AS donaciones,
             COUNT(DISTINCT donante_usuario_id) FILTER (WHERE NOT es_anonima)::int AS donantes,
             COALESCE(SUM(monto) FILTER (WHERE moneda_codigo = 'BOB'), 0) AS bob,
             COALESCE(SUM(monto) FILTER (WHERE moneda_codigo = 'USD'), 0) AS usd,
             COUNT(*) FILTER (WHERE monto IS NOT NULL)::int AS economicas
        FROM don GROUP BY campana_id),
    act AS (
      SELECT ac.id_campana, COUNT(DISTINCT a.id_actividad)::int AS actividades,
             COUNT(DISTINCT p.id_voluntario)::int AS voluntarios
        FROM actividad_campana ac JOIN actividad a ON a.id_actividad = ac.id_actividad
        LEFT JOIN participa p ON p.id_actividad = a.id_actividad AND p.estado IN ('Inscrito','Confirmado','Asistio','No_Asistio')
       WHERE a.fecha BETWEEN ${d1}::date AND ${d2}::date GROUP BY ac.id_campana)`;
  };
  return [
    { id: 'resumen', titulo: 'Resumen de campañas', nota: 'La meta está en bolivianos; el porcentaje considera solo dinero en BOB.', filas: () => { const { p, ejecutar } = consulta(); return ejecutar(`${base(p)}
      SELECT s.nombre AS campana, s.estado, to_char(s.fecha_inicio,'DD/MM/YYYY') AS inicio, to_char(s.fecha_fin,'DD/MM/YYYY') AS fin,
             s.objetivo_recaudacion AS meta_bob, COALESCE(t.bob, 0) AS recaudado_bob,
             CASE WHEN s.objetivo_recaudacion > 0 THEN round(COALESCE(t.bob, 0) * 100 / s.objetivo_recaudacion, 1) || '%' END AS avance_meta,
             COALESCE(t.usd, 0) AS recaudado_usd, COALESCE(t.donaciones, 0) AS donaciones, COALESCE(t.donantes, 0) AS donantes,
             COALESCE(a.actividades, 0) AS actividades, COALESCE(a.voluntarios, 0) AS voluntarios
        FROM sel s LEFT JOIN tot t ON t.campana_id = s.id_campana LEFT JOIN act a ON a.id_campana = s.id_campana
       ORDER BY s.fecha_inicio DESC, s.nombre`); } },
    { id: 'recaudacion', titulo: `Campañas que más recaudaron (Top ${top} por moneda)`, filas: () => { const { p, ejecutar } = consulta(); return ejecutar(`${base(p)},
      r AS (SELECT ROW_NUMBER() OVER (PARTITION BY d.moneda_codigo ORDER BY SUM(d.monto) DESC, s.nombre)::int AS posicion,
                   s.nombre AS campana, s.estado, d.moneda_codigo AS moneda, SUM(d.monto) AS total_recaudado, COUNT(*)::int AS donaciones_economicas
              FROM don d JOIN sel s ON s.id_campana = d.campana_id WHERE d.monto IS NOT NULL
             GROUP BY s.id_campana, s.nombre, s.estado, d.moneda_codigo)
      SELECT * FROM r WHERE posicion <= ${p(top)} ORDER BY moneda, posicion`); } },
    { id: 'mas_donaciones', titulo: `Campañas con más donaciones (Top ${top})`, filas: () => { const { p, ejecutar } = consulta(); return ejecutar(`${base(p)}
      SELECT ROW_NUMBER() OVER (ORDER BY t.donaciones DESC, s.nombre)::int AS posicion, s.nombre AS campana, s.estado,
             t.donaciones, t.economicas AS de_dinero, t.donaciones - t.economicas AS de_productos, t.donantes AS donantes_identificados
        FROM tot t JOIN sel s ON s.id_campana = t.campana_id ORDER BY 1 LIMIT ${p(top)}`); } },
    { id: 'productos', titulo: `Productos más donados en campañas (Top ${top} por unidad)`, nota: 'Ordenados por cantidad recibida dentro de cada unidad de medida.', filas: () => { const { p, ejecutar } = consulta(); return ejecutar(`${base(p)},
      t2 AS (SELECT MIN(${PRODUCTO}) AS producto, um.nombre AS unidad, SUM(d.cantidad_recibida) AS recibido,
                    COUNT(*)::int AS donaciones, string_agg(DISTINCT s.nombre, ', ') AS campanas
               FROM don d JOIN sel s ON s.id_campana = d.campana_id ${UNIR_DETALLE}
              WHERE d.tipo_donacion IN ('ALIMENTO','MATERIAL')
              GROUP BY lower(${PRODUCTO}), um.id_unidad, um.nombre),
      r AS (SELECT ROW_NUMBER() OVER (PARTITION BY unidad ORDER BY recibido DESC, producto)::int AS posicion, * FROM t2)
      SELECT posicion, producto, unidad, recibido, donaciones, campanas FROM r WHERE posicion <= ${p(top)} ORDER BY unidad, posicion`); } },
    { id: 'donantes', titulo: `Top ${top} donantes de las campañas`, nota: 'Por número de donaciones. No incluye anónimas.', filas: () => { const { p, ejecutar } = consulta(); return ejecutar(`${base(p)}
      SELECT ROW_NUMBER() OVER (ORDER BY COUNT(*) DESC, COALESCE(SUM(d.monto) FILTER (WHERE d.moneda_codigo = 'BOB'), 0) DESC, u.nombre)::int AS posicion,
             u.nombre || ' ' || u.apellido AS donante, COUNT(*)::int AS donaciones,
             COALESCE(SUM(d.monto) FILTER (WHERE d.moneda_codigo = 'BOB'), 0) AS total_bob,
             COALESCE(SUM(d.monto) FILTER (WHERE d.moneda_codigo = 'USD'), 0) AS total_usd,
             COUNT(DISTINCT d.campana_id)::int AS campanas_apoyadas
        FROM don d JOIN usuario u ON u.id_usuario = d.donante_usuario_id WHERE NOT d.es_anonima
       GROUP BY u.id_usuario, u.nombre, u.apellido ORDER BY 1 LIMIT ${p(top)}`); } },
    { id: 'estados', titulo: 'Totales por estado de campaña', filas: () => { const { p, ejecutar } = consulta(); return ejecutar(`${base(p)}
      SELECT s.estado, COUNT(*)::int AS campanas, COALESCE(SUM(t.donaciones), 0)::int AS donaciones,
             COALESCE(SUM(t.bob), 0) AS recaudado_bob, COALESCE(SUM(t.usd), 0) AS recaudado_usd
        FROM sel s LEFT JOIN tot t ON t.campana_id = s.id_campana GROUP BY s.estado ORDER BY campanas DESC, s.estado`); } },
  ];
}

function reporteVoluntariado(q: Query, actor: Actor, desde: string, hasta: string, top: number): Definicion[] {
  const campanaId = entero(q.campanaId);
  const actividadId = entero(q.actividadId);
  const voluntarioId = actor.esCoord ? entero(q.voluntarioId) : actor.id;
  const participacion = enLista(q, 'estado', ESTADOS_PARTICIPA);
  const estadoActividad = enLista(q, 'estadoActividad', ESTADOS_ACTIVIDAD);
  const tipoActividad = enLista(q, 'tipoActividad', TIPOS_ACTIVIDAD);
  const donde = (p: P) => {
    const c = [`a.fecha BETWEEN ${p(desde)}::date AND ${p(hasta)}::date`];
    c.push(participacion ? `p.estado = ${p(participacion)}` : `p.estado IN ('Inscrito','Confirmado','Asistio','No_Asistio')`);
    if (voluntarioId) c.push(`p.id_voluntario = ${p(voluntarioId)}`);
    if (actividadId) c.push(`a.id_actividad = ${p(actividadId)}`);
    if (estadoActividad) c.push(`a.estado = ${p(estadoActividad)}`);
    if (tipoActividad) c.push(`a.tipo_actividad = ${p(tipoActividad)}`);
    if (campanaId) c.push(`EXISTS (SELECT 1 FROM actividad_campana ac WHERE ac.id_actividad = a.id_actividad AND ac.id_campana = ${p(campanaId)})`);
    return c.join(' AND ');
  };
  const DESDE = 'FROM participa p JOIN actividad a ON a.id_actividad = p.id_actividad JOIN usuario u ON u.id_usuario = p.id_voluntario';
  const ranking = (orden: 'horas' | 'asistencias') => () => { const { p, ejecutar } = consulta(); const w = donde(p); return ejecutar(`
    WITH t AS (
      SELECT u.nombre || ' ' || u.apellido AS voluntario,
             COUNT(*) FILTER (WHERE p.estado = 'Asistio')::int AS asistencias,
             COALESCE(SUM(p.horas_acreditadas) FILTER (WHERE p.estado = 'Asistio'), 0) AS horas,
             COUNT(*) FILTER (WHERE p.estado = 'No_Asistio')::int AS inasistencias, COUNT(*)::int AS participaciones
        ${DESDE} WHERE ${w} GROUP BY u.id_usuario, u.nombre, u.apellido)
    SELECT ROW_NUMBER() OVER (ORDER BY ${orden} DESC, ${orden === 'horas' ? 'asistencias' : 'horas'} DESC, voluntario)::int AS posicion, *
      FROM t WHERE ${orden} > 0 ORDER BY 1 LIMIT ${p(top)}`); };
  return [
    { id: 'participaciones', titulo: 'Participaciones y asistencias', filas: () => { const { p, ejecutar } = consulta(); return ejecutar(`
      SELECT to_char(a.fecha,'DD/MM/YYYY') AS fecha, a.nombre AS actividad, a.tipo_actividad AS tipo, a.estado AS estado_actividad,
             u.nombre || ' ' || u.apellido AS voluntario, p.estado AS participacion, p.horas_acreditadas AS horas
        ${DESDE} WHERE ${donde(p)} ORDER BY a.fecha DESC, a.nombre, voluntario LIMIT 5000`); } },
    { id: 'horas', titulo: `Voluntarios con más horas (Top ${top})`, soloCoord: true, filas: ranking('horas') },
    { id: 'asistencias', titulo: `Voluntarios con más asistencias (Top ${top})`, soloCoord: true, filas: ranking('asistencias') },
    { id: 'gestiones', titulo: `Voluntarios con más donaciones gestionadas (Top ${top})`, soloCoord: true,
      nota: 'Según la fecha de la donación, la campaña y el voluntario. Los filtros de actividad no se aplican a donaciones.',
      filas: () => { const { p, ejecutar } = consulta(); const d1 = p(desde), d2 = p(hasta); return ejecutar(`
        SELECT ROW_NUMBER() OVER (ORDER BY COUNT(*) DESC, u.nombre)::int AS posicion, u.nombre || ' ' || u.apellido AS voluntario,
               COUNT(*)::int AS donaciones_gestionadas, ${MONTO('BOB')} AS total_bob, ${MONTO('USD')} AS total_usd,
               to_char(MAX(d.fecha_donacion),'DD/MM/YYYY') AS ultima_gestion
          FROM donacion d
          JOIN voluntario v ON v.id_usuario = d.voluntario_usuario_id AND v.estado IN ('Aprobado','Baja')
          JOIN usuario u ON u.id_usuario = v.id_usuario
          LEFT JOIN detalle_economico de ON de.id_donacion = d.id_donacion AND d.tipo_donacion = 'ECONOMICO'
         WHERE d.estado <> 'ANULADA' AND d.fecha_donacion::date BETWEEN ${d1}::date AND ${d2}::date
           ${campanaId ? `AND d.campana_id = ${p(campanaId)}` : ''} ${voluntarioId ? `AND u.id_usuario = ${p(voluntarioId)}` : ''}
         GROUP BY u.id_usuario, u.nombre, u.apellido ORDER BY 1 LIMIT ${p(top)}`); } },
    { id: 'actividades', titulo: 'Resumen por actividad', soloCoord: true,
      nota: 'Solo actividades con participaciones que cumplen los filtros.',
      filas: () => { const { p, ejecutar } = consulta(); return ejecutar(`
        SELECT to_char(a.fecha,'DD/MM/YYYY') AS fecha, a.nombre AS actividad, a.estado, a.max_voluntarios AS cupo,
               COUNT(*)::int AS participaciones,
               COUNT(*) FILTER (WHERE p.estado = 'Asistio')::int AS asistieron,
               COUNT(*) FILTER (WHERE p.estado = 'No_Asistio')::int AS no_asistieron,
               COALESCE(SUM(p.horas_acreditadas), 0) AS horas
          ${DESDE} WHERE ${donde(p)}
         GROUP BY a.id_actividad, a.fecha, a.nombre, a.estado, a.max_voluntarios ORDER BY a.fecha DESC, a.nombre`); } },
  ];
}

function reporteBajas(q: Query, desde: string, hasta: string): Definicion[] {
  const responsable = entero(q.dadoPor);
  const situacion = enLista(q, 'situacion', ['vigentes', 'reactivados']);
  const busqueda = texto(q.busqueda);
  const base = (p: P) => {
    const origen = `fn_reporte_voluntarios_baja(${p(desde)}::date, ${p(hasta)}::date, ${p(responsable)}::int, NULL::text, ${p(situacion === 'vigentes')}::boolean) b`;
    const c = ['TRUE'];
    if (situacion === 'reactivados') c.push('b.reactivado_en IS NOT NULL');
    if (busqueda) { const x = p(`%${busqueda}%`); c.push(`(b.voluntario ILIKE ${x} OR b.motivo ILIKE ${x})`); }
    return `FROM ${origen} WHERE ${c.join(' AND ')}`;
  };
  return [
    { id: 'listado', titulo: 'Voluntarios dados de baja', filas: () => { const { p, ejecutar } = consulta(); return ejecutar(`
      SELECT to_char(b.fecha_baja,'DD/MM/YYYY') AS fecha_baja, b.voluntario, b.correo, b.motivo, b.dado_por_nombre AS dado_de_baja_por,
             b.actividades_canceladas, b.horas_acumuladas,
             CASE WHEN b.reactivado_en IS NULL THEN 'Vigente' ELSE 'Reactivado' END AS situacion
        ${base(p)} ORDER BY b.fecha_baja DESC`); } },
    { id: 'responsables', titulo: 'Bajas por responsable', filas: () => { const { p, ejecutar } = consulta(); return ejecutar(`
      SELECT b.dado_por_nombre AS responsable, COUNT(*)::int AS bajas,
             COUNT(*) FILTER (WHERE b.reactivado_en IS NULL)::int AS vigentes,
             COUNT(*) FILTER (WHERE b.reactivado_en IS NOT NULL)::int AS reactivados
        ${base(p)} GROUP BY b.dado_por_nombre ORDER BY bajas DESC, responsable`); } },
  ];
}

function reporteUsuarios(q: Query, desde: string, hasta: string): Definicion[] {
  const rol = enLista(q, 'rol', ROLES);
  const cuenta = enLista(q, 'estadoCuenta', ESTADOS_CUENTA);
  const voluntario = enLista(q, 'estadoVoluntario', ESTADOS_VOLUNTARIO);
  const beneficiario = enLista(q, 'estadoBeneficiario', ESTADOS_BENEFICIARIO);
  const busqueda = texto(q.busqueda);
  // Un usuario puede tener varios roles a la vez
  const base = (p: P) => {
    const c = [`u.fecha_registro::date BETWEEN ${p(desde)}::date AND ${p(hasta)}::date`];
    if (cuenta) c.push(`u.estado = ${p(cuenta)}`);
    if (voluntario) c.push(`v.estado = ${p(voluntario)}`);
    if (beneficiario) c.push(`b.estado = ${p(beneficiario)}`);
    if (busqueda) { const x = p(`%${busqueda}%`); c.push(`(u.nombre || ' ' || u.apellido ILIKE ${x} OR u.correo ILIKE ${x})`); }
    const conRol = rol ? `WHERE ${p(rol)} = ANY(x.roles)` : '';
    return `
    WITH x AS (
      SELECT u.id_usuario, u.nombre || ' ' || u.apellido AS usuario, u.correo, u.telefono, u.estado AS cuenta,
             v.estado AS voluntario, b.estado AS beneficiario, u.fecha_registro,
             array_remove(ARRAY[
               CASE WHEN a.id_usuario IS NOT NULL THEN 'administrador' END,
               CASE WHEN v.es_coordinador THEN 'coordinador' END,
               CASE WHEN v.id_usuario IS NOT NULL THEN 'voluntario' END,
               CASE WHEN dn.id_usuario IS NOT NULL THEN 'donante' END,
               CASE WHEN b.id_usuario IS NOT NULL THEN 'beneficiario' END], NULL) AS roles
        FROM usuario u
        LEFT JOIN administrador a ON a.id_usuario = u.id_usuario
        LEFT JOIN voluntario v ON v.id_usuario = u.id_usuario
        LEFT JOIN donante dn ON dn.id_usuario = u.id_usuario
        LEFT JOIN beneficiario b ON b.id_usuario = u.id_usuario
       WHERE ${c.join(' AND ')}),
    f AS (SELECT * FROM x ${conRol})`;
  };
  return [
    { id: 'listado', titulo: 'Listado de usuarios', filas: () => { const { p, ejecutar } = consulta(); return ejecutar(`${base(p)}
      SELECT usuario, correo, telefono, array_to_string(roles, ', ') AS roles, cuenta, voluntario AS estado_voluntario,
             beneficiario AS estado_beneficiario, to_char(fecha_registro,'DD/MM/YYYY') AS registro
        FROM f ORDER BY usuario LIMIT 5000`); } },
    { id: 'cuentas', titulo: 'Usuarios activos e inactivos', filas: () => { const { p, ejecutar } = consulta(); return ejecutar(`${base(p)}
      SELECT cuenta AS estado_de_cuenta, COUNT(*)::int AS usuarios FROM f GROUP BY cuenta ORDER BY usuarios DESC, cuenta`); } },
    { id: 'roles', titulo: 'Totales por rol', nota: 'Una persona con varios roles se cuenta en cada uno.', filas: () => { const { p, ejecutar } = consulta(); const cte = base(p); const soloRol = rol ? `WHERE r = ${p(rol)}` : ''; return ejecutar(`${cte}
      SELECT r AS rol, COUNT(*) FILTER (WHERE cuenta = 'Activo')::int AS activos,
             COUNT(*) FILTER (WHERE cuenta = 'Inactivo')::int AS inactivos,
             COUNT(*) FILTER (WHERE cuenta = 'Eliminado')::int AS eliminados, COUNT(*)::int AS total
        FROM f CROSS JOIN LATERAL unnest(f.roles) AS r ${soloRol} GROUP BY r ORDER BY total DESC, r`); } },
  ];
}

function reporteSolicitudes(q: Query, actor: Actor, desde: string, hasta: string): Definicion[] {
  const tipo = enLista(q, 'tipoAyuda', TIPOS_AYUDA);
  const prioridad = enLista(q, 'prioridad', PRIORIDADES);
  const estado = enLista(q, 'estado', ESTADOS_SOLICITUD);
  const busqueda = actor.esCoord ? texto(q.busqueda) : null;
  const base = (p: P) => {
    const c = [`s.fecha_solicitud BETWEEN ${p(desde)}::date AND ${p(hasta)}::date`];
    if (!actor.esCoord) c.push(`s.beneficiario_usuario_id = ${p(actor.id)}`);
    if (tipo) c.push(`s.tipo_ayuda = ${p(tipo)}`);
    if (prioridad) c.push(`s.prioridad = ${p(prioridad)}`);
    if (estado) c.push(`s.estado = ${p(estado)}`);
    if (busqueda) { const x = p(`%${busqueda}%`); c.push(`(u.nombre || ' ' || u.apellido ILIKE ${x} OR s.descripcion ILIKE ${x})`); }
    return `FROM solicitud_ayuda s LEFT JOIN usuario u ON u.id_usuario = s.beneficiario_usuario_id WHERE ${c.join(' AND ')}`;
  };
  const totales = (columna: 'tipo_ayuda' | 'prioridad') => () => { const { p, ejecutar } = consulta(); return ejecutar(`
    SELECT s.${columna}, COUNT(*) FILTER (WHERE s.estado = 'Pendiente')::int AS pendientes,
           COUNT(*) FILTER (WHERE s.estado = 'Aprobada')::int AS aprobadas,
           COUNT(*) FILTER (WHERE s.estado = 'Rechazada')::int AS rechazadas, COUNT(*)::int AS total
      ${base(p)} GROUP BY s.${columna} ORDER BY total DESC, s.${columna}`); };
  return [
    { id: 'listado', titulo: 'Solicitudes de ayuda', filas: () => { const { p, ejecutar } = consulta(); return ejecutar(`
      SELECT to_char(s.fecha_solicitud,'DD/MM/YYYY') AS fecha, s.id_solicitud AS numero, u.nombre || ' ' || u.apellido AS beneficiario,
             s.tipo_ayuda, s.prioridad, s.estado, s.descripcion ${base(p)} ORDER BY s.fecha_solicitud DESC, s.id_solicitud DESC LIMIT 5000`); } },
    { id: 'por_tipo', titulo: 'Totales por tipo de ayuda', filas: totales('tipo_ayuda') },
    { id: 'por_prioridad', titulo: 'Totales por prioridad', filas: totales('prioridad') },
  ];
}

const SOLO_COORDINACION = ['campanas', 'donantes', 'voluntarios_baja'];

export async function generarReporte(q: Query, actor: Actor): Promise<{ reporte: string; desde: string; hasta: string; secciones: Seccion[] }> {
  const reporte = String(q.reporte || '');
  const desde = String(q.desde || '2000-01-01');
  const hasta = String(q.hasta || '2999-12-31');
  const fechaValida = (f: string) => /^\d{4}-\d{2}-\d{2}$/.test(f) && !Number.isNaN(Date.parse(f)) && new Date(f).toISOString().startsWith(f);
  if (!fechaValida(desde) || !fechaValida(hasta) || desde > hasta) throw new ErrorReporte(400, 'Rango de fechas inválido.');
  if (reporte === 'usuarios' && !actor.esAdmin) throw new ErrorReporte(403, 'Este reporte está disponible solo para Administración.');
  if (SOLO_COORDINACION.includes(reporte) && !actor.esCoord) throw new ErrorReporte(403, 'Este reporte está disponible para Administración y Coordinación.');
  const top = Number(enLista(q, 'top', TOPS) || 10);

  let definiciones: Definicion[];
  switch (reporte) {
    case 'campanas': definiciones = reporteCampanas(q, desde, hasta, top); break;
    case 'donaciones': definiciones = reporteDonaciones(q, actor, desde, hasta, top); break;
    case 'donantes': definiciones = reporteDonantes(q, actor, desde, hasta, top); break;
    case 'voluntariado': definiciones = reporteVoluntariado(q, actor, desde, hasta, top); break;
    case 'voluntarios_baja': definiciones = reporteBajas(q, desde, hasta); break;
    case 'usuarios': definiciones = reporteUsuarios(q, desde, hasta); break;
    case 'solicitudes': definiciones = reporteSolicitudes(q, actor, desde, hasta); break;
    default: throw new ErrorReporte(400, 'Tipo de reporte no válido.');
  }
  const permitidas = definiciones.filter((d) => actor.esCoord || !d.soloCoord);
  const vista = String(q.vista || 'todo');
  const elegidas = vista === 'todo' ? permitidas : permitidas.filter((d) => d.id === vista);
  if (!elegidas.length) {
    if (definiciones.some((d) => d.id === vista)) throw new ErrorReporte(403, 'Esta consulta está disponible para Administración y Coordinación.');
    throw new ErrorReporte(400, 'Consulta no válida para este reporte.');
  }
  const secciones: Seccion[] = [];
  for (const d of elegidas) secciones.push({ id: d.id, titulo: d.titulo, nota: d.nota, filas: await d.filas() });
  return { reporte, desde, hasta, secciones };
}

// Listas para los selectores de filtros; las de personas solo para Administración y Coordinación
export async function opcionesReporte(actor: Actor) {
  const lista = async (sql: string, params: unknown[] = []) => (await pool.query(sql, params)).rows;
  const [campanas, categorias, actividades, voluntarios, responsables] = await Promise.all([
    lista('SELECT id_campana AS id, nombre FROM campana ORDER BY nombre'),
    lista('SELECT id_categoria AS id, nombre FROM donacion_categoria ORDER BY nombre'),
    actor.esCoord
      ? lista("SELECT id_actividad AS id, nombre || ' (' || to_char(fecha,'DD/MM/YYYY') || ')' AS nombre FROM actividad ORDER BY fecha DESC")
      : lista("SELECT a.id_actividad AS id, a.nombre || ' (' || to_char(a.fecha,'DD/MM/YYYY') || ')' AS nombre FROM actividad a WHERE EXISTS (SELECT 1 FROM participa p WHERE p.id_actividad = a.id_actividad AND p.id_voluntario = $1) ORDER BY a.fecha DESC", [actor.id]),
    actor.esCoord ? lista("SELECT u.id_usuario AS id, u.nombre || ' ' || u.apellido AS nombre FROM voluntario v JOIN usuario u USING (id_usuario) ORDER BY 2") : [],
    actor.esCoord ? lista("SELECT DISTINCT u.id_usuario AS id, u.nombre || ' ' || u.apellido AS nombre FROM voluntario_baja b JOIN usuario u ON u.id_usuario = b.dado_baja_por ORDER BY 2") : [],
  ]);
  return { campanas, categorias, actividades, voluntarios, responsables };
}
