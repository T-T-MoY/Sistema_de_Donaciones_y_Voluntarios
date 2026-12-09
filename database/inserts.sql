-- Initial and sample data for a fresh local installation.
SET app.seed_mode = 'on';

-- Accounts, campaigns and donation samples.

-- =========================================================
-- DATOS DE PRUEBA: MÓDULO GESTIÓN DE USUARIOS
-- =========================================================

-- 1. TABLA BASE: USUARIO (19 registros)
INSERT INTO usuario (id_usuario, nombre, apellido, correo, telefono, password, estado, fecha_registro, foto_url) VALUES
-- Administradores (IDs 1 y 2)
(1, 'Carla', 'Mamani Quispe', 'carla.admin@donacionesbo.org', '71234567', '$2a$12$SYkWhr2bVMvKyYplaVy.VeNLKFFtY6tMDp6E9MmPp2Rzqb7qgM2RO', 'Activo', '2026-01-10 09:00:00', '/uploads/perfiles/1795659256573.png'),
(2, 'Jorge', 'Fernandez Rojas', 'jorge.admin@donacionesbo.org', '71234568', '$2a$12$SYkWhr2bVMvKyYplaVy.VeNLKFFtY6tMDp6E9MmPp2Rzqb7qgM2RO', 'Activo', '2026-01-11 09:30:00', NULL),

-- Beneficiarios (IDs 3, 4 y 5)
(3, 'Rosa', 'Chambi Aguilar', 'rosa.chambi@gmail.com', '76001121', '$2a$12$SYkWhr2bVMvKyYplaVy.VeNLKFFtY6tMDp6E9MmPp2Rzqb7qgM2RO', 'Activo', '2026-02-01 10:00:00', NULL),
(4, 'Hector', 'Poma Yujra', 'hector.poma@gmail.com', '76001122', '$2a$12$SYkWhr2bVMvKyYplaVy.VeNLKFFtY6tMDp6E9MmPp2Rzqb7qgM2RO', 'Activo', '2026-02-02 11:15:00', NULL),
(5, 'Ana', 'Torrez Vidal', 'comedor.esperanza@gmail.com', '76001123', '$2a$12$SYkWhr2bVMvKyYplaVy.VeNLKFFtY6tMDp6E9MmPp2Rzqb7qgM2RO', 'Activo', '2026-02-03 14:20:00', NULL),

-- Donantes (IDs 6, 7, 8 y 9)
(6, 'Diego', 'Ramirez Soto', 'diego.ramirez@gmail.com', '76002201', '$2a$12$SYkWhr2bVMvKyYplaVy.VeNLKFFtY6tMDp6E9MmPp2Rzqb7qgM2RO', 'Activo', '2026-02-05 15:00:00', NULL),
(7, 'Sofia', 'Paredes Rivas', 'sofia.paredes@gmail.com', '76002202', '$2a$12$SYkWhr2bVMvKyYplaVy.VeNLKFFtY6tMDp6E9MmPp2Rzqb7qgM2RO', 'Activo', '2026-02-06 16:30:00', NULL),
(8, 'Andres', 'Guzman Flores', 'andres.guzman@gmail.com', '76002203', '$2a$12$SYkWhr2bVMvKyYplaVy.VeNLKFFtY6tMDp6E9MmPp2Rzqb7qgM2RO', 'Activo', '2026-02-07 09:45:00', NULL),
(9, 'Paola', 'Duran Vega', 'paola.duran@gmail.com', '76002204', '$2a$12$SYkWhr2bVMvKyYplaVy.VeNLKFFtY6tMDp6E9MmPp2Rzqb7qgM2RO', 'Inactivo', '2026-02-08 13:00:00', NULL), -- Cuenta inactiva para pruebas

-- Voluntarios (IDs 10, 11 y 12)
(10, 'Luis', 'Choque Apaza', 'luis.choque@gmail.com', '76003301', '$2a$12$SYkWhr2bVMvKyYplaVy.VeNLKFFtY6tMDp6E9MmPp2Rzqb7qgM2RO', 'Activo', '2026-02-10 08:30:00', NULL),
(11, 'Valeria', 'Nina Choque', 'valeria.nina@gmail.com', '76003302', '$2a$12$SYkWhr2bVMvKyYplaVy.VeNLKFFtY6tMDp6E9MmPp2Rzqb7qgM2RO', 'Activo', '2026-02-11 10:15:00', NULL),
(12, 'Sebastian', 'Vega Luna', 'sebastian.vega@gmail.com', '76003303', '$2a$12$SYkWhr2bVMvKyYplaVy.VeNLKFFtY6tMDp6E9MmPp2Rzqb7qgM2RO', 'Activo', '2026-02-12 17:00:00', NULL),

-- Nuevos usuarios para casos de prueba en campañas y actividades (IDs 13 a 17)
(13, 'Mariana', 'Rios Gomez', 'mariana.rios@gmail.com', '76004401', '$2a$12$SYkWhr2bVMvKyYplaVy.VeNLKFFtY6tMDp6E9MmPp2Rzqb7qgM2RO', 'Activo', '2026-02-15 10:00:00', NULL),
(14, 'Rodrigo', 'Mendez Paz', 'rodrigo.mendez@gmail.com', '76004402', '$2a$12$SYkWhr2bVMvKyYplaVy.VeNLKFFtY6tMDp6E9MmPp2Rzqb7qgM2RO', 'Activo', '2026-02-16 11:30:00', NULL),
(15, 'Gabriela', 'Morales Quiroga', 'gabriela.morales@gmail.com', '76004403', '$2a$12$SYkWhr2bVMvKyYplaVy.VeNLKFFtY6tMDp6E9MmPp2Rzqb7qgM2RO', 'Activo', '2026-02-17 14:00:00', NULL),
(16, 'Fernando', 'Castro Flores', 'fernando.castro@gmail.com', '76004404', '$2a$12$SYkWhr2bVMvKyYplaVy.VeNLKFFtY6tMDp6E9MmPp2Rzqb7qgM2RO', 'Activo', '2026-02-18 16:15:00', NULL),
(17, 'Lucia', 'Fernandez Prado', 'lucia.fernandez@gmail.com', '76004405', '$2a$12$SYkWhr2bVMvKyYplaVy.VeNLKFFtY6tMDp6E9MmPp2Rzqb7qgM2RO', 'Activo', '2026-02-19 09:20:00', NULL),

-- Usuarios adicionales registrados (IDs 18 y 19)
(18, 'Limbert Moises', 'Perez Herrera', 'moy734110@gmail.com', '68024443', '$2b$10$HJSfSsd.uhU3gRlMGs6B3OHpuDSqtR.dJhg6MSPx6AHiVusEHMJoi', 'Activo', '2026-11-26 03:54:34.895854', '/uploads/perfiles/1795842886537.jpeg'),
(19, 'Adrian Joel', 'Apaza Conde', 'adrian1101apz@gmail.com', '76211753', '$2b$10$nwxbpD.ID1BGeqxmPNDcE.pdsvFnaV2jQNVKdupWiauF27yxK1E02', 'Activo', '2026-11-28 02:58:07.676628', '/uploads/perfiles/1795834750349.jpg');


-- =========================================================
-- 2. SUBTIPOS POR ROL
-- =========================================================

-- ---------- ADMINISTRADOR ----------
INSERT INTO administrador (id_usuario) VALUES
(1),
(2);

-- ---------- DONANTE ----------
-- Todos los que se registran nacen como donantes (IDs 3 a 19),
-- los que no dieron ubicación quedan con dirección y coordenadas NULL.
INSERT INTO donante (id_usuario, direccion, ubi_latitud, ubi_longitud) VALUES
(3,  NULL, NULL, NULL),
(4,  NULL, NULL, NULL),
(5,  NULL, NULL, NULL),
(6, 'Av. Busch #123, Miraflores, La Paz', -16.50384500, -68.12153200),
(7, 'Av. Arce #789, San Jorge, La Paz', -16.50912300, -68.12489100),
(8, 'Av. Ballivián #56, Calacoto, La Paz', -16.54123400, -68.08567800),
(9, 'Av. 6 de Agosto #300, Sopocachi, La Paz', -16.50765400, -68.12891000),
(10, NULL, NULL, NULL),
(11, NULL, NULL, NULL),
(12, NULL, NULL, NULL),
(13, NULL, NULL, NULL),
(14, NULL, NULL, NULL),
(15, 'Calle 21 de Calacoto #450, La Paz', -16.53812000, -68.08234000),
(16, NULL, NULL, NULL),
(17, NULL, NULL, NULL),
(18, NULL, NULL, NULL),
(19, NULL, NULL, NULL);

-- ---------- VOLUNTARIO ----------
-- Luis (10): coordinador, aprobado por el admin Carla (1)
-- Valeria (11): aprobada por el coordinador Luis (10)
-- Sebastian (12): inicia como Pendiente y queda Aprobado automáticamente al
--   registrar asistencia en la actividad 5 (regla de negocio del sistema)
INSERT INTO voluntario (id_usuario, habilidades, disponibilidad, fecha_registro, es_coordinador, estado, revisado_por, fecha_revision) VALUES
(10, ARRAY['Logistica', 'Conduccion y Transporte', 'Carga'], 'Fines de semana', '2026-02-10 08:30:00', TRUE, 'Aprobado', 1, '2026-02-10 12:00:00'),
(11, ARRAY['Primeros Auxilios', 'Atencion Social', 'Organizacion'], 'Tardes (14:00 - 19:00)', '2026-02-11 10:15:00', FALSE, 'Aprobado', 10, '2026-02-12 09:00:00'),
(12, ARRAY['Cocina y Alimentacion', 'Inventario', 'Logistica'], 'Tiempo completo', '2026-02-12 17:00:00', FALSE, 'Pendiente', NULL, NULL),
(13, ARRAY['Educacion', 'Apoyo Pedagogico', 'Atencion Infantil'], 'Tardes y fines de semana', '2026-02-15 10:00:00', FALSE, 'Aprobado', 1, '2026-02-15 12:00:00'),
(14, ARRAY['Rescate', 'Primeros Auxilios', 'Bombero', 'Logistica'], 'Disponibilidad inmediata para emergencias', '2026-02-16 11:30:00', TRUE, 'Aprobado', 1, '2026-02-16 14:00:00'),
(17, ARRAY['Clasificacion', 'Inventario', 'Logistica'], 'Fines de semana', '2026-02-19 09:20:00', FALSE, 'Aprobado', 10, '2026-02-20 09:00:00');

