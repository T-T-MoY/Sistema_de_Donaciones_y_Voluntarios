// Configuración de la pantalla de reportes: filtros y consultas disponibles por tipo.
export type Fila = Record<string, string | number | boolean | null>;
export type Seccion = { id: string; titulo: string; nota?: string; filas: Fila[] };
export type Opcion = { id: number; nombre: string };
export type Opciones = { campanas: Opcion[]; categorias: Opcion[]; actividades: Opcion[]; voluntarios: Opcion[]; responsables: Opcion[] };
export type Perfil = { roles: string[]; esAdmin: boolean; esCoordinacion: boolean };

export type Campo = {
  id: string;
  etiqueta: string;
  control: 'lista' | 'texto' | 'casilla';
  /** Opciones fijas [valor, texto] */
  valores?: [string, string][];
  /** Opciones que llegan del servidor */
  origen?: keyof Opciones;
  /** Texto de la opción vacía; sin él la lista no admite vacío */
  todos?: string;
  ayuda?: string;
  soloCoordinacion?: boolean;
};

export type Reporte = {
  id: string;
  titulo: string;
  /** Nombre para quien solo ve su propia información */
  tituloPropio?: string;
  /** Rol que habilita el reporte propio */
  rolPropio?: string;
  soloAdmin?: boolean;
  /** Rango inicial: 'anio' (año en curso) o 'todo' */
  rango?: 'todo';
  etiquetaFechas?: string;
  campos: Campo[];
  consultas: { id: string; titulo: string; soloCoordinacion?: boolean }[];
};

const iguales = (...v: string[]): [string, string][] => v.map((x) => [x, x.replace(/_/g, ' ')]);

const campana: Campo = { id: 'campanaId', etiqueta: 'Campaña', control: 'lista', origen: 'campanas', todos: 'Todas las campañas' };
const estadoCampana: Campo = { id: 'estadoCampana', etiqueta: 'Estado de la campaña', control: 'lista', todos: 'Todos', valores: [['Planificada', 'Planificadas'], ['Activa', 'Activas'], ['Pausada', 'Pausadas'], ['Finalizada', 'Finalizadas'], ['Cancelada', 'Canceladas']] };
const tipoDonacion: Campo = { id: 'tipoDonacion', etiqueta: 'Tipo de donación', control: 'lista', todos: 'Todos', valores: [['ALIMENTO', 'Alimento'], ['MATERIAL', 'Material'], ['ECONOMICO', 'Económico (dinero)']] };
const top: Campo = { id: 'top', etiqueta: 'Cantidad en los rankings', control: 'lista', valores: [['3', 'Top 3'], ['5', 'Top 5'], ['10', 'Top 10'], ['20', 'Top 20'], ['50', 'Top 50']] };

export const VALORES_INICIALES: Record<string, string> = { top: '10', orden: 'donaciones' };

