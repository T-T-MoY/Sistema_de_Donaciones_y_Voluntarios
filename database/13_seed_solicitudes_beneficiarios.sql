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