-- ---------- BENEFICIARIO ----------
-- Rosa (3): verificada por Carla (1)
-- Hector (4): Pendiente, para probar la verificación
-- Ana (5): verificada por Jorge (2)
INSERT INTO beneficiario (id_usuario, tipo_beneficiario, documento, direccion, necesidad, descripcion, estado, revisado_por, fecha_revision) VALUES
(3, 'Persona', '5612345', 'Av. Buenos Aires #450, Zona Max Paredes, La Paz', 'Medicamentos e insumos médicos', 'Adulto mayor que requiere tratamiento mensual continuo.', 'Verificado', 1, '2026-02-03 09:00:00'),
(4, 'Familia', '6123456', 'Calle 4 #120, Villa Fátima, La Paz', 'Canasta familiar y ropa de abrigo', 'Familia de 5 integrantes afectada por pérdida de empleo.', 'Pendiente', NULL, NULL),
(5, 'Institucion', '1020304025', 'Av. Periférica #890, Zona Achachicala, La Paz', 'Alimentos no perecederos', 'Comedor popular infantil que atiende a 60 niños diariamente.', 'Verificado', 2, '2026-02-04 10:30:00');


-- =========================================================
-- 3. SINCRONIZAR SECUENCIA DE IDs EN POSTGRESQL
-- =========================================================
SELECT setval('usuario_id_usuario_seq', (SELECT MAX(id_usuario) FROM usuario));

-- =========================================================
-- 4. CATÁLOGOS INICIALES DE GESTIÓN DE DONACIONES
-- Se agregan al mismo archivo de inserts; no se modifican los registros
-- ni los roles de Gestión de Usuarios definidos anteriormente.
-- =========================================================
INSERT INTO unidad_medida (codigo, nombre, permite_decimales) VALUES
    ('UNI', 'Unidad', FALSE),
    ('KG', 'Kilogramo', TRUE),
    ('LT', 'Litro', TRUE),
    ('CAJA', 'Caja', FALSE),
    ('PAQ', 'Paquete', FALSE),
    ('BOLSA', 'Bolsa', FALSE)
ON CONFLICT (codigo) DO NOTHING;

INSERT INTO donacion_categoria (nombre, tipo) VALUES
    ('Granos y cereales', 'ALIMENTO'),
    ('Enlatados y conservas', 'ALIMENTO'),
    ('Lácteos y derivados', 'ALIMENTO'),
    ('Frutas y verduras', 'ALIMENTO'),
    ('Bebidas', 'ALIMENTO'),
    ('Otros alimentos', 'ALIMENTO'),
    ('Ropa y calzado', 'MATERIAL'),
    ('Útiles escolares', 'MATERIAL'),
    ('Higiene personal', 'MATERIAL'),
    ('Muebles y enseres', 'MATERIAL'),
    ('Insumos médicos', 'MATERIAL'),
    ('Otros materiales', 'MATERIAL')
ON CONFLICT (tipo, nombre) DO NOTHING;

-- =========================================================
-- 5. MÓDULO 3: GESTIÓN DE CAMPAÑAS Y ACTIVIDADES
-- =========================================================

-- ---------- CAMPAÑAS (Activas, Planificadas/Futuras, Pausadas y Finalizadas) ----------
INSERT INTO campana (id_campana, nombre, descripcion, portada_url, fecha_inicio, fecha_fin, objetivo_recaudacion, estado, id_administrador, fecha_creacion) VALUES
(1, 'Campaña Solidaria Incendios Chiquitanía 2026',
    'Recaudación de víveres, agua, herramientas y fondos para bomberos voluntarios y familias afectadas por los incendios forestales en la Chiquitanía.',
    'https://images.unsplash.com/photo-1542601906990-b4d3fb778b09?w=800',
    '2026-01-01', '2026-12-31', 50000.00, 'Activa', 1, '2026-01-01 10:00:00'),
(2, 'Campaña Frío Cero - Abriguemos La Paz (Invierno 2026)',
    'Colecta masiva de ropa de invierno, chamarras, frazadas y mantas térmicas para personas en situación de calle y familias vulnerables ante el frío altiplánico.',
    'https://images.unsplash.com/photo-1516762689617-e1cffcef479d?w=800',
    '2026-05-01', '2026-12-31', 25000.00, 'Planificada', 2, '2026-02-28 11:30:00'),
(3, 'Campaña Banco de Alimentos para Comedores Populares',
    'Recolección permanente y masiva de alimentos secos, granos, conservas e insumos de primera necesidad para abastecer a 8 comedores comunitarios.',
    'https://images.unsplash.com/photo-1593113598332-cd288d649433?w=800',
    '2026-01-01', '2026-12-31', 35000.00, 'Activa', 1, '2026-01-14 08:00:00'),
(4, 'Campaña Mochila Solidaria Escolar 2026',
    'Dotación de material pedagógico, cuadernos y mochilas para 200 estudiantes de primaria en zonas periurbanas de La Paz y El Alto.',
    'https://images.unsplash.com/photo-1503676260728-1c00da094a0b?w=800',
    '2026-01-15', '2026-02-20', 15000.00, 'Finalizada', 1, '2026-01-10 09:00:00'),
(5, 'Campaña Reconstrucción Comunitaria Yungas 2026',
    'Apoyo a comunidades afectadas por deslizamientos en la región de los Yungas con materiales, vituallas y cuadrillas de reconstrucción.',
    'https://images.unsplash.com/photo-1590402494682-cd3fb53b1f70?w=800',
    '2026-02-01', '2026-11-30', 40000.00, 'Activa', 1, '2026-02-01 08:00:00'),
(6, 'Campaña Brigadas de Salud y Atención Médica Rural',
    'Jornadas de atención médica primaria, triaje odontológico y entrega de insumos de salud en comunidades rurales dispersas.',
    'https://images.unsplash.com/photo-1576765608535-5f04d1e3f289?w=800',
    '2026-03-01', '2026-10-31', 30000.00, 'Pausada', 2, '2026-02-15 09:00:00'),
(7, 'Campaña Reforestación y Protección Ambiental Illimani',
    'Iniciativa ecológica comunitaria para plantación de árboles nativos y cuidado de vertientes (Campaña inicial con 0 actividades asociadas).',
    'https://images.unsplash.com/photo-1542601906990-b4d3fb778b09?w=800',
    '2026-06-01', '2026-12-15', 20000.00, 'Planificada', 1, '2026-02-20 10:00:00'),
(8, 'Campaña Emergencia Inundaciones Río Abajo 2025',
    'Campaña finalizada tras la provisión de gaviones, herramientas pesadas y alimentos de emergencia para comunidades de Río Abajo.',
    'https://images.unsplash.com/photo-1547683905-f686c993aae5?w=800',
    '2025-11-01', '2025-12-31', 18000.00, 'Finalizada', 1, '2025-10-20 09:00:00')
ON CONFLICT (id_campana) DO UPDATE 
SET nombre = EXCLUDED.nombre, descripcion = EXCLUDED.descripcion, portada_url = EXCLUDED.portada_url, estado = EXCLUDED.estado, fecha_inicio = EXCLUDED.fecha_inicio, fecha_fin = EXCLUDED.fecha_fin;

SELECT setval('campana_id_campana_seq', COALESCE((SELECT MAX(id_campana) FROM campana), 8));

-- ---------- DONACIONES DE PRUEBA (Campañas, Solicitudes e Inventario) ----------
INSERT INTO donacion (id_donacion, codigo, donante_usuario_id, registrado_por_usuario_id, voluntario_usuario_id, tipo_donacion, modalidad, cantidad, cantidad_recibida, descripcion, fecha_donacion, campana_id, estado) VALUES
-- Campaña 1 (Incendios)
(1, 'DON-2026-0001', 6, 1, 10, 'ALIMENTO', 'PRESENCIAL', 50.00, 50.00, 'Donación de arroz para brigadas de bomberos (Campaña Incendios)', '2026-03-02 10:30:00', 1, 'ASIGNADA_PARCIAL'),
(3, 'DON-2026-0003', 8, 1, NULL, 'ECONOMICO', 'ONLINE', 1500.00, 1500.00, 'Aporte económico para compra de agua y combustible (Campaña Incendios)', '2026-03-04 16:45:00', 1, 'REGISTRADA'),
-- Campaña 3 (Banco de Alimentos)
(4, 'DON-2026-0004', 6, 1, NULL, 'ECONOMICO', 'ONLINE', 800.00, 800.00, 'Donación monetaria por QR para raciones de comedores infantiles', '2026-02-20 11:00:00', 3, 'REGISTRADA'),
-- Campaña 4 (Mochila Escolar - Finalizada)
(5, 'DON-2026-0005', 7, 1, NULL, 'MATERIAL', 'ONLINE', 100.00, 100.00, 'Donación de paquetes escolares y cuadernos (Campaña Mochilas)', '2026-01-25 15:30:00', 4, 'ASIGNADA_TOTAL'),
-- Donaciones Directas al INVENTARIO GENERAL (Presenciales, campana_id = NULL)
(2, 'DON-2026-0002', 7, 1, 10, 'MATERIAL', 'PRESENCIAL', 30.00, 30.00, 'Donación física de chompas de lana en sede central para almacén general', '2026-03-03 14:00:00', NULL, 'REGISTRADA'),
(6, 'DON-2026-0006', 8, 1, 10, 'MATERIAL', 'PRESENCIAL', 20.00, 20.00, 'Frazadas térmicas entregadas en oficina de acopio', '2026-03-04 17:00:00', NULL, 'REGISTRADA'),
-- Donación orientada a Solicitud de Ayuda Familiar
(7, 'DON-2026-0007', 6, 1, NULL, 'ALIMENTO', 'ONLINE', 25.00, 25.00, 'Canasta con víveres para apoyo a familias vulnerables', '2026-03-05 09:15:00', NULL, 'ASIGNADA_TOTAL'),
-- Donación Campaña 5 (Yungas)
(8, 'DON-2026-0008', 15, 1, NULL, 'ECONOMICO', 'ONLINE', 5000.00, 5000.00, 'Aporte solidario para compra de herramientas y cemento (Campaña Yungas)', '2026-02-18 10:00:00', 5, 'REGISTRADA')
ON CONFLICT (id_donacion) DO UPDATE 
SET codigo = EXCLUDED.codigo, campana_id = EXCLUDED.campana_id, estado = EXCLUDED.estado;

-- Detalles
INSERT INTO detalle_alimento (id_donacion, categoria_id, nombre_producto, unidad_medida_id, fecha_vencimiento) VALUES
(1, 1, 'Arroz de grano seleccionado', 2, '2026-12-31'),
(7, 1, 'Canasta de granos surtidos', 2, '2026-11-30')
ON CONFLICT (id_donacion) DO NOTHING;

INSERT INTO detalle_material (id_donacion, categoria_id, nombre_material, estado_material, unidad_medida_id) VALUES
(2, 7, 'Chompas de lana variadas', 'NUEVO', 1),
(5, 8, 'Útiles escolares y cuadernos', 'NUEVO', 5),
(6, 7, 'Frazadas térmicas polares', 'NUEVO', 1)
ON CONFLICT (id_donacion) DO NOTHING;