export const REPORTES: Reporte[] = [
  {
    id: 'campanas', titulo: 'Campañas', etiquetaFechas: 'Campañas vigentes y donaciones del período',
    campos: [campana, estadoCampana, tipoDonacion, top],
    consultas: [
      { id: 'resumen', titulo: 'Resumen de campañas' }, { id: 'recaudacion', titulo: 'Las que más recaudaron' },
      { id: 'mas_donaciones', titulo: 'Las que tienen más donaciones' }, { id: 'productos', titulo: 'Productos más donados' },
      { id: 'donantes', titulo: 'Mejores donantes' }, { id: 'estados', titulo: 'Totales por estado' },
    ],
  },
  {
    id: 'donaciones', titulo: 'Donaciones', tituloPropio: 'Mis donaciones', rolPropio: 'donante', etiquetaFechas: 'Fecha de la donación',
    campos: [
      { ...campana, valores: [['sin', 'Sin campaña']] }, estadoCampana, tipoDonacion,
      { id: 'estado', etiqueta: 'Estado de la donación', control: 'lista', todos: 'Todos', valores: iguales('REGISTRADA', 'ASIGNADA_PARCIAL', 'ASIGNADA_TOTAL', 'ANULADA') },
      { id: 'modalidad', etiqueta: 'Modalidad', control: 'lista', todos: 'Todas', valores: [['ONLINE', 'En línea'], ['PRESENCIAL', 'Presencial']] },
      { id: 'categoriaId', etiqueta: 'Categoría', control: 'lista', origen: 'categorias', todos: 'Todas' },
      { id: 'producto', etiqueta: 'Producto', control: 'texto', ayuda: 'Ej.: arroz' },
      { id: 'busqueda', etiqueta: 'Donante o código', control: 'texto', soloCoordinacion: true },
      top,
      { id: 'incluirAnuladas', etiqueta: 'Mostrar anuladas en el detalle', control: 'casilla' },
    ],
    consultas: [
      { id: 'detalle', titulo: 'Detalle de donaciones' }, { id: 'productos', titulo: 'Productos más donados' },
      { id: 'dinero', titulo: 'Dinero recibido' }, { id: 'campanas_donaciones', titulo: 'Campañas con más donaciones', soloCoordinacion: true },
      { id: 'campanas_recaudacion', titulo: 'Campañas que más recaudaron', soloCoordinacion: true },
      { id: 'gestores', titulo: 'Voluntarios que más gestionaron', soloCoordinacion: true },
    ],
  },
  {
    id: 'donantes', titulo: 'Donantes', etiquetaFechas: 'Fecha de la donación',
    campos: [
      campana, tipoDonacion,
      { id: 'orden', etiqueta: 'Ordenar por', control: 'lista', valores: [['donaciones', 'Número de donaciones'], ['bob', 'Dinero donado (BOB)'], ['usd', 'Dinero donado (USD)']] },
      top,
      { id: 'soloVoluntarios', etiqueta: 'Solo donantes que son voluntarios', control: 'casilla' },
    ],
    consultas: [{ id: 'ranking', titulo: 'Mejores donantes' }, { id: 'aportes', titulo: 'Qué aportó cada uno' }],
  },
  {
    id: 'voluntariado', titulo: 'Voluntariado y asistencias', tituloPropio: 'Mi voluntariado y asistencias', rolPropio: 'voluntario', etiquetaFechas: 'Fecha de la actividad',
    campos: [
      campana,
      { id: 'actividadId', etiqueta: 'Actividad', control: 'lista', origen: 'actividades', todos: 'Todas' },
      { id: 'voluntarioId', etiqueta: 'Voluntario', control: 'lista', origen: 'voluntarios', todos: 'Todos', soloCoordinacion: true },
      { id: 'estado', etiqueta: 'Estado de participación', control: 'lista', todos: 'Inscritos, confirmados y asistencias', valores: iguales('Pendiente', 'Inscrito', 'Confirmado', 'Asistio', 'No_Asistio', 'Rechazado', 'Cancelado') },
      { id: 'estadoActividad', etiqueta: 'Estado de la actividad', control: 'lista', todos: 'Todos', valores: iguales('Planificada', 'En_Curso', 'Finalizada', 'Cancelada') },
      { id: 'tipoActividad', etiqueta: 'Tipo de actividad', control: 'lista', todos: 'Todos', valores: [['CAMPANA', 'Campaña'], ['SOLICITUD_AYUDA', 'Solicitud de ayuda'], ['INVENTARIO', 'Inventario'], ['GENERAL', 'General']] },
      { ...top, soloCoordinacion: true },
    ],
    consultas: [
      { id: 'participaciones', titulo: 'Participaciones' }, { id: 'horas', titulo: 'Voluntarios con más horas', soloCoordinacion: true },
      { id: 'asistencias', titulo: 'Voluntarios con más asistencias', soloCoordinacion: true },
      { id: 'gestiones', titulo: 'Más donaciones gestionadas', soloCoordinacion: true }, { id: 'actividades', titulo: 'Resumen por actividad', soloCoordinacion: true },
    ],
  },
  {
    id: 'voluntarios_baja', titulo: 'Voluntarios dados de baja', etiquetaFechas: 'Fecha de la baja', rango: 'todo',
    campos: [
      { id: 'situacion', etiqueta: 'Situación', control: 'lista', todos: 'Todas las bajas', valores: [['vigentes', 'Siguen de baja'], ['reactivados', 'Reactivados']] },
      { id: 'dadoPor', etiqueta: 'Responsable de la baja', control: 'lista', origen: 'responsables', todos: 'Todos' },
      { id: 'busqueda', etiqueta: 'Nombre o motivo', control: 'texto' },
    ],
    consultas: [{ id: 'listado', titulo: 'Listado de bajas' }, { id: 'responsables', titulo: 'Bajas por responsable' }],
  },
  {
    id: 'usuarios', titulo: 'Usuarios', soloAdmin: true, etiquetaFechas: 'Fecha de registro', rango: 'todo',
    campos: [
      { id: 'rol', etiqueta: 'Rol', control: 'lista', todos: 'Todos', valores: [['administrador', 'Administrador'], ['coordinador', 'Coordinador'], ['voluntario', 'Voluntario'], ['donante', 'Donante'], ['beneficiario', 'Beneficiario']] },
      { id: 'estadoCuenta', etiqueta: 'Estado de la cuenta', control: 'lista', todos: 'Todas', valores: [['Activo', 'Activas'], ['Inactivo', 'Inactivas'], ['Eliminado', 'Eliminadas']] },
      { id: 'estadoVoluntario', etiqueta: 'Estado como voluntario', control: 'lista', todos: 'Cualquiera', valores: iguales('Pendiente', 'Aprobado', 'Rechazado', 'Baja') },
      { id: 'estadoBeneficiario', etiqueta: 'Estado como beneficiario', control: 'lista', todos: 'Cualquiera', valores: iguales('Pendiente', 'Verificado', 'Rechazado', 'Corregir') },
      { id: 'busqueda', etiqueta: 'Nombre o correo', control: 'texto' },
    ],
    consultas: [{ id: 'listado', titulo: 'Listado de usuarios' }, { id: 'cuentas', titulo: 'Activos e inactivos' }, { id: 'roles', titulo: 'Totales por rol' }],
  },
  {
    id: 'solicitudes', titulo: 'Solicitudes de ayuda', tituloPropio: 'Mis solicitudes de ayuda', rolPropio: 'beneficiario', etiquetaFechas: 'Fecha de la solicitud',
    campos: [
      { id: 'tipoAyuda', etiqueta: 'Tipo de ayuda', control: 'lista', todos: 'Todos', valores: [['Alimentaria', 'Alimentaria'], ['Material', 'Material'], ['Economica', 'Económica'], ['Salud', 'Salud'], ['Vivienda', 'Vivienda'], ['Educacion', 'Educación'], ['Otra', 'Otra']] },
      { id: 'prioridad', etiqueta: 'Prioridad', control: 'lista', todos: 'Todas', valores: iguales('Alta', 'Media', 'Baja') },
      { id: 'estado', etiqueta: 'Estado', control: 'lista', todos: 'Todos', valores: iguales('Pendiente', 'Aprobada', 'Rechazada') },
      { id: 'busqueda', etiqueta: 'Beneficiario o descripción', control: 'texto', soloCoordinacion: true },
    ],
    consultas: [{ id: 'listado', titulo: 'Listado de solicitudes' }, { id: 'por_tipo', titulo: 'Totales por tipo' }, { id: 'por_prioridad', titulo: 'Totales por prioridad' }],
  },
];

export const reportesDisponibles = ({ roles, esAdmin, esCoordinacion }: Perfil): Reporte[] =>
  REPORTES.filter((r) => (r.soloAdmin ? esAdmin : esCoordinacion || (r.rolPropio !== undefined && roles.includes(r.rolPropio))));
