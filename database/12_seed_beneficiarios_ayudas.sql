BEGIN;

-- Semillas de prueba para Beneficiarios y Ayudas.
-- Es idempotente: puede ejecutarse varias veces sin duplicar registros.

ALTER TABLE apoya_a
  ADD COLUMN IF NOT EXISTS firma_recepcion VARCHAR(150) NULL;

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