INSERT INTO detalle_economico (id_donacion, monto, moneda_codigo, metodo_pago, referencia_pago) VALUES
(3, 1500.00, 'BOB', 'QR', 'BCP-QR-891230491'),
(4, 800.00, 'BOB', 'TRANSFERENCIA', 'BNB-TR-40019283'),
(8, 5000.00, 'BOB', 'TRANSFERENCIA', 'BNB-TR-99081234')
ON CONFLICT (id_donacion) DO NOTHING;

-- Recepciones: reflejan lo efectivamente recibido en donacion.cantidad_recibida.
-- Las recepciones de BIEN disparan fn_ingresar_donacion_a_inventario y crean
-- las partidas del inventario central; las de DINERO no generan existencias.
INSERT INTO donacion_recepciones
    (id_recepcion, donacion_id, tipo_recepcion, cantidad_declarada, cantidad_aceptada,
     metodo_pago, referencia, fecha_recepcion, recibido_por_usuario_id, estado, observaciones)
VALUES
    (1, 1, 'BIEN',   50.00,   50.00, NULL,          NULL,                  '2026-03-02 11:00:00', 1, 'ACEPTADA', 'Arroz verificado y pesado en almacén central.'),
    (2, 2, 'BIEN',   30.00,   30.00, NULL,          NULL,                  '2026-03-03 15:00:00', 1, 'ACEPTADA', 'Chompas clasificadas por talla.'),
    (3, 3, 'DINERO', 1500.00, 1500.00, 'QR',        'BCP-QR-891230491',    '2026-03-04 17:00:00', 1, 'ACEPTADA', 'Pago por QR conciliado en cuenta institucional.'),
    (4, 4, 'DINERO', 800.00,  800.00,  'TRANSFERENCIA', 'BNB-TR-40019283', '2026-02-20 12:00:00', 1, 'ACEPTADA', 'Transferencia bancaria verificada.'),
    (5, 5, 'BIEN',   100.00,  100.00, NULL,          NULL,                  '2026-01-25 16:30:00', 1, 'ACEPTADA', 'Paquetes escolares contados y sellados.'),
    (6, 6, 'BIEN',   20.00,   20.00, NULL,          NULL,                  '2026-03-04 18:00:00', 1, 'ACEPTADA', 'Frazadas recibidas en la oficina de acopio.'),
    (7, 7, 'BIEN',   25.00,   25.00, NULL,          NULL,                  '2026-03-05 10:00:00', 1, 'ACEPTADA', 'Canastas armadas y verificadas.'),
    (8, 8, 'DINERO', 5000.00, 5000.00, 'TRANSFERENCIA', 'BNB-TR-99081234', '2026-02-18 11:00:00', 1, 'ACEPTADA', 'Aporte conciliado para la campaña de los Yungas.')
ON CONFLICT (id_recepcion) DO NOTHING;

SELECT setval('donacion_codigo_seq', COALESCE((SELECT MAX(id_donacion) FROM donacion), 8));



-- Requests are needed by donation assignments and activities below.

INSERT INTO solicitud_ayuda
  (id_solicitud, beneficiario_usuario_id, tipo_ayuda, descripcion, prioridad,
   fecha_solicitud, estado, creado_por)
VALUES
  (1, 3, 'Salud', 'Solicitud de medicamentos mensuales para presión arterial y revisiones básicas de salud.', 'Alta', '2026-11-20', 'Aprobada', 3),
  (2, 4, 'Alimentaria', 'Necesitamos una canasta familiar mensual y alimentos infantiles para seis integrantes.', 'Alta', '2026-11-21', 'Aprobada', 4),
  (3, 5, 'Alimentaria', 'Requerimos arroz, fideo, azúcar y aceite para el comedor popular infantil semanal.', 'Media', '2026-11-22', 'Aprobada', 5),
  (4, 4, 'Vivienda', 'Se solicita apoyo para impermeabilización y reparación del techo de la vivienda familiar.', 'Media', '2026-11-23', 'Pendiente', 4),
  (5, 3, 'Material', 'Solicitud de silla de ruedas ligera y materiales para mejorar la movilidad en el hogar.', 'Alta', '2026-11-24', 'Pendiente', 3),
  (6, 5, 'Economica', 'Se solicita apoyo económico para adquirir combustible destinado a las jornadas comunitarias.', 'Baja', '2026-11-25', 'Rechazada', 5)
ON CONFLICT (id_solicitud) DO UPDATE SET
  beneficiario_usuario_id = EXCLUDED.beneficiario_usuario_id,
  tipo_ayuda = EXCLUDED.tipo_ayuda,
  descripcion = EXCLUDED.descripcion,
  prioridad = EXCLUDED.prioridad,
  fecha_solicitud = EXCLUDED.fecha_solicitud,
  estado = EXCLUDED.estado,
  creado_por = EXCLUDED.creado_por;

-- Assignments, activities and volunteer samples.

-- Asignación de Donaciones a Beneficiarios y Solicitudes
INSERT INTO asignacion_donacion (id_asignacion, donacion_id, beneficiario_usuario_id, solicitud_ayuda_id, cantidad, fecha_asignacion, administrador_usuario_id, estado, observaciones) VALUES
(1, 7, 4, 1, 25.00, '2026-03-06 10:00:00', 1, 'ACTIVA', 'Asignada a la Familia Poma según solicitud de ayuda evaluada'),
(2, 1, 5, NULL, 20.00, '2026-03-07 11:30:00', 1, 'ACTIVA', 'Entrega parcial de 20 kg de arroz para Comedor Infantil Esperanza'),
(3, 5, 5, NULL, 100.00, '2026-02-19 09:00:00', 1, 'ACTIVA', 'Asignación total de kits escolares al Comedor Infantil Esperanza')
ON CONFLICT (id_asignacion) DO NOTHING;

-- ---------- ACTIVIDADES (Campañas, Solicitudes e Inventario) ----------
INSERT INTO actividad (id_actividad, nombre, descripcion, fecha, hora_inicio, hora_fin, lugar, max_voluntarios, tipo_actividad, solicitud_ayuda_id, id_donacion, estado, creado_por_usuario_id, fecha_creacion) VALUES
-- Actividades para Campaña 1 (Incendios)
(1, 'Clasificación y empaque de víveres para bomberos',
    'Recepción, armado de raciones secas e hidratación para brigadistas de la Chiquitanía.',
    '2026-03-10', '08:30:00', '13:00:00', 'Sede Central - Almacén Miraflores', 10, 'CAMPANA', NULL, NULL, 'Planificada', 1, '2026-03-01 10:00:00'),
(2, 'Colecta y recepción de donaciones en Plaza Mayor',
    'Punto presencial de acopio de vituallas, herramientas y alimentos no perecederos.',
    '2026-03-12', '09:00:00', '18:00:00', 'Plaza Mayor de San Francisco', 15, 'CAMPANA', NULL, NULL, 'Planificada', 1, '2026-03-01 11:00:00'),
(6, 'Distribución de kits de hidratación a brigadas',
    'Entrega y abastecimiento en cuartel de bomberos voluntarios antes de salida a campo.',
    '2026-03-15', '07:00:00', '11:30:00', 'Cuartel Bomberos Voluntarios Zona Sur', 8, 'CAMPANA', NULL, NULL, 'Planificada', 1, '2026-03-02 14:00:00'),

-- Actividades para Campaña 2 (Frío Cero - Futura)
(3, 'Selección y doblado de ropa de invierno',
    'Separación de ropa por tallas, abrigo y verificación de estado en taller de clasificación.',
    '2026-05-05', '14:00:00', '18:30:00', 'Centro Comunitario Sopocachi', 8, 'CAMPANA', NULL, NULL, 'Planificada', 2, '2026-03-02 09:30:00'),
(7, 'Jornada nocturna de reparto de mantas térmicas',
    'Brigada de recorrido nocturno para entrega de frazadas y sopa caliente a personas sin techo.',
    '2026-05-15', '19:00:00', '23:00:00', 'Puntos estratégicos Centro y Terminal de Buses', 12, 'CAMPANA', NULL, NULL, 'Planificada', 2, '2026-03-03 10:00:00'),

-- Actividades para Campaña 3 (Banco de Alimentos)
(8, 'Acopio y empaque de granos para comedores',
    'Pesaje y sellado de paquetes de arroz, fideo y lenteja para comedores populares.',
    '2026-03-18', '09:00:00', '14:00:00', 'Sede Central - Galpón Achachicala', 10, 'CAMPANA', NULL, NULL, 'En_Curso', 1, '2026-03-03 16:00:00'),

-- Actividad para Campaña 4 (Mochila Escolar - Finalizada)
(9, 'Armado y entrega de 100 mochilas escolares',
    'Jornada de armado de útiles y entrega formal a niños beneficiarios del comedor popular.',
    '2026-02-18', '08:30:00', '12:30:00', 'Comedor Popular Esperanza, Zona Achachicala', 6, 'CAMPANA', NULL, NULL, 'Finalizada', 1, '2026-01-20 09:00:00'),

-- Actividades vinculadas a SOLICITUDES DE AYUDA
(5, 'Entrega de víveres a familia damnificada',
    'Distribución directa de canasta de alimentos a la Familia Poma según solicitud de ayuda evaluada.',
    '2026-03-08', '15:00:00', '17:00:00', 'Zona Villa Fátima', 3, 'SOLICITUD_AYUDA', 1, NULL, 'Finalizada', 1, '2026-03-04 11:00:00'),
(10, 'Traslado de medicamentos a adulto mayor',
    'Apoyo a la Sra. Rosa Chambi con entrega y verificación de recetas médicas a domicilio.',
    '2026-03-20', '10:00:00', '12:00:00', 'Av. Buenos Aires #450, Max Paredes', 2, 'SOLICITUD_AYUDA', 2, NULL, 'Planificada', 1, '2026-03-04 12:00:00'),

-- Actividades vinculadas al INVENTARIO GENERAL
(4, 'Recojo a domicilio de donaciones voluminosas',
    'Traslado de ropa y alimentos desde el domicilio de donantes hasta el almacén central.',
    '2026-03-05', '10:00:00', '12:30:00', 'Zona Sur - Calacoto', 4, 'INVENTARIO', NULL, 2, 'Finalizada', 1, '2026-03-03 15:00:00'),
(11, 'Jornada general de conteo e inventariado en almacén',
    'Organización de estantes, recuento físico de bienes y control de stock en almacén central.',
    '2026-03-25', '09:00:00', '15:00:00', 'Almacén General Miraflores', 6, 'INVENTARIO', NULL, NULL, 'Planificada', 1, '2026-03-05 08:30:00'),

-- Actividades para Campaña 5 (Yungas - Activa)
(12, 'Cuadrilla de remoción y limpieza de vías de acceso',
    'Apoyo a vecinos en desmonte de piedras y habilitación de caminos comunitarios de herradura.',
    '2026-03-22', '07:30:00', '13:00:00', 'Municipio de Chulumani, Sector Puente', 3, 'CAMPANA', NULL, NULL, 'Planificada', 1, '2026-02-15 10:00:00'),
(13, 'Inspección técnica y censo comunal de necesidades',
    'Levantamiento de fichas técnicas para cuantificar daños y priorizar entregas humanitarias.',
    '2026-03-23', '08:00:00', '14:00:00', 'Comunidad Huancané, Yungas', 10, 'CAMPANA', NULL, NULL, 'Planificada', 1, '2026-02-16 11:00:00'),

-- Actividad para Campaña 8 (Inundaciones - Finalizada)
(14, 'Distribución de kits de aseo e higiene en albergue',
    'Entrega de jabón, desinfectante y bidones para agua a damnificados por desborde de río.',
    '2025-12-20', '09:00:00', '13:00:00', 'Albergue Comunal Mecapaca', 5, 'CAMPANA', NULL, NULL, 'Finalizada', 1, '2025-12-10 09:00:00'),

-- Actividad Cancelada de prueba para Campaña 1 (NO debe contar en total_actividades)
(15, 'Feria barrial ecológica y colecta de herramientas',
    'Actividad cancelada por condiciones meteorológicas adversas en el punto de encuentro.',
    '2026-03-11', '10:00:00', '14:00:00', 'Parque Urbano Central', 8, 'CAMPANA', NULL, NULL, 'Cancelada', 1, '2026-02-18 10:00:00'),

-- Actividad para Campaña 6 (Salud Rural - Pausada)
(16, 'Jornada médica preventiva y triaje de campo',
    'Atención médica básica y registro preventivo de niños y adultos mayores.',
    '2026-04-10', '08:30:00', '16:00:00', 'Centro de Salud Rural Palca', 6, 'CAMPANA', NULL, NULL, 'Planificada', 2, '2026-02-20 14:00:00'),

-- Actividad General sin Campaña (Autónoma)
(17, 'Taller de capacitación de brigadistas en primeros auxilios',
    'Entrenamiento intensivo en maniobras RCP, vendajes y protocolos de evacuación ciudadana.',
    '2026-04-05', '09:00:00', '13:00:00', 'Auditorio Central Miraflores', 15, 'GENERAL', NULL, NULL, 'Planificada', 1, '2026-02-22 09:00:00'),

-- Actividad de Inventario
(18, 'Clasificación de medicinas e insumos médicos recibidos',
    'Separación de lotes, control de precintos y fechas de caducidad en estantes sanitarios.',
    '2026-03-28', '14:00:00', '18:00:00', 'Almacén Central - Sección Sanitaria', 5, 'INVENTARIO', NULL, NULL, 'Planificada', 1, '2026-02-25 15:00:00'),

-- Actividad en Curso con Asistencias y Faltas
(19, 'Jornada de entrega comunitaria en comedor popular',
    'Recepción y entrega de raciones calientes en el Comedor Infantil Achachicala.',
    '2026-03-19', '11:00:00', '15:00:00', 'Comedor Achachicala', 4, 'CAMPANA', NULL, NULL, 'En_Curso', 1, '2026-03-01 12:00:00')
ON CONFLICT (id_actividad) DO UPDATE
SET nombre = EXCLUDED.nombre, descripcion = EXCLUDED.descripcion, fecha = EXCLUDED.fecha, estado = EXCLUDED.estado;

SELECT setval('actividad_id_actividad_seq', COALESCE((SELECT MAX(id_actividad) FROM actividad), 19));

-- ---------- FOTOS INICIALES DE ACTIVIDADES (ALMACENAMIENTO LOCAL) ----------
INSERT INTO actividad_foto (id_actividad, nombre_original, clave_almacenamiento, mime_type, tamanio_bytes, subido_por_usuario_id) VALUES
(1,  'empaque-viveres-bomberos.png',    'seed-actividad-1.png',  'image/png', 13598, 1),
(2,  'colecta-plaza-mayor.png',         'seed-actividad-2.png',  'image/png', 16916, 1),
(3,  'seleccion-ropa-invierno.png',     'seed-actividad-3.png',  'image/png', 15130, 2),
(4,  'recojo-domicilio-donaciones.png', 'seed-actividad-4.png',  'image/png', 15045, 1),
(5,  'entrega-viveres-familia.png',     'seed-actividad-5.png',  'image/png', 15442, 1),
(6,  'kits-hidratacion-brigadas.png',   'seed-actividad-6.png',  'image/png', 14498, 1),
(7,  'jornada-nocturna-mantas.png',     'seed-actividad-7.png',  'image/png', 18309, 2),
(8,  'acopio-granos-comedores.png',     'seed-actividad-8.png',  'image/png', 15721, 1),
(9,  'entrega-mochilas-escolares.png',  'seed-actividad-9.png',  'image/png', 15568, 1),
(10, 'traslado-medicamentos.png',       'seed-actividad-10.png', 'image/png', 16164, 1),
(11, 'conteo-inventario-almacen.png',   'seed-actividad-11.png', 'image/png', 14144, 1),
(12, 'limpieza-vias-yungas.png',        'seed-actividad-12.png', 'image/png', 18003, 1),
(13, 'censo-comunal-yungas.png',        'seed-actividad-13.png', 'image/png', 16219, 1),
(14, 'kits-aseo-mecapaca.png',          'seed-actividad-14.png', 'image/png', 15638, 1),
(15, 'feria-barrial-ecologica.png',     'seed-actividad-15.png', 'image/png', 17005, 1),
(16, 'jornada-medica-palca.png',        'seed-actividad-16.png', 'image/png', 14437, 2),
(17, 'capacitacion-primeros-auxilios.png','seed-actividad-17.png','image/png', 12874, 1),
(18, 'clasificacion-medicinas.png',     'seed-actividad-18.png', 'image/png', 14574, 1),
(19, 'comedor-popular-achachicala.png', 'seed-actividad-19.png', 'image/png', 12113, 1)
ON CONFLICT (clave_almacenamiento) DO NOTHING;

SELECT setval('actividad_foto_id_foto_seq', COALESCE((SELECT MAX(id_foto) FROM actividad_foto), 19));

-- ---------- ASIGNACIÓN ACTIVIDAD - CAMPAÑA (ACTIVIDAD_CAMPAÑA) ----------
INSERT INTO actividad_campana (id_actividad, id_campana, fecha_asignacion) VALUES
-- Campaña 1 (Incendios)
(1, 1, '2026-03-01 10:30:00'),
(2, 1, '2026-03-01 11:30:00'),
(6, 1, '2026-03-02 14:30:00'),
(15, 1, '2026-02-18 10:30:00'), -- Cancelada, para probar que no suma
-- Campaña 2 (Frío Cero)
(3, 2, '2026-03-02 10:00:00'),
(7, 2, '2026-03-03 10:30:00'),
-- Campaña 3 (Banco Alimentos)
(8, 3, '2026-03-03 16:30:00'),
(19, 3, '2026-03-01 12:30:00'),
-- Campaña 4 (Mochilas - Finalizada)
(9, 4, '2026-01-20 09:30:00'),
-- Campaña 5 (Yungas - Activa)
(12, 5, '2026-02-15 10:30:00'),
(13, 5, '2026-02-16 11:30:00'),
-- Campaña 6 (Salud Rural - Pausada)
(16, 6, '2026-02-20 14:30:00'),
-- Campaña 8 (Inundaciones - Finalizada)
(14, 8, '2025-12-10 09:30:00')
ON CONFLICT (id_actividad, id_campana) DO NOTHING;

-- ---------- PARTICIPACIÓN DE VOLUNTARIOS (PARTICIPA) ----------
INSERT INTO participa (id_participacion, id_voluntario, id_actividad, fecha_inscripcion, asistio, estado, observaciones, horas_acreditadas, fecha_asistencia, marcado_por_usuario_id) VALUES
-- Actividad 1 (Campaña 1): Luis, Valeria y Andres inscritos
(1, 10, 1, '2026-03-02 09:00:00', FALSE, 'Inscrito', 'Coordinador general del grupo de clasificación', 0.00, NULL, NULL),
(2, 11, 1, '2026-03-02 09:30:00', FALSE, 'Inscrito', 'Encargada de botiquín y primeros auxilios', 0.00, NULL, NULL),
(6, 8,  1, '2026-03-03 11:00:00', FALSE, 'Inscrito', 'Voluntario en armado de paquetes', 0.00, NULL, NULL),

-- Actividad 2 (Campaña 1): Sofia inscrita
(7, 7,  2, '2026-03-04 10:00:00', FALSE, 'Inscrito', 'Recepción de donaciones en carpa central', 0.00, NULL, NULL),

-- Actividad 4 (Inventario - Finalizada): Luis y Diego
(3, 10, 4, '2026-03-03 16:00:00', TRUE, 'Asistio', 'Condujo la movilidad para el recojo', 2.50, '2026-03-05 12:30:00', 1),
(4, 6,  4, '2026-03-03 16:15:00', TRUE, 'Asistio', 'Ayudó en la carga y descarga de bienes', 2.50, '2026-03-05 12:30:00', 1),

-- Actividad 5 (Solicitud de Ayuda - Finalizada): Sebastian y Valeria
(5, 12, 5, '2026-03-06 10:00:00', TRUE, 'Asistio', 'Entrega y verificación en terreno', 2.00, '2026-03-08 17:00:00', 1),
(8, 11, 5, '2026-03-06 10:30:00', TRUE, 'Asistio', 'Acompañamiento social a la familia', 2.00, '2026-03-08 17:00:00', 1),

-- Actividad 8 (Campaña 3): Valeria
(9, 11, 8, '2026-03-05 14:00:00', FALSE, 'Inscrito', 'Supervisión de pesaje de granos', 0.00, NULL, NULL),

-- Actividad 9 (Campaña 4 - Finalizada): Luis, Valeria y Diego
(10, 10, 9, '2026-02-15 09:00:00', TRUE, 'Asistio', 'Coordinó la entrega de mochilas a niños', 4.00, '2026-02-18 12:30:00', 1),
(11, 11, 9, '2026-02-15 09:15:00', TRUE, 'Asistio', 'Organización de listas y entrega de refrigerio', 4.00, '2026-02-18 12:30:00', 1),
(12, 6,  9, '2026-02-16 10:00:00', TRUE, 'Asistio', 'Apoyo logístico y transporte de material', 4.00, '2026-02-18 12:30:00', 1),

-- Actividad 11 (Inventario): Sebastian inscrito
(13, 12, 11, '2026-03-07 15:00:00', FALSE, 'Inscrito', 'Conteo y rotulado en almacén central', 0.00, NULL, NULL),

-- Actividad 12 (Campaña 5 - max 3, CUPOS AGOTADOS para pruebas de límite de inscripción)
(14, 10, 12, '2026-03-01 08:00:00', FALSE, 'Inscrito', 'Coordinador de cuadrilla', 0.00, NULL, NULL),
(15, 14, 12, '2026-03-01 08:30:00', FALSE, 'Confirmado', 'Encargado de primeros auxilios y rescate', 0.00, NULL, NULL),
(16, 11, 12, '2026-03-01 09:00:00', FALSE, 'Inscrito', 'Voluntaria de apoyo logístico', 0.00, NULL, NULL),

-- Actividad 13 (Campaña 5 - max 10, con cupos disponibles)
(17, 13, 13, '2026-03-02 10:00:00', FALSE, 'Inscrito', 'Levantamiento de fichas familiares', 0.00, NULL, NULL),
(18, 17, 13, '2026-03-02 11:00:00', FALSE, 'Inscrito', 'Apoyo logístico', 0.00, NULL, NULL),

-- Actividad 14 (Campaña 8 Finalizada - max 5, asistencias históricas acreditadas)
(19, 10, 14, '2025-12-15 09:00:00', TRUE, 'Asistio', 'Entrega formal de donaciones a familias de Mecapaca', 4.00, '2025-12-20 13:00:00', 1),
(20, 11, 14, '2025-12-15 09:30:00', TRUE, 'Asistio', 'Registro de actas y recepción de firmas', 4.00, '2025-12-20 13:00:00', 1),

-- Actividad 16 (Campaña 6 Pausada - max 6)
(21, 14, 16, '2026-03-03 14:00:00', FALSE, 'Inscrito', 'Triaje y primeros auxilios', 0.00, NULL, NULL),

-- Actividad 17 (GENERAL sin campaña - max 15, multi-rol)
(22, 6,  17, '2026-03-04 09:00:00', FALSE, 'Inscrito', 'Donante participando activamente en voluntariado', 0.00, NULL, NULL),
(23, 13, 17, '2026-03-04 09:30:00', FALSE, 'Inscrito', 'Capacitación brigadista', 0.00, NULL, NULL),
(24, 17, 17, '2026-03-04 10:00:00', FALSE, 'Inscrito', 'Participante nueva en inducción', 0.00, NULL, NULL),

-- Actividad 18 (INVENTARIO - max 5)
(25, 11, 18, '2026-03-05 11:00:00', FALSE, 'Inscrito', 'Revisión técnica de medicamentos', 0.00, NULL, NULL),
(26, 12, 18, '2026-03-05 11:30:00', FALSE, 'Inscrito', 'Estibado y control de precintos', 0.00, NULL, NULL),

-- Actividad 19 (En_Curso en Campaña 3 - max 4): 1 Asistió, 1 No_Asistio, 1 Cancelado previo para prueba de exclusión
(27, 10, 19, '2026-03-06 08:00:00', TRUE, 'Asistio', 'Coordinó la mesa de entrega', 3.00, '2026-03-19 14:00:00', 1),
(28, 8,  19, '2026-03-06 08:30:00', FALSE, 'No_Asistio', 'Inasistencia reportada por emergencia laboral', 0.00, NULL, 1),
(29, 7,  19, '2026-03-06 09:00:00', FALSE, 'Cancelado', 'Inscripción cancelada previamente por el voluntario', 0.00, NULL, NULL)
ON CONFLICT (id_participacion) DO UPDATE
SET asistio = EXCLUDED.asistio, estado = EXCLUDED.estado, horas_acreditadas = EXCLUDED.horas_acreditadas;

SELECT setval('participa_id_participacion_seq', COALESCE((SELECT MAX(id_participacion) FROM participa), 29));

-- =========================================================
-- SINCRONIZACIÓN GENERAL DE SECUENCIAS
-- Evita errores de clave duplicada (código 23505) en inserciones posteriores
-- =========================================================
SELECT setval('usuario_id_usuario_seq', COALESCE((SELECT MAX(id_usuario) FROM usuario), 1));
SELECT setval('unidad_medida_id_unidad_seq', COALESCE((SELECT MAX(id_unidad) FROM unidad_medida), 1));
SELECT setval('donacion_categoria_id_categoria_seq', COALESCE((SELECT MAX(id_categoria) FROM donacion_categoria), 1));
SELECT setval('donacion_id_donacion_seq', COALESCE((SELECT MAX(id_donacion) FROM donacion), 1));
SELECT setval('asignacion_donacion_id_asignacion_seq', COALESCE((SELECT MAX(id_asignacion) FROM asignacion_donacion), 1));
SELECT setval('donacion_recepciones_id_recepcion_seq', COALESCE((SELECT MAX(id_recepcion) FROM donacion_recepciones), 1));
SELECT setval('comprobante_donacion_id_comprobante_seq', COALESCE((SELECT MAX(id_comprobante) FROM comprobante_donacion), 1));
SELECT setval('auditoria_donacion_id_auditoria_seq', COALESCE((SELECT MAX(id_auditoria) FROM auditoria_donacion), 1));
SELECT setval('campana_id_campana_seq', COALESCE((SELECT MAX(id_campana) FROM campana), 1));
SELECT setval('actividad_id_actividad_seq', COALESCE((SELECT MAX(id_actividad) FROM actividad), 1));
SELECT setval('participa_id_participacion_seq', COALESCE((SELECT MAX(id_participacion) FROM participa), 1));

SELECT setval('donacion_codigo_seq', GREATEST((SELECT last_value FROM donacion_codigo_seq), COALESCE((SELECT MAX(id_donacion) FROM donacion), 1) + 10));
SELECT setval('comprobante_donacion_seq', GREATEST((SELECT last_value FROM comprobante_donacion_seq), COALESCE((SELECT MAX(id_comprobante) FROM comprobante_donacion), 1) + 10));

-- =========================================================
-- ESTANTES INICIALES DE ALMACÉN (MÓDULO 2 - GRUPO 13)
-- =========================================================
INSERT INTO almacen_estante (codigo, nombre, pasillo, nivel, tipo_permitido, capacidad_ref) VALUES
    ('EST-A1', 'Alimentos secos y granos',        'Pasillo A', 'Nivel 1', 'ALIMENTO', 'Bultos y sacos'),
    ('EST-A2', 'Enlatados y no perecederos',      'Pasillo A', 'Nivel 2', 'ALIMENTO', 'Cajas medianas'),
    ('EST-A3', 'Lácteos y bebidas',               'Pasillo A', 'Nivel 3', 'ALIMENTO', 'Paquetes y bidones'),
    ('EST-B1', 'Ropa y calzado',                  'Pasillo B', 'Nivel 1', 'MATERIAL', 'Bolsas y cajas'),
    ('EST-B2', 'Frazadas y ropa de abrigo',       'Pasillo B', 'Nivel 2', 'MATERIAL', 'Estantería amplia'),
    ('EST-C1', 'Higiene personal y limpieza',     'Pasillo C', 'Nivel 1', 'MATERIAL', 'Cajas pequeñas'),
    ('EST-D1', 'Artículos pesados / voluminosos', 'Zona D',    'Piso',    'TODOS',    'Muebles, colchones, equipos')
ON CONFLICT (codigo) DO NOTHING;

UPDATE inventario i
   SET id_estante = (
         SELECT id_estante FROM almacen_estante
          WHERE codigo = CASE WHEN i.tipo_item = 'ALIMENTO' THEN 'EST-A1' ELSE 'EST-B1' END
          LIMIT 1
       ),
       ubicacion = CASE
         WHEN i.tipo_item = 'ALIMENTO' THEN 'EST-A1 · Pasillo A · Nivel 1 (Alimentos secos y granos)'
         ELSE 'EST-B1 · Pasillo B · Nivel 1 (Ropa y calzado)'
       END
 WHERE i.id_estante IS NULL;

SELECT setval('almacen_estante_id_estante_seq', COALESCE((SELECT MAX(id_estante) FROM almacen_estante), 1));
SELECT setval('donacion_recojo_id_recojo_seq', COALESCE((SELECT MAX(id_recojo) FROM donacion_recojo), 1));
SELECT setval('donacion_gasto_recojo_id_gasto_seq', COALESCE((SELECT MAX(id_gasto) FROM donacion_gasto_recojo), 1));

-- =========================================================
-- DATOS DE PRUEBA MÓDULO 4: GESTIÓN DE VOLUNTARIOS (UNIFICADO)
-- =========================================================
-- =========================================================
-- DATOS DE PRUEBA: MODULO 4 - GESTION DE VOLUNTARIOS
-- Base de datos: bd_donaciones_voluntariado
-- =========================================================


-- =========================================================
-- 1. DISPONIBILIDAD DE VOLUNTARIOS
-- =========================================================

INSERT INTO disponibilidad_voluntario
(id_voluntario, dia_semana, hora_inicio, hora_fin, estado)
SELECT v.id_voluntario, v.dia, v.inicio, v.fin, TRUE
FROM (VALUES
    -- Luis Choque (Coordinador)
    (10, 'Sabado',  '08:00'::TIME, '13:00'::TIME),
    (10, 'Domingo', '08:00'::TIME, '12:00'::TIME),

    -- Valeria Nina
    (11, 'Lunes',     '14:00'::TIME, '19:00'::TIME),
    (11, 'Miercoles', '14:00'::TIME, '19:00'::TIME),
    (11, 'Viernes',   '14:00'::TIME, '19:00'::TIME),

    -- Sebastian Vega
    (12, 'Lunes',    '08:00'::TIME, '17:00'::TIME),
    (12, 'Martes',   '08:00'::TIME, '17:00'::TIME),
    (12, 'Miercoles','08:00'::TIME, '17:00'::TIME),
    (12, 'Jueves',   '08:00'::TIME, '17:00'::TIME),
    (12, 'Viernes',  '08:00'::TIME, '17:00'::TIME)

) AS v(id_voluntario, dia, inicio, fin)
WHERE NOT EXISTS (
    SELECT 1
    FROM disponibilidad_voluntario d
    WHERE d.id_voluntario = v.id_voluntario
      AND d.dia_semana = v.dia
      AND d.hora_inicio = v.inicio
      AND d.hora_fin = v.fin
);

-- =========================================================
-- 2. HISTORIAL ADMINISTRATIVO DE VOLUNTARIOS
-- =========================================================

INSERT INTO historial_voluntario
(id_voluntario, estado_anterior, estado_nuevo,
 cambiado_por, motivo, fecha_cambio)

SELECT
    v.id_voluntario,
    v.estado_anterior,
    v.estado_nuevo,
    v.cambiado_por,
    v.motivo,
    v.fecha_cambio
FROM (VALUES

    -- Luis: aprobado por la administradora Carla (ID 1)
    (10, 'Pendiente'::VARCHAR, 'Aprobado'::VARCHAR,
     1, 'Solicitud aprobada. Cuenta con habilidades de logística, conducción y transporte.',
     '2026-02-10 12:00:00'::TIMESTAMP),

    -- Valeria: aprobada por el coordinador Luis (ID 10)
    (11, 'Pendiente'::VARCHAR, 'Aprobado'::VARCHAR,
     10, 'Solicitud aprobada. Cuenta con conocimientos de primeros auxilios y atención social.',
     '2026-02-12 09:00:00'::TIMESTAMP),

    -- Sebastian: solicitud pendiente de revisión
    (12, NULL::VARCHAR, 'Pendiente'::VARCHAR,
     NULL, 'Solicitud registrada. Pendiente de revisión administrativa.',
     '2026-02-12 17:00:00'::TIMESTAMP)

) AS v(
    id_voluntario,
    estado_anterior,
    estado_nuevo,
    cambiado_por,
    motivo,
    fecha_cambio
)
WHERE NOT EXISTS (
    SELECT 1
    FROM historial_voluntario h
    WHERE h.id_voluntario = v.id_voluntario
      AND h.fecha_cambio = v.fecha_cambio
);


-- =========================================================
-- FIN DEL MODULO 4
-- =========================================================

-- Backfill historial para voluntarios sin registro previo
INSERT INTO historial_voluntario
    (id_voluntario, estado_anterior, estado_nuevo, cambiado_por, motivo, fecha_cambio)
SELECT
    v.id_usuario,
    NULL,
    v.estado,
    v.revisado_por,
    v.motivo_rechazo,
    COALESCE(v.fecha_revision, v.fecha_registro, CURRENT_TIMESTAMP)
FROM voluntario v
WHERE v.estado IN ('Pendiente', 'Aprobado', 'Rechazado')
  AND NOT EXISTS (
      SELECT 1
      FROM historial_voluntario h
      WHERE h.id_voluntario = v.id_usuario
  );

SELECT setval('disponibilidad_voluntario_id_disponibilidad_seq', COALESCE((SELECT MAX(id_disponibilidad) FROM disponibilidad_voluntario), 1));
SELECT setval('historial_voluntario_id_historial_seq', COALESCE((SELECT MAX(id_historial) FROM historial_voluntario), 1));

-- =========================================================
-- CUENTA TÉCNICA PARA DONACIONES PÚBLICAS ANÓNIMAS (SIN LOGIN)
-- Estado 'Inactivo' impide cualquier inicio de sesión.
-- =========================================================
INSERT INTO usuario (nombre, apellido, correo, telefono, password, estado)
SELECT 'Portal', 'Público Web', 'portal.publico@donacionesbo.org', NULL,
       '$2a$12$SYkWhr2bVMvKyYplaVy.VeNLKFFtY6tMDp6E9MmPp2Rzqb7qgM2RO', 'Inactivo'
WHERE NOT EXISTS (
    SELECT 1 FROM usuario WHERE correo = 'portal.publico@donacionesbo.org'
);

SELECT setval('usuario_id_usuario_seq', COALESCE((SELECT MAX(id_usuario) FROM usuario), 1));

-- Beneficiary aid samples.

BEGIN;

-- Semillas de prueba para Beneficiarios y Ayudas.
-- Es idempotente: puede ejecutarse varias veces sin duplicar registros.


-- Completar fichas técnicas de los beneficiarios existentes.
INSERT INTO beneficiario_ayuda_ficha
  (id_usuario, tipo_documento, tipo_documento_complementario, documento_complementario, foto_perfil)
VALUES
  (3, 'CI', 'Certificado', 'SALUD-5612345-A', NULL),
  (4, 'CI', 'Factura', 'LUZ-6123456-2026', NULL),
  (5, 'NIT', 'Personeria juridica', 'PJ-1020304025', NULL)
ON CONFLICT (id_usuario) DO UPDATE SET
  tipo_documento = EXCLUDED.tipo_documento,
  tipo_documento_complementario = EXCLUDED.tipo_documento_complementario,
  documento_complementario = EXCLUDED.documento_complementario,
  foto_perfil = EXCLUDED.foto_perfil;

UPDATE beneficiario SET
  latitud = CASE id_usuario
    WHEN 3 THEN -16.5031 WHEN 4 THEN -16.5268 WHEN 5 THEN -16.5096 END,
  longitud = CASE id_usuario
    WHEN 3 THEN -68.1492 WHEN 4 THEN -68.1379 WHEN 5 THEN -68.1644 END,
  descripcion = CASE id_usuario
    WHEN 3 THEN 'Adulto mayor con tratamiento continuo y movilidad limitada.'
    WHEN 4 THEN 'Familia de cinco integrantes afectada por pérdida de empleo.'
    WHEN 5 THEN 'Comedor popular infantil que atiende diariamente a aproximadamente 60 niños.'
  END
WHERE id_usuario IN (3,4,5);

-- Solicitudes con estados Pendiente, Aprobada y Rechazada.
INSERT INTO solicitud_ayuda
  (id_solicitud, beneficiario_usuario_id, tipo_ayuda, descripcion, prioridad,
   fecha_solicitud, estado, creado_por)
VALUES
  (1, 3, 'Salud', 'Solicitud de medicamentos mensuales para presión arterial y revisiones básicas de salud.', 'Alta', '2026-11-20', 'Aprobada', 3),
  (2, 4, 'Alimentaria', 'Necesitamos una canasta familiar mensual y alimentos infantiles para seis integrantes.', 'Alta', '2026-11-21', 'Aprobada', 4),
  (3, 5, 'Alimentaria', 'Requerimos arroz, fideo, azúcar y aceite para el comedor popular infantil semanal.', 'Media', '2026-11-22', 'Aprobada', 5),
  (4, 4, 'Vivienda', 'Se solicita apoyo para impermeabilización y reparación del techo de la vivienda familiar.', 'Media', '2026-11-23', 'Pendiente', 4),
  (5, 3, 'Material', 'Solicitud de silla de ruedas ligera y materiales para mejorar la movilidad en el hogar.', 'Alta', '2026-11-24', 'Pendiente', 3),
  (6, 5, 'Economica', 'Se solicita apoyo económico para adquirir combustible destinado a las jornadas comunitarias.', 'Baja', '2026-11-25', 'Rechazada', 5)
ON CONFLICT (id_solicitud) DO UPDATE SET
  beneficiario_usuario_id = EXCLUDED.beneficiario_usuario_id,
  tipo_ayuda = EXCLUDED.tipo_ayuda,
  descripcion = EXCLUDED.descripcion,
  prioridad = EXCLUDED.prioridad,
  fecha_solicitud = EXCLUDED.fecha_solicitud,
  estado = EXCLUDED.estado,
  creado_por = EXCLUDED.creado_por;

INSERT INTO evaluacion_ayuda
  (id_solicitud, administrador_id, estado, observaciones, fecha)
SELECT 1, 1, 'Aprobada', 'Solicitud verificada. Se comprobó la necesidad médica y se aprobó para coordinación.', '2026-11-21 09:30:00'::timestamptz
WHERE NOT EXISTS (SELECT 1 FROM evaluacion_ayuda WHERE id_solicitud=1)
UNION ALL
SELECT 2, 1, 'Aprobada', 'Documentación de familia revisada y solicitud aprobada con prioridad alta.', '2026-11-22 10:15:00'::timestamptz
WHERE NOT EXISTS (SELECT 1 FROM evaluacion_ayuda WHERE id_solicitud=2)
UNION ALL
SELECT 3, 2, 'Aprobada', 'Institución y comedor infantil verificados; la solicitud puede ser atendida.', '2026-11-23 11:00:00'::timestamptz
WHERE NOT EXISTS (SELECT 1 FROM evaluacion_ayuda WHERE id_solicitud=3)
UNION ALL
SELECT 6, 1, 'Rechazada', 'El requerimiento no cuenta con presupuesto disponible ni documentación suficiente para el periodo solicitado.', '2026-11-26 15:30:00'::timestamptz
WHERE NOT EXISTS (SELECT 1 FROM evaluacion_ayuda WHERE id_solicitud=6);

-- Apoyos en estados Pendiente, Preparada y Entregada.
INSERT INTO apoya_a
  (id_apoyo, id_solicitud, beneficiario_usuario_id, id_campana, id_actividad,
   tipo_apoyo, descripcion, responsable_id, estado, fecha_programada, fecha_entrega,
   creado_por, cantidad, unidad, lugar_entrega, latitud, longitud,
   id_asignacion, firma_recepcion)
VALUES
  (1, 1, 3, 6, 10, 'Medicamentos y insumos', 'Entregar medicamentos básicos y kit de monitoreo para el adulto mayor.', 10, 'Preparada', '2026-11-30', NULL, 1, 15.00, 'Unidad', 'Centro de Salud San José, La Paz', -16.5031, -68.1492, NULL, NULL),
  (2, 2, 4, 3, 8, 'Canasta familiar', 'Preparar canasta de granos, conservas y productos infantiles para la familia.', 11, 'Pendiente', '2026-12-02', NULL, 1, 25.00, 'Kg', 'Mercado Villa Fátima, La Paz', -16.5268, -68.1379, NULL, NULL),
  (3, 3, 5, 3, 8, 'Alimentos para comedor', 'Entrega de víveres secos para cuatro semanas de atención infantil.', 10, 'Entregada', '2026-11-27', '2026-11-28', 2, 20.00, 'Kg', 'Comedor Esperanza, Zona Achachicala', -16.5096, -68.1644, NULL, 'Ana Torrez Vidal')
ON CONFLICT (id_apoyo) DO UPDATE SET
  id_solicitud = EXCLUDED.id_solicitud,
  beneficiario_usuario_id = EXCLUDED.beneficiario_usuario_id,
  id_campana = EXCLUDED.id_campana,
  id_actividad = EXCLUDED.id_actividad,
  tipo_apoyo = EXCLUDED.tipo_apoyo,
  descripcion = EXCLUDED.descripcion,
  responsable_id = EXCLUDED.responsable_id,
  estado = EXCLUDED.estado,
  fecha_programada = EXCLUDED.fecha_programada,
  fecha_entrega = EXCLUDED.fecha_entrega,
  creado_por = EXCLUDED.creado_por,
  cantidad = EXCLUDED.cantidad,
  unidad = EXCLUDED.unidad,
  lugar_entrega = EXCLUDED.lugar_entrega,
  latitud = EXCLUDED.latitud,
  longitud = EXCLUDED.longitud,
  firma_recepcion = EXCLUDED.firma_recepcion;

INSERT INTO apoyo_historial (id_apoyo, actor_id, estado, descripcion)
SELECT * FROM (VALUES
  (1, 1, 'Pendiente', 'Apoyo registrado y asignado al responsable operativo.'),
  (1, 10, 'Preparada', 'Insumos preparados y coordinación de entrega completada.'),
  (2, 1, 'Pendiente', 'Solicitud aprobada y apoyo pendiente de preparación.'),
  (3, 1, 'Pendiente', 'Apoyo creado para el comedor popular.'),
  (3, 10, 'Preparada', 'Alimentos empaquetados y listos para entrega.'),
  (3, 10, 'Entregada', 'Entrega completada y recibida por la representante del comedor.')
) AS v(id_apoyo, actor_id, estado, descripcion)
WHERE NOT EXISTS (
  SELECT 1 FROM apoyo_historial h
  WHERE h.id_apoyo=v.id_apoyo AND h.actor_id=v.actor_id
    AND h.estado=v.estado AND h.descripcion=v.descripcion
);

-- Adjuntos de ejemplo con contenido PDF mínimo.
INSERT INTO solicitud_ayuda_adjunto
  (id_solicitud, nombre, mime, contenido, revision, revisado_por, revisado_en)
SELECT * FROM (VALUES
  (1, 'receta-medica.pdf', 'application/pdf', decode('255044462d312e34204a7573746564636f6e74656e69646f', 'hex'), 'Aceptado', 1, now()),
  (2, 'documento-familiar.pdf', 'application/pdf', decode('255044462d312e342046616d696c696172656675657a', 'hex'), 'Pendiente', NULL, NULL),
  (3, 'certificado-comedor.pdf', 'application/pdf', decode('255044462d312e342043656f6d65646f72206573706572', 'hex'), 'Aceptado', 2, now()),
  (4, 'fotografia-dano.pdf', 'application/pdf', decode('255044462d312e342056697669656e64612064616e6f', 'hex'), 'Pendiente', NULL, NULL)
) AS v(id_solicitud,nombre,mime,contenido,revision,revisado_por,revisado_en)
WHERE NOT EXISTS (
  SELECT 1 FROM solicitud_ayuda_adjunto a
  WHERE a.id_solicitud=v.id_solicitud AND a.nombre=v.nombre
);

-- Evidencia de entrega de ejemplo.
INSERT INTO apoyo_evidencia
  (id_apoyo, nombre, mime, contenido, descripcion, sha256, subido_por)
SELECT 3, 'entrega-comedor.jpg', 'image/jpeg', decode('FFD8FFE000104A4649460001', 'hex'),
       'Entrega de víveres realizada al personal del Comedor Esperanza.', repeat('a', 64), 2
WHERE NOT EXISTS (
  SELECT 1 FROM apoyo_evidencia
  WHERE id_apoyo=3 AND sha256=repeat('a',64)
);

-- Perfiles adicionales de beneficiarios.
INSERT INTO beneficiario
  (id_usuario,tipo_beneficiario,documento,direccion,necesidad,descripcion,estado,revisado_por,fecha_revision)
VALUES
  (6,'Persona','7001001','Av. 6 de Marzo #45, El Alto','Medicamentos básicos','Adulto que requiere apoyo mensual para tratamiento crónico.','Verificado',1,'2026-11-26 09:00:00'),
  (13,'Persona','7001002','Zona 16 de Julio, El Alto','Equipamiento educativo','Estudiante universitaria de bajos recursos que necesita apoyo académico.','Verificado',1,'2026-11-26 09:20:00'),
  (14,'Familia','7001003','Calle 14 de Obrajes, La Paz','Alojamiento temporal','Familia desplazada que necesita vivienda temporal y alimentos.','Pendiente',NULL,NULL),
  (15,'Institucion','4001003001','Av. Las Villas #210, La Paz','Mobiliario comunitario','Centro comunitario que atiende talleres infantiles y reuniones vecinales.','Verificado',2,'2026-11-26 10:00:00'),
  (16,'Persona','7001004','Zona Cotahuma, La Paz','Insumos de salud','Persona con discapacidad que necesita insumos de movilidad.','Rechazado',1,'2026-11-26 10:30:00'),
  (17,'Familia','7001005','Villa Adela, El Alto','Ropa de abrigo','Familia numerosa que requiere ropa de invierno y frazadas.','Verificado',1,'2026-11-26 11:00:00'),
  (18,'Institucion','4001003002','Zona 12 de Octubre, El Alto','Kits alimentarios','Centro juvenil que prepara raciones para niños en vacaciones.','Pendiente',NULL,NULL),
  (19,'Persona','7001006','Miraflores, La Paz','Apoyo educativo','Joven que necesita materiales y apoyo económico para completar estudios.','Verificado',2,'2026-11-26 11:30:00')
ON CONFLICT (id_usuario) DO UPDATE SET
  tipo_beneficiario=EXCLUDED.tipo_beneficiario,
  documento=EXCLUDED.documento,
  direccion=EXCLUDED.direccion,
  necesidad=EXCLUDED.necesidad,
  descripcion=EXCLUDED.descripcion,
  estado=EXCLUDED.estado,
  revisado_por=EXCLUDED.revisado_por,
  fecha_revision=EXCLUDED.fecha_revision;

INSERT INTO beneficiario_ayuda_ficha
  (id_usuario,tipo_documento,tipo_documento_complementario,documento_complementario,foto_perfil)
VALUES
  (6,'CI','Carnet', 'CARNET-7001001',NULL),
  (13,'CI','Carnet', 'CARNET-7001002',NULL),
  (14,'CI','Factura','LUZ-7001003-2026',NULL),
  (15,'NIT','Personeria juridica','PJ-4001003001',NULL),
  (16,'CI','Certificado','DISCAP-7001004',NULL),
  (17,'CI','Carnet','CARNET-7001005',NULL),
  (18,'NIT','Personeria juridica','PJ-4001003002',NULL),
  (19,'CI','Certificado','ESTUDIO-7001006',NULL)
ON CONFLICT (id_usuario) DO UPDATE SET
  tipo_documento=EXCLUDED.tipo_documento,
  tipo_documento_complementario=EXCLUDED.tipo_documento_complementario,
  documento_complementario=EXCLUDED.documento_complementario;

UPDATE beneficiario SET latitud=CASE id_usuario
  WHEN 6 THEN -16.5004 WHEN 13 THEN -16.4956 WHEN 14 THEN -16.5098
  WHEN 15 THEN -16.5201 WHEN 16 THEN -16.4912 WHEN 17 THEN -16.4845
  WHEN 18 THEN -16.4778 WHEN 19 THEN -16.4989 END,
 longitud=CASE id_usuario
  WHEN 6 THEN -68.1981 WHEN 13 THEN -68.1918 WHEN 14 THEN -68.0924
  WHEN 15 THEN -68.1308 WHEN 16 THEN -68.1335 WHEN 17 THEN -68.1906
  WHEN 18 THEN -68.1987 WHEN 19 THEN -68.1245 END
WHERE id_usuario IN (6,13,14,15,16,17,18,19);

-- Solicitudes adicionales con variedad de tipos y prioridades.
INSERT INTO solicitud_ayuda
  (id_solicitud,beneficiario_usuario_id,tipo_ayuda,descripcion,prioridad,fecha_solicitud,estado,creado_por)
VALUES
  (7,6,'Salud','Solicitud de insulina, jeringas y controles mensuales por diabetes.', 'Alta','2026-11-27','Aprobada',6),
  (8,13,'Educacion','Se requieren libros, laptop básica y transporte para el semestre académico.', 'Media','2026-11-27','Aprobada',13),
  (9,14,'Vivienda','Se solicita ayuda temporal para alquiler y reparación de la vivienda.', 'Alta','2026-11-27','Rechazada',14),
  (10,15,'Material','Necesitamos mesas, sillas y estanterías para el centro comunitario infantil.', 'Media','2026-11-28','Pendiente',15),
  (11,16,'Material','Solicitud de silla de ruedas y almohadas antiescaras para movilidad diaria.', 'Alta','2026-11-28','Pendiente',16),
  (12,17,'Alimentaria','Solicitamos canastas familiares y leche para seis menores de edad.', 'Alta','2026-11-28','Aprobada',17),
  (13,18,'Economica','Se requiere transporte y combustible para la distribución de raciones.', 'Baja','2026-11-28','Rechazada',18),
  (14,19,'Educacion','Necesito útiles escolares, internet y apoyo para matrícula universitaria.', 'Alta','2026-11-29','Pendiente',19),
  (15,3,'Otra','Solicitud de acompañamiento comunitario y kit de aseo para adulto mayor.', 'Media','2026-11-29','Aprobada',3),
  (16,4,'Vivienda','Se solicita impermeabilizante, madera y mano de obra para el techo familiar.', 'Alta','2026-11-29','Aprobada',4),
  (17,5,'Alimentaria','Se requieren frutas y verduras frescas para dos jornadas del comedor infantil.', 'Media','2026-11-29','Pendiente',5),
  (18,6,'Salud','Solicitud de consulta especializada y exámenes de laboratorio complementarios.', 'Media','2026-11-29','Pendiente',6)
ON CONFLICT (id_solicitud) DO UPDATE SET
  beneficiario_usuario_id=EXCLUDED.beneficiario_usuario_id,
  tipo_ayuda=EXCLUDED.tipo_ayuda,
  descripcion=EXCLUDED.descripcion,
  prioridad=EXCLUDED.prioridad,
  fecha_solicitud=EXCLUDED.fecha_solicitud,
  estado=EXCLUDED.estado,
  creado_por=EXCLUDED.creado_por;

-- Evaluaciones adicionales.
INSERT INTO evaluacion_ayuda (id_solicitud,administrador_id,estado,observaciones,fecha)
SELECT id_solicitud,administrador_id,estado,observaciones,fecha::timestamptz
FROM (VALUES
  (7,1,'Aprobada','Necesidad médica comprobada y beneficiario verificado.','2026-11-27 12:00:00'),
  (8,1,'Aprobada','Se verificó la matrícula y la documentación académica.','2026-11-27 12:20:00'),
  (9,2,'Rechazada','No se presentó documentación suficiente sobre el alquiler solicitado.','2026-11-27 13:00:00'),
  (12,1,'Aprobada','Tamaño familiar y necesidad alimentaria confirmados.','2026-11-28 09:30:00'),
  (13,2,'Rechazada','No existe presupuesto disponible para combustible en el periodo solicitado.','2026-11-28 10:10:00'),
  (15,1,'Aprobada','Se aprobó el apoyo integral según la necesidad del adulto mayor.','2026-11-29 10:00:00'),
  (16,1,'Aprobada','Se aprobó la reparación y se coordinó una evaluación técnica.','2026-11-29 10:20:00')
) v(id_solicitud,administrador_id,estado,observaciones,fecha)
WHERE NOT EXISTS (SELECT 1 FROM evaluacion_ayuda e WHERE e.id_solicitud=v.id_solicitud);

-- Apoyos adicionales con estados diversos.
INSERT INTO apoya_a
  (id_apoyo,id_solicitud,beneficiario_usuario_id,id_campana,id_actividad,tipo_apoyo,descripcion,
   responsable_id,estado,fecha_programada,fecha_entrega,creado_por,cantidad,unidad,lugar_entrega,latitud,longitud,firma_recepcion)
VALUES
  (4,7,6,6,16,'Medicamentos especializados','Entrega de insulina y insumos básicos de control.',10,'Preparada','2026-12-01',NULL,1,12.00,'Unidad','Centro Médico Villa Dolores',-16.5004,-68.1981,NULL),
  (5,8,13,4,9,'Kit educativo','Entrega de útiles, libros y equipo básico de estudio.',11,'Pendiente','2026-12-03',NULL,1,5.00,'Unidad','Universidad Pública de La Paz',-16.4956,-68.1918,NULL),
  (6,12,17,3,19,'Canasta familiar','Preparación y entrega de alimentos para una familia numerosa.',10,'Entregada','2026-11-29','2026-11-29',1,30.00,'Kg','Villa Adela, El Alto',-16.4845,-68.1906,'María Poma'),
  (7,15,3,1,14,'Acompañamiento y aseo','Kit de aseo y acompañamiento comunitario para adulto mayor.',11,'Preparada','2026-12-01',NULL,2,8.00,'Unidad','Zona Max Paredes, La Paz',-16.5031,-68.1492,NULL),
  (8,16,4,5,12,'Material para vivienda','Materiales y herramientas para impermeabilización del techo.',10,'Pendiente','2026-12-05',NULL,1,10.00,'Unidad','Villa Fátima, La Paz',-16.5268,-68.1379,NULL),
  (9,3,5,1,19,'Frutas y verduras','Entrega semanal de productos frescos al comedor infantil.',11,'Preparada','2026-12-02',NULL,1,40.00,'Kg','Comedor Esperanza, Achachicala',-16.5096,-68.1644,NULL)
ON CONFLICT (id_apoyo) DO UPDATE SET
  id_solicitud=EXCLUDED.id_solicitud,
  beneficiario_usuario_id=EXCLUDED.beneficiario_usuario_id,
  id_campana=EXCLUDED.id_campana,
  id_actividad=EXCLUDED.id_actividad,
  tipo_apoyo=EXCLUDED.tipo_apoyo,
  descripcion=EXCLUDED.descripcion,
  responsable_id=EXCLUDED.responsable_id,
  estado=EXCLUDED.estado,
  fecha_programada=EXCLUDED.fecha_programada,
  fecha_entrega=EXCLUDED.fecha_entrega,
  cantidad=EXCLUDED.cantidad,
  unidad=EXCLUDED.unidad,
  lugar_entrega=EXCLUDED.lugar_entrega,
  latitud=EXCLUDED.latitud,
  longitud=EXCLUDED.longitud,
  firma_recepcion=EXCLUDED.firma_recepcion;

INSERT INTO apoyo_historial (id_apoyo,actor_id,estado,descripcion)
SELECT * FROM (VALUES
  (4,1,'Pendiente','Apoyo médico registrado para revisión y entrega.'),
  (4,10,'Preparada','Medicamentos separados y preparados para el beneficiario.'),
  (5,1,'Pendiente','Kit educativo pendiente de preparación.'),
  (6,1,'Pendiente','Canasta familiar aprobada y asignada.'),
  (6,10,'Preparada','Alimentos clasificados y empaquetados.'),
  (6,10,'Entregada','Canasta entregada directamente a la familia.'),
  (7,11,'Preparada','Kit de aseo preparado y visita comunitaria coordinada.'),
  (8,1,'Pendiente','Materiales solicitados a revisión técnica.'),
  (9,11,'Preparada','Productos frescos seleccionados y listos para transporte.')
) v(id_apoyo,actor_id,estado,descripcion)
WHERE NOT EXISTS (
  SELECT 1 FROM apoyo_historial h
  WHERE h.id_apoyo=v.id_apoyo AND h.actor_id=v.actor_id
    AND h.estado=v.estado AND h.descripcion=v.descripcion
);

-- Adjuntos adicionales.
INSERT INTO solicitud_ayuda_adjunto
  (id_solicitud,nombre,mime,contenido,revision,revisado_por,revisado_en)
SELECT * FROM (VALUES
  (7,'receta-diabetes.pdf','application/pdf',decode('255044462d312e3420526563657461206469616265746573','hex'),'Aceptado',1,now()),
  (8,'matricula-universitaria.pdf','application/pdf',decode('255044462d312e34204d6174726963756c6120756e6976','hex'),'Aceptado',1,now()),
  (10,'inventario-mobiliario.pdf','application/pdf',decode('255044462d312e34204d6f62696c696172696f','hex'),'Pendiente',NULL,NULL),
  (12,'certificado-familiar.pdf','application/pdf',decode('255044462d312e342046616d696c696172','hex'),'Aceptado',1,now()),
  (14,'boleta-matricula.pdf','application/pdf',decode('255044462d312e34204d6174726963756c61','hex'),'Pendiente',NULL,NULL),
  (16,'presupuesto-reparacion.pdf','application/pdf',decode('255044462d312e3420507265737570756573746f','hex'),'Aceptado',1,now())
) v(id_solicitud,nombre,mime,contenido,revision,revisado_por,revisado_en)
WHERE NOT EXISTS (
  SELECT 1 FROM solicitud_ayuda_adjunto a
  WHERE a.id_solicitud=v.id_solicitud AND a.nombre=v.nombre
);

-- Evidencia adicional de entrega.
INSERT INTO apoyo_evidencia
  (id_apoyo,nombre,mime,contenido,descripcion,sha256,subido_por)
SELECT 6,'entrega-familia-villa-adela.jpg','image/jpeg',decode('FFD8FFE000104A4649460002','hex'),
       'Entrega verificada de canasta familiar a beneficiarios de Villa Adela.',repeat('b',64),1
WHERE NOT EXISTS (
  SELECT 1 FROM apoyo_evidencia e WHERE e.id_apoyo=6 AND e.sha256=repeat('b',64)
);

SELECT setval('solicitud_ayuda_id_solicitud_seq', GREATEST((SELECT COALESCE(MAX(id_solicitud), 1) FROM solicitud_ayuda), 1));
SELECT setval('apoya_a_id_apoyo_seq', GREATEST((SELECT COALESCE(MAX(id_apoyo), 1) FROM apoya_a), 1));
SELECT setval('solicitud_ayuda_adjunto_id_adjunto_seq', GREATEST((SELECT COALESCE(MAX(id_adjunto), 1) FROM solicitud_ayuda_adjunto), 1));
SELECT setval('apoyo_evidencia_id_evidencia_seq', GREATEST((SELECT COALESCE(MAX(id_evidencia), 1) FROM apoyo_evidencia), 1));

COMMIT;


-- Beneficiary document samples.

BEGIN;

INSERT INTO beneficiario
  (id_usuario,tipo_beneficiario,documento,direccion,necesidad,descripcion,estado,revisado_por,fecha_revision,motivo_rechazo)
VALUES
  (6,'Persona','8001001','Av. 6 de Marzo #301, El Alto','Medicamentos y control médico','Solicita apoyo continuo para tratamiento crónico.','Pendiente',NULL,NULL,NULL),
  (7,'Familia','8001002','Zona San Pedro, La Paz','Canasta familiar','Familia de cuatro integrantes que perdió sus ingresos.','Corregir',1,'2026-11-28 10:15:00','Se requiere adjuntar una fotografía legible del documento familiar.'),
  (8,'Persona','8001003','Av. Bush #55, Miraflores','Alquiler temporal','Solicita apoyo por emergencia habitacional temporal.','Rechazado',2,'2026-11-28 11:30:00','No se pudo acreditar la situación declarada con los documentos adjuntos.'),
  (10,'Persona','8001004','Zona Cotahuma, La Paz','Silla de ruedas','Necesita movilidad y insumos básicos para la vida diaria.','Pendiente',NULL,NULL,NULL),
  (11,'Institucion','4001004001','Calle Potosí #900, El Alto','Alimentos para centro juvenil','Centro juvenil que brinda apoyo alimentario a menores.','Pendiente',NULL,NULL,NULL),
  (12,'Persona','8001005','Villa Copacabana, La Paz','Útiles y apoyo educativo','Estudiante que necesita continuar su formación técnica.','Corregir',1,'2026-11-29 09:20:00','Falta adjuntar comprobante actualizado de matrícula.'),
  (13,'Persona','8001006','Zona 16 de Julio, El Alto','Acceso a internet y equipo','Estudiante universitaria con dificultades económicas.','Pendiente',NULL,NULL,NULL)
ON CONFLICT (id_usuario) DO UPDATE SET
  tipo_beneficiario=EXCLUDED.tipo_beneficiario,
  documento=EXCLUDED.documento,
  direccion=EXCLUDED.direccion,
  necesidad=EXCLUDED.necesidad,
  descripcion=EXCLUDED.descripcion,
  estado=EXCLUDED.estado,
  revisado_por=EXCLUDED.revisado_por,
  fecha_revision=EXCLUDED.fecha_revision,
  motivo_rechazo=EXCLUDED.motivo_rechazo;

INSERT INTO beneficiario_solicitud_documento
  (id_usuario,nombre,mime,contenido,revision,revisado_por,revisado_en)
VALUES
  (6,'ci-frontal.jpg','image/jpeg',decode('FFD8FFE000104A4649460001','hex'),'Pendiente',NULL,NULL),
  (6,'certificado-medico.pdf','application/pdf',decode('255044462d312e3420436572746966696361646f','hex'),'Pendiente',NULL,NULL),
  (7,'ci-familiar.jpg','image/jpeg',decode('FFD8FFE000104A4649460002','hex'),'Corregir',1,now()),
  (8,'contrato-vivienda.pdf','application/pdf',decode('255044462d312e3420436f6e747261746f','hex'),'Rechazado',2,now()),
  (10,'ci-beneficiario.png','image/png',decode('89504e470d0a1a0a','hex'),'Pendiente',NULL,NULL),
  (11,'nit-centro.pdf','application/pdf',decode('255044462d312e34204e49542d43656e74726f','hex'),'Pendiente',NULL,NULL),
  (11,'personeria-juridica.pdf','application/pdf',decode('255044462d312e3420506572736f6e65726961','hex'),'Pendiente',NULL,NULL),
  (12,'matricula-estudiante.pdf','application/pdf',decode('255044462d312e34204d6174726963756c61','hex'),'Corregir',1,now()),
  (13,'ci-estudiante.jpg','image/jpeg',decode('FFD8FFE000104A4649460003','hex'),'Pendiente',NULL,NULL)
ON CONFLICT DO NOTHING;

COMMIT;


SET app.seed_mode = 'off';