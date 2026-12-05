import { z } from 'zod';

// ───────────── Utilidades ─────────────

export const redondear = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** '2026-10' o '2026-10-15' → '2026-10-01' */
export const primerDiaMes = (fecha: string) => `${fecha.slice(0, 7)}-01`;

export const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

/** '2026-10-01' → 'octubre 2026' */
export const nombreMes = (periodo: string) => {
  const [a, m] = periodo.split('-');
  return `${MESES[Number(m) - 1]} ${a}`;
};

/**
 * Semanas de un mes cortadas a sus límites: la primera empieza el día 1 y la última
 * acaba el último día. '2026-10' → [{ inicio: '2026-10-01', fin: '2026-10-04' }, { inicio: '2026-10-05', … }]
 */
export const semanasDelMes = (periodo: string) => {
  const [a, m] = periodo.split('-').map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const iso = (d: number) => `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const semanas: { inicio: string; fin: string }[] = [];
  for (let d = 1; d <= ultimo; ) {
    // getUTCDay: 0 = domingo; la semana acaba en domingo
    const hastaDomingo = (7 - new Date(Date.UTC(a, m - 1, d)).getUTCDay()) % 7;
    const fin = Math.min(d + hastaDomingo, ultimo);
    semanas.push({ inicio: iso(d), fin: iso(fin) });
    d = fin + 1;
  }
  return semanas;
};

export const horasSemanaSchema = z.object({
  horas: z.coerce.number().min(0, 'Las horas no pueden ser negativas').max(500, 'Demasiadas horas para una semana'),
  notas: z.string().trim().optional().nullable().transform((v) => (v ? v : null)),
});
export type HorasSemanaInput = z.infer<typeof horasSemanaSchema>;

// Campos opcionales que llegan vacíos desde los formularios
const texto = z.string().trim().optional().nullable().transform((v) => (v ? v : null));
const fecha = z.string().optional().nullable().transform((v) => (v ? v : null));
const numero = z.coerce.number();

// ───────────── Clientes ─────────────

export const clienteSchema = z.object({
  nombre: z.string().trim().min(1, 'Escribe el nombre del cliente'),
  cif: texto,
  direccion: texto,
  cp: texto,
  ciudad: texto,
  provincia: texto,
  email: texto,
  telefono: texto,
  contacto: texto,
  web: texto,
  notas: texto,
  pago_tipo: z.enum(['empresa', 'dias', 'dia_mes']).default('empresa'),
  pago_valor: z.coerce.number().int().min(0).max(365).optional().nullable(),
}).refine((c) => c.pago_tipo === 'empresa' || (c.pago_valor != null && !Number.isNaN(c.pago_valor)), {
  message: 'Indica los días o el día del mes en que paga',
}).refine((c) => c.pago_tipo !== 'dia_mes' || (c.pago_valor! >= 1 && c.pago_valor! <= 31), {
  message: 'El día del mes tiene que estar entre 1 y 31',
});
export type ClienteInput = z.infer<typeof clienteSchema>;

export type CondicionPago = { pago_tipo?: 'empresa' | 'dias' | 'dia_mes' | null; pago_valor?: number | null };

/**
 * Fecha límite de pago de una factura según la condición del cliente.
 * «dia_mes» con 5: una factura del 31/10 vence el 05/11. Si el mes siguiente no
 * tiene ese día (p. ej. 31 en febrero), se usa su último día.
 */
export function calcularVencimiento(fecha: string, cliente: CondicionPago | null | undefined, diasEmpresa: number) {
  const [a, m, d] = fecha.slice(0, 10).split('-').map(Number);
  if (cliente?.pago_tipo === 'dia_mes' && cliente.pago_valor) {
    const ultimo = new Date(Date.UTC(a, m + 1, 0)).getUTCDate();
    return new Date(Date.UTC(a, m, Math.min(cliente.pago_valor, ultimo))).toISOString().slice(0, 10);
  }
  const dias = cliente?.pago_tipo === 'dias' && cliente.pago_valor != null ? cliente.pago_valor : diasEmpresa;
  return new Date(Date.UTC(a, m - 1, d + dias)).toISOString().slice(0, 10);
}

/** Texto corto de la condición: «a 30 días», «día 5 del mes siguiente» */
export function textoCondicionPago(cliente: CondicionPago | null | undefined, diasEmpresa: number) {
  if (cliente?.pago_tipo === 'dia_mes' && cliente.pago_valor) return `día ${cliente.pago_valor} del mes siguiente`;
  const dias = cliente?.pago_tipo === 'dias' && cliente.pago_valor != null ? cliente.pago_valor : diasEmpresa;
  return dias === 0 ? 'al contado' : `a ${dias} días`;
}

// ───────────── Proyectos ─────────────

export const ESTADOS_PROYECTO = ['activo', 'pausado', 'terminado'] as const;
export type EstadoProyecto = (typeof ESTADOS_PROYECTO)[number];

export const TIPOS_PROYECTO = [
  { clave: 'web', nombre: 'Web corporativa' },
  { clave: 'ecommerce', nombre: 'Tienda online' },
  { clave: 'software', nombre: 'Software a medida' },
  { clave: 'app', nombre: 'App móvil' },
  { clave: 'automatizacion', nombre: 'Automatización' },
  { clave: 'integracion', nombre: 'Integraciones' },
  { clave: 'ia', nombre: 'Inteligencia artificial' },
  { clave: 'seo', nombre: 'SEO y rendimiento' },
  { clave: 'otro', nombre: 'Otro' },
] as const;
export type TipoProyecto = (typeof TIPOS_PROYECTO)[number]['clave'];

type CampoFicha = { clave: string; nombre: string; ayuda?: string; largo?: boolean };
const camposWeb: CampoFicha[] = [
  { clave: 'dominio', nombre: 'Dominio' },
  { clave: 'plataforma', nombre: 'Plataforma', ayuda: 'WordPress, Shopify, a medida…' },
  { clave: 'hosting', nombre: 'Hosting' },
  { clave: 'paginas', nombre: 'Páginas o secciones' },
  { clave: 'idiomas', nombre: 'Idiomas' },
  { clave: 'contenidos', nombre: 'Textos y fotos', ayuda: 'Quién los aporta y cuándo' },
];
const camposDesarrollo: CampoFicha[] = [
  { clave: 'plataformas', nombre: 'Plataformas', ayuda: 'Web, iOS, Android…' },
  { clave: 'tecnologia', nombre: 'Tecnología' },
  { clave: 'repositorio', nombre: 'Repositorio' },
  { clave: 'entornos', nombre: 'Entornos', ayuda: 'Pruebas y producción' },
  { clave: 'usuarios', nombre: 'Usuarios previstos' },
];
const camposIntegracion: CampoFicha[] = [
  { clave: 'herramientas', nombre: 'Herramientas que se conectan' },
  { clave: 'proceso', nombre: 'Proceso que se automatiza', largo: true },
  { clave: 'accesos_api', nombre: 'Claves y API necesarias' },
];

/** Detalles que se apuntan en la ficha de cada tipo de proyecto. Los comunes salen siempre. */
export const CAMPOS_FICHA: Record<TipoProyecto, CampoFicha[]> = {
  web: camposWeb,
  ecommerce: [
    ...camposWeb,
    { clave: 'productos', nombre: 'Número de productos' },
    { clave: 'pagos', nombre: 'Formas de pago' },
    { clave: 'envios', nombre: 'Envíos' },
  ],
  software: camposDesarrollo,
  app: [...camposDesarrollo, { clave: 'tiendas', nombre: 'Cuentas de App Store y Google Play' }],
  automatizacion: camposIntegracion,
  integracion: camposIntegracion,
  ia: [
    { clave: 'caso_uso', nombre: 'Para qué se usa', largo: true },
    { clave: 'canales', nombre: 'Canales', ayuda: 'Web, WhatsApp, correo…' },
    { clave: 'datos', nombre: 'Datos de partida' },
    ...camposIntegracion.slice(0, 1),
  ],
  seo: [
    { clave: 'dominio', nombre: 'Dominio' },
    { clave: 'palabras', nombre: 'Búsquedas objetivo', largo: true },
    { clave: 'competidores', nombre: 'Competidores' },
    { clave: 'analitica', nombre: 'Acceso a Analytics y Search Console' },
  ],
  otro: [],
};
export const CAMPOS_FICHA_COMUNES: CampoFicha[] = [
  { clave: 'contacto', nombre: 'Persona de contacto del proyecto' },
  { clave: 'objetivo', nombre: 'Objetivo', largo: true },
  { clave: 'accesos', nombre: 'Dónde están los accesos', ayuda: 'Nunca contraseñas: solo dónde encontrarlos' },
  { clave: 'observaciones', nombre: 'Observaciones', largo: true },
];

export const fichaProyectoSchema = z.object({ ficha: z.record(z.string().trim().max(2000)) });
export const nombreTipoProyecto = (t: string) => TIPOS_PROYECTO.find((x) => x.clave === t)?.nombre ?? t;

/** hitos: importe cerrado repartido en entregas · horas: cada mes se factura lo trabajado */
export const MODALIDADES = ['hitos', 'horas'] as const;
export type Modalidad = (typeof MODALIDADES)[number];

export const proyectoSchema = z.object({
  cliente_id: z.string().uuid('Elige un cliente'),
  nombre: z.string().trim().min(1, 'Escribe el nombre del proyecto'),
  referencia: texto,
  tipo: z.enum(TIPOS_PROYECTO.map((t) => t.clave) as [TipoProyecto, ...TipoProyecto[]]).default('web'),
  descripcion: texto,
  url: texto,
  concepto: z.string().trim().min(1, 'Escribe qué se factura'),
  modalidad: z.enum(MODALIDADES).default('hitos'),
  estado: z.enum(ESTADOS_PROYECTO).default('activo'),
  fecha_inicio: fecha,
  fecha_fin: fecha,
  presupuesto: numero.min(0).default(0),
  horas_mes: numero.min(0).default(0),
  precio_hora: numero.min(0).default(0),
  iva_pct: numero.min(0).max(100).default(0),
  retencion_pct: numero.min(0).max(100).default(0),
  notas: texto,
});
export type ProyectoInput = z.infer<typeof proyectoSchema>;

export const hitoSchema = z.object({
  nombre: z.string().trim().min(1, 'Escribe el nombre del hito'),
  descripcion: texto,
  importe: numero.min(0, 'El importe no puede ser negativo'),
  fecha_prevista: fecha,
});
export type HitoInput = z.infer<typeof hitoSchema>;

/** Facturar un hito: como factura emitida o como prefactura para revisar */
export const facturarHitoSchema = z.object({
  fecha: z.string().min(1).optional(),
  borrador: z.boolean().optional(),
});

// ───────────── Facturas ─────────────

export const ESTADOS_FACTURA = ['borrador', 'emitida', 'cobrada', 'anulada'] as const;
export type EstadoFactura = (typeof ESTADOS_FACTURA)[number];

export const lineaSchema = z.object({
  concepto: z.string().trim().min(1, 'Falta el concepto'),
  cantidad: numero,
  unidad: z.string().trim().default('h'),
  precio: numero,
});
export type LineaInput = z.infer<typeof lineaSchema>;

export const facturaSchema = z.object({
  cliente_id: z.string().uuid('Elige un cliente'),
  proyecto_id: z.string().uuid().optional().nullable().transform((v) => v || null),
  periodo: fecha,
  fecha: z.string().min(1),
  vencimiento: fecha,
  iva_pct: numero.min(0).max(100),
  retencion_pct: numero.min(0).max(100).default(0),
  notas: texto,
  /** Prefactura: se guarda sin número hasta que se emite */
  borrador: z.boolean().optional(),
  lineas: z.array(lineaSchema).min(1, 'Añade al menos una línea'),
});
export type FacturaInput = z.infer<typeof facturaSchema>;

/**
 * Rectificar una factura emitida. Sin líneas correctas se anula entera;
 * con ellas, la rectificativa resta lo de la original y suma lo correcto.
 */
export const rectificarSchema = z.object({
  motivo: z.string().trim().min(3, 'Explica qué estaba mal'),
  fecha: z.string().min(1),
  lineas_correctas: z.array(lineaSchema).optional().nullable(),
});
export type RectificarInput = z.infer<typeof rectificarSchema>;

/** Facturación mensual: una factura por proyecto con las horas del mes */
export const facturarMesSchema = z.object({
  periodo: z.string().regex(/^\d{4}-\d{2}/, 'Elige el mes'),
  fecha: z.string().min(1),
  proyectos: z
    .array(
      z.object({
        proyecto_id: z.string().uuid(),
        horas: numero.min(0),
        // Detalle de la línea de este mes; si no viene, se usa el del proyecto
        concepto: z.string().trim().min(1, 'Escribe el detalle de la factura').optional(),
      }),
    )
    .min(1, 'Elige al menos un proyecto'),
});
export type FacturarMesInput = z.infer<typeof facturarMesSchema>;

export interface Totales {
  base: number;
  iva_importe: number;
  retencion_importe: number;
  total: number;
}

export function calcularTotales(lineas: { cantidad: number; precio: number }[], iva_pct: number, retencion_pct: number): Totales {
  const base = redondear(lineas.reduce((s, l) => s + redondear(l.cantidad * l.precio), 0));
  const iva_importe = redondear((base * iva_pct) / 100);
  const retencion_importe = redondear((base * retencion_pct) / 100);
  return { base, iva_importe, retencion_importe, total: redondear(base + iva_importe - retencion_importe) };
}

// ───────────── Presupuestos ─────────────

export const ESTADOS_PRESUPUESTO = ['borrador', 'enviado', 'aceptado', 'rechazado'] as const;
export type EstadoPresupuesto = (typeof ESTADOS_PRESUPUESTO)[number];

export const presupuestoSchema = z.object({
  // Un cliente de la lista o, si aún no lo es, sus datos escritos a mano (una cosa por línea)
  cliente_id: z.string().uuid().optional().nullable().or(z.literal('')).transform((v) => v || null),
  cliente_texto: texto,
  titulo: z.string().trim().min(1, 'Ponle un título al presupuesto'),
  introduccion: texto,
  fecha: z.string().min(1),
  valido_hasta: fecha,
  iva_pct: numero.min(0).max(100),
  retencion_pct: numero.min(0).max(100).default(0),
  forma_pago: z.enum(['unico', 'dos', 'tres', 'convenir', 'personalizada']).default('unico'),
  // Plan de pagos «a convenir»: fecha y cantidad de cada pago (las filas vacías se quitan)
  forma_pago_plan: z
    .array(z.object({ fecha: fecha, importe: z.coerce.number().min(0).nullable().optional(), concepto: texto }))
    .max(12, 'Como mucho 12 pagos')
    .default([])
    .transform((ps) => ps.filter((x) => x.fecha || Number(x.importe) > 0 || x.concepto)),
  // Plan escrito a mano de los presupuestos antiguos con forma «personalizada»: una línea por pago
  forma_pago_texto: texto,
  condiciones: texto,
  notas: texto,
  // Qué proyecto saldrá al cerrarlo y de qué oportunidad viene
  tipo_proyecto: z.enum(TIPOS_PROYECTO.map((t) => t.clave) as [TipoProyecto, ...TipoProyecto[]]).optional().nullable(),
  oportunidad_id: z.string().uuid().nullable().optional(),
  lineas: z.array(lineaSchema).min(1, 'Añade al menos una línea'),
})
  .refine((p) => p.cliente_id || p.cliente_texto, { message: 'Elige un cliente o escribe sus datos' })
  .refine((p) => p.forma_pago !== 'personalizada' || planDePagos(p).length, {
    message: 'Escribe el plan de pagos: una línea por pago',
    path: ['forma_pago_texto'],
  })
  .refine((p) => p.forma_pago_plan.every((x) => x.fecha && Number(x.importe) > 0), {
    message: 'Pon la fecha y la cantidad de cada pago',
    path: ['forma_pago_plan'],
  });
export type PresupuestoInput = z.infer<typeof presupuestoSchema>;

/**
 * Cómo se paga lo que es de pago único (la web, el logo, las fotos): lo elige el comercial en
 * cada presupuesto. Las cuotas (mantenimiento, QR, dominio) van aparte, por meses o por años.
 */
export const FORMAS_PAGO = {
  unico: { nombre: 'Pago único', condicion: 'un solo pago del 100 % al aceptar el presupuesto' },
  dos: { nombre: '50 % y 50 %', condicion: '50 % al aceptar el presupuesto y 50 % a la entrega, antes de publicar la web' },
  tres: { nombre: '3 pagos', condicion: 'tres pagos iguales: al aceptar el presupuesto, al aprobar el diseño y a la entrega, antes de publicar la web' },
  convenir: { nombre: 'A convenir', condicion: 'en las fechas y cantidades acordadas entre las partes' },
  personalizada: { nombre: 'Personalizada', condicion: 'según el plan de pagos acordado' },
} as const;
export type FormaPago = keyof typeof FORMAS_PAGO;

/** Plan de pagos escrito a mano → un pago por línea, sin viñetas */
export function plazosPersonalizados(texto?: string | null) {
  return (texto ?? '').split('\n').map((l) => l.trim().replace(/^[-•*]\s*/, '')).filter(Boolean);
}

export interface PagoAcordado {
  fecha?: string | null;
  importe?: number | string | null;
  concepto?: string | null;
}
type ConPlan = { forma_pago?: string | null; forma_pago_texto?: string | null; forma_pago_plan?: PagoAcordado[] | null };

/**
 * Los pagos acordados de un presupuesto «a convenir» (o «personalizada»), uno por elemento:
 * «300,00 € el 1 de diciembre de 2026 (reserva)», en orden de fecha. Sin plan, el texto escrito a mano.
 */
export function planDePagos(p: ConPlan) {
  if (p.forma_pago !== 'convenir' && p.forma_pago !== 'personalizada') return [];
  const plan = (p.forma_pago_plan ?? [])
    .filter((x) => x.fecha || Number(x.importe) > 0)
    .sort((a, b) => (a.fecha ?? '9999').localeCompare(b.fecha ?? '9999'))
    .map((x) => [Number(x.importe) > 0 && eurosEs(x.importe), x.fecha && `el ${fechaLargaEs(x.fecha)}`].filter(Boolean).join(' ') + (x.concepto?.trim() ? ` (${x.concepto.trim()})` : ''));
  return plan.length ? plan : plazosPersonalizados(p.forma_pago_texto);
}

/** Lo que no es cuota (la web, el logo…), con IVA y retención: el «precio cerrado» del presupuesto */
export function precioCerrado(p: { lineas?: { unidad?: string | null; importe?: number | string | null }[] | null; iva_pct?: number | string | null; retencion_pct?: number | string | null }) {
  const base = (p.lineas ?? []).filter((l) => l.unidad !== 'mes' && l.unidad !== 'año').reduce((t, l) => t + Number(l.importe ?? 0), 0);
  return Math.round(base * (100 + Number(p.iva_pct ?? 0) - Number(p.retencion_pct ?? 0))) / 100;
}

/**
 * Fecha en la que, según los pagos acordados, el Cliente habrá abonado al menos la mitad del
 * precio cerrado: desde ella se cuenta el plazo de entrega. Sin pagos con fecha, null.
 */
export function fechaMitadPagada(p: ConPlan, precio: number) {
  if (p.forma_pago !== 'convenir' && p.forma_pago !== 'personalizada') return null;
  const pagos = (p.forma_pago_plan ?? []).filter((x) => x.fecha && Number(x.importe) > 0).sort((a, b) => a.fecha!.localeCompare(b.fecha!));
  let pagado = 0;
  for (const x of pagos) {
    pagado += Number(x.importe);
    if (pagado + 0.005 >= precio / 2) return x.fecha!;
  }
  return null;
}

export interface PagoPrevisto {
  concepto: string;
  fecha: string | null;
  importe: number;
}

/**
 * Los pagos que se esperan del precio cerrado, en orden: el plan «a convenir» o, según la forma
 * de pago, el 100 %, 50 % y 50 % o tres tercios. Las cuotas (mes, año) se cobran aparte.
 */
export function pagosPrevistos(p: ConPlan & Parameters<typeof precioCerrado>[0]): PagoPrevisto[] {
  if (p.forma_pago === 'convenir' || p.forma_pago === 'personalizada') {
    return (p.forma_pago_plan ?? [])
      .filter((x) => Number(x.importe) > 0)
      .sort((a, b) => (a.fecha ?? '9999').localeCompare(b.fecha ?? '9999'))
      .map((x, i) => ({ concepto: x.concepto?.trim() || `Pago ${i + 1}`, fecha: x.fecha || null, importe: Number(x.importe) }));
  }
  const precio = precioCerrado(p);
  if (!(precio > 0)) return [];
  const partes = (n: number) => {
    const una = Math.floor((precio / n) * 100) / 100;
    return Array.from({ length: n }, (_, i) => (i === n - 1 ? redondear(precio - una * (n - 1)) : una));
  };
  if (p.forma_pago === 'dos') return partes(2).map((importe, i) => ({ concepto: ['50 % al aceptar', '50 % a la entrega'][i], fecha: null, importe }));
  if (p.forma_pago === 'tres') return partes(3).map((importe, i) => ({ concepto: ['1.er pago, al aceptar', '2.º pago, al aprobar el diseño', '3.er pago, a la entrega'][i], fecha: null, importe }));
  return [{ concepto: 'Pago único', fecha: null, importe: precio }];
}

export type EstadoPagoPrevisto = PagoPrevisto & { cobrado: number; pendiente: number; estado: 'cobrado' | 'parcial' | 'pendiente' };

/**
 * Reparte lo cobrado entre los pagos previstos por orden (lo primero que se cobra cubre el
 * primer pago, y así), y dice cuánto se ha cobrado en total y cuánto falta.
 */
export function estadoDePagos(previstos: PagoPrevisto[], cobros: { importe: number | string }[]) {
  const cobrado = redondear(cobros.reduce((t, c) => t + Number(c.importe), 0));
  let queda = cobrado;
  const pagos: EstadoPagoPrevisto[] = previstos.map((x) => {
    const aqui = redondear(Math.min(queda, x.importe));
    queda = redondear(queda - aqui);
    const pendiente = redondear(x.importe - aqui);
    return { ...x, cobrado: aqui, pendiente, estado: pendiente <= 0.005 ? 'cobrado' : aqui > 0 ? 'parcial' : 'pendiente' };
  });
  const previsto = redondear(previstos.reduce((t, x) => t + x.importe, 0));
  return { pagos, cobrado, previsto, pendiente: redondear(Math.max(previsto - cobrado, 0)), siguiente: pagos.findIndex((x) => x.estado !== 'cobrado') };
}

export const pagoPresupuestoSchema = z.object({
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pon la fecha del pago'),
  importe: z.coerce.number().positive('Pon cuánto ha pagado').max(10_000_000),
  concepto: z.string().trim().max(120).optional().nullable().transform((v) => v || null),
  nota: z.string().trim().max(500).optional().nullable().transform((v) => v || null),
});
export type PagoPresupuestoInput = z.infer<typeof pagoPresupuestoSchema>;

/** Desde cuándo cuenta el plazo de entrega en las plantillas (la frase antigua y la de ahora) */
const DESDE_PAGO = /(\d+)\s+días\s+(naturales|hábiles),\s+contados desde (?:la recepción del primer pago|que el Cliente haya abonado al menos el 50 % del precio cerrado)(?!\s*\(previsto)/;

/**
 * Pone en el contrato cuándo está previsto tener pagado el 50 % y la fecha de entrega que resulta:
 * tras «N días naturales|hábiles, contados desde …» añade «(previsto para el …; entrega prevista el …)».
 * Los días hábiles saltan sábados y domingos.
 */
export function fechaEntregaEnContrato(cuerpo: string, pago: string | null) {
  if (!pago) return cuerpo;
  return cuerpo.replace(DESDE_PAGO, (todo, n: string, tipo: string) => {
    const d = new Date(`${pago}T12:00:00Z`);
    for (let quedan = Number(n); quedan > 0; ) {
      d.setUTCDate(d.getUTCDate() + 1);
      if (tipo === 'naturales' || (d.getUTCDay() !== 0 && d.getUTCDay() !== 6)) quedan--;
    }
    return `${todo} (previsto para el ${fechaLargaEs(pago)}; entrega prevista el ${fechaLargaEs(d.toISOString())})`;
  });
}

/** La forma de pago de un presupuesto en una frase («50 % al aceptar…», o los pagos acordados) */
export function condicionPago(p: ConPlan) {
  const plan = planDePagos(p);
  if (plan.length) return plan.join('; ');
  return (FORMAS_PAGO[p.forma_pago as FormaPago] ?? FORMAS_PAGO.dos).condicion;
}

/** Los plazos de la forma de pago, como lista del contrato */
function plazosContrato(p: ConPlan) {
  const forma = (p.forma_pago as FormaPago) in FORMAS_PAGO ? (p.forma_pago as FormaPago) : 'dos';
  const plan = planDePagos(p);
  if (plan.length) return plan.map((l) => `- ${l}`).join('\n');
  if (forma === 'convenir' || forma === 'personalizada')
    return '- La forma y las fechas de pago se acordarán entre las partes por escrito antes de iniciar los trabajos.';
  if (forma === 'unico') return '- **100 %** a la firma de este contrato, como condición para iniciar los trabajos.';
  if (forma === 'tres')
    return [
      '- **Un tercio** a la firma de este contrato, como condición para iniciar los trabajos.',
      '- **Un tercio** a la aprobación del diseño por el Cliente.',
      '- **Un tercio** a la entrega de la web terminada y antes de su publicación.',
    ].join('\n');
  return ['- **50 %** a la firma de este contrato, como condición para iniciar los trabajos.', '- **50 %** a la entrega de la web terminada y antes de su publicación.'].join('\n');
}

/**
 * Cliente de un presupuesto escrito a mano → la misma forma que un cliente de la lista,
 * para que la ficha, el PDF y la firma lo muestren igual. La primera línea es el nombre.
 */
export function clienteDeTexto(texto?: string | null) {
  const lineas = (texto ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
  if (!lineas.length) return null;
  // CIF, correo y teléfono se reconocen; el resto se toma como dirección
  const limpia = (l: string) => l.replace(/^(cif|nif|dni|email|e-mail|correo|tel[eé]fono|tel|m[oó]vil)\.?\s*:?\s*/i, '').trim();
  const resto = lineas.slice(1);
  const cif = resto.map(limpia).find((l) => /^([A-Z]\d{7}[A-Z0-9]|\d{8}[A-Z]|[XYZ]\d{7}[A-Z])$/i.test(l.replace(/[\s.-]/g, '')));
  const email = resto.map(limpia).find((l) => /^\S+@\S+\.\S+$/.test(l));
  const telefono = resto.map(limpia).find((l) => /^\+?[\d\s]{9,15}$/.test(l));
  const direccion = resto.filter((l) => ![cif, email, telefono].includes(limpia(l))).join(', ') || null;
  return { id: null, nombre: lineas[0], lineas: resto, cif: cif ?? null, email: email ?? null, telefono: telefono ?? null, direccion, contacto: null };
}

/** Al aceptar un presupuesto se crea el proyecto y cada línea pasa a ser un hito */
export const aceptarPresupuestoSchema = z.object({
  crear_proyecto: z.boolean().default(true),
  nombre: z.string().trim().optional(),
  tipo: z.enum(TIPOS_PROYECTO.map((t) => t.clave) as [TipoProyecto, ...TipoProyecto[]]).optional(),
  fecha_inicio: fecha,
});
export type AceptarPresupuestoInput = z.infer<typeof aceptarPresupuestoSchema>;

// ───────────── CRM: oportunidades y agenda ─────────────

export const ETAPAS_OPORTUNIDAD = [
  { clave: 'nuevo', nombre: 'Nuevo contacto' },
  { clave: 'demo_solicitada', nombre: 'Demo solicitada' },
  { clave: 'demo_lista', nombre: 'Presentar demo' },
  { clave: 'reunion_cierre', nombre: 'Reunión de cierre' },
  { clave: 'propuesta', nombre: 'Propuesta' },
  { clave: 'ganado', nombre: 'Ganado' },
  { clave: 'perdido', nombre: 'Perdido' },
] as const;
export type EtapaOportunidad = (typeof ETAPAS_OPORTUNIDAD)[number]['clave'];
const etapas = ETAPAS_OPORTUNIDAD.map((e) => e.clave) as [EtapaOportunidad, ...EtapaOportunidad[]];
export const nombreEtapa = (e: string) => ETAPAS_OPORTUNIDAD.find((x) => x.clave === e)?.nombre ?? e;

export const ORIGENES_OPORTUNIDAD = [
  { clave: 'web', nombre: 'Web' },
  { clave: 'recomendacion', nombre: 'Recomendación' },
  { clave: 'redes', nombre: 'Redes sociales' },
  { clave: 'llamada', nombre: 'Llamada' },
  { clave: 'evento', nombre: 'Evento' },
  { clave: 'otro', nombre: 'Otro' },
] as const;
type OrigenOportunidad = (typeof ORIGENES_OPORTUNIDAD)[number]['clave'];

const idOpcionalCrm = z.string().uuid().optional().nullable().or(z.literal('')).transform((v) => v || null);

export const oportunidadSchema = z.object({
  titulo: z.string().trim().min(1, 'Ponle un título: qué quiere el cliente'),
  etapa: z.enum(etapas).default('nuevo'),
  cliente_id: idOpcionalCrm,
  contacto_empresa: texto,
  contacto_nombre: texto,
  contacto_email: texto,
  contacto_telefono: texto,
  origen: z.enum(ORIGENES_OPORTUNIDAD.map((o) => o.clave) as [OrigenOportunidad, ...OrigenOportunidad[]]).default('otro'),
  tipo_proyecto: z.enum(TIPOS_PROYECTO.map((t) => t.clave) as [TipoProyecto, ...TipoProyecto[]]).optional().nullable().or(z.literal('')).transform((v) => v || null),
  importe: numero.min(0).default(0),
  cierre_previsto: fecha,
  responsable_id: idOpcionalCrm,
  sector: texto,
  requisitos: texto,
  notas: texto,
}).refine((o) => o.cliente_id || o.contacto_empresa || o.contacto_nombre, { message: 'Elige un cliente o escribe el contacto' });
export type OportunidadInput = z.infer<typeof oportunidadSchema>;

export const moverOportunidadSchema = z.object({
  etapa: z.enum(etapas),
  motivo_perdida: texto,
});
export type MoverOportunidadInput = z.infer<typeof moverOportunidadSchema>;

/** Momento exacto de una hora de España (la agenda se guarda con zona horaria y España cambia entre +01:00 y +02:00) */
export function instanteMadrid(dia: string, hora = '00:00:00') {
  const utc = Date.parse(`${dia}T${hora}Z`);
  const enMadrid = Date.parse(`${new Date(utc).toLocaleString('sv-SE', { timeZone: 'Europe/Madrid' }).replace(' ', 'T')}Z`);
  return new Date(utc - (enMadrid - utc)).toISOString();
}

export const TIPOS_EVENTO = [
  { clave: 'reunion', nombre: 'Reunión' },
  { clave: 'llamada', nombre: 'Llamada' },
  { clave: 'tarea', nombre: 'Tarea' },
  { clave: 'entrega', nombre: 'Entrega' },
  { clave: 'otro', nombre: 'Otro' },
] as const;
type TipoEvento = (typeof TIPOS_EVENTO)[number]['clave'];

/** Dirección web: sin esquema se le pone https://; solo se admite http y https */
const urlWeb = z.string().trim().min(1, 'Falta el enlace')
  .transform((u) => (/^[a-z][a-z0-9+.-]*:/i.test(u) ? u : `https://${u}`))
  .refine((u) => /^https?:\/\/[^\s/]+\.[^\s]+$/i.test(u), 'El enlace no es válido');

/** Enlace de un evento (web demo, documento…) */
export const enlaceEventoSchema = z.object({
  nombre: texto,
  url: urlWeb,
});

/** Lo que necesitan quienes hacen la demo */
export const solicitudDemoSchema = z.object({
  sector: z.string().trim().min(2, 'Indica el sector del cliente'),
  requisitos: z.string().trim().min(10, 'Explica la idea de lo que hay que crear'),
  demo_para: fecha,
});
export type SolicitudDemoInput = z.infer<typeof solicitudDemoSchema>;

export const demoListaSchema = z.object({ url: urlWeb, nota: texto });
export type DemoListaInput = z.infer<typeof demoListaSchema>;

export const eventoSchema = z.object({
  titulo: z.string().trim().min(1, 'Ponle un título'),
  tipo: z.enum(TIPOS_EVENTO.map((t) => t.clave) as [TipoEvento, ...TipoEvento[]]).default('reunion'),
  inicio: z.string().min(1, 'Pon la fecha'),
  fin: fecha,
  todo_el_dia: z.coerce.boolean().default(false),
  lugar: texto,
  descripcion: texto,
  enlaces: z.array(enlaceEventoSchema).max(10, 'Como mucho 10 enlaces').default([]),
  cliente_id: idOpcionalCrm,
  oportunidad_id: idOpcionalCrm,
  proyecto_id: idOpcionalCrm,
  responsable_id: idOpcionalCrm,
}).refine((e) => !e.fin || e.fin >= e.inicio, { message: 'El final no puede ser anterior al inicio' });
export type EventoInput = z.infer<typeof eventoSchema>;

// ───────────── Catálogo de productos y servicios ─────────────

export const TIPOS_CATALOGO = [
  { clave: 'servicio', nombre: 'Servicio' },
  { clave: 'producto', nombre: 'Producto' },
] as const;

export const UNIDADES = [
  { clave: 'ud', nombre: 'unidades' },
  { clave: 'h', nombre: 'horas' },
  { clave: 'pa', nombre: 'partida' },
  { clave: 'mes', nombre: 'meses' },
  { clave: 'año', nombre: 'años' },
] as const;

export const catalogoSchema = z.object({
  tipo: z.enum(['servicio', 'producto']).default('servicio'),
  nombre: z.string().trim().min(1, 'Escribe el nombre'),
  descripcion: texto,
  categoria: texto,
  unidad: z.string().trim().min(1).default('ud'),
  precio: numero.min(0, 'El precio no puede ser negativo'),
  coste: z.coerce.number().min(0).optional().nullable(),
  activo: z.coerce.boolean().default(true),
});
export type CatalogoInput = z.infer<typeof catalogoSchema>;

/** Línea de presupuesto o factura a partir de un elemento del catálogo: el nombre y, debajo, la descripción */
export const lineaDeCatalogo = (c: { nombre: string; descripcion?: string | null; unidad: string; precio: number | string }, cantidad = 1) => ({
  concepto: c.descripcion ? `${c.nombre}\n${c.descripcion}` : c.nombre,
  cantidad,
  unidad: c.unidad,
  precio: Number(c.precio),
});

// ───────────── Contratos ─────────────

export const ESTADOS_CONTRATO = ['borrador', 'enviado', 'firmado', 'rechazado', 'anulado'] as const;
export type EstadoContrato = (typeof ESTADOS_CONTRATO)[number];

export const plantillaContratoSchema = z.object({
  nombre: z.string().trim().min(1, 'Ponle un nombre a la plantilla'),
  descripcion: texto,
  cuerpo: z.string().trim().min(20, 'Escribe el texto del contrato'),
  activa: z.coerce.boolean().default(true),
});
export type PlantillaContratoInput = z.infer<typeof plantillaContratoSchema>;

const idOpcional = z.string().uuid().optional().nullable().or(z.literal('')).transform((v) => v || null);

export const contratoSchema = z.object({
  cliente_id: z.string().uuid('Elige un cliente'),
  proyecto_id: idOpcional,
  presupuesto_id: idOpcional,
  plantilla_id: idOpcional,
  titulo: z.string().trim().min(1, 'Ponle un título al contrato'),
  cuerpo: z.string().trim().min(20, 'Escribe el texto del contrato'),
  fecha: z.string().min(1),
  notas: texto,
});
export type ContratoInput = z.infer<typeof contratoSchema>;

/** Variables que se pueden usar en las plantillas, con un ejemplo para la ayuda */
export const VARIABLES_CONTRATO = [
  ['empresa.nombre', 'Tu nombre o razón social'], ['empresa.cif', 'Tu CIF o DNI'], ['empresa.direccion_completa', 'Tu dirección'], ['empresa.ciudad', 'Tu ciudad'],
  ['empresa.dias_pago', 'Días para pagar'], ['cliente.nombre', 'Razón social del cliente'], ['cliente.cif', 'CIF del cliente'],
  ['cliente.direccion_completa', 'Dirección del cliente'], ['cliente.contacto', 'Persona de contacto'], ['proyecto.nombre', 'Proyecto'],
  ['proyecto.inicio', 'Fecha de inicio'], ['proyecto.entrega', 'Entrega prevista'], ['presupuesto.numero', 'Nº de presupuesto'],
  ['presupuesto.base', 'Importe sin IVA'], ['presupuesto.total', 'Importe con IVA'], ['servicios.lista', 'Servicios recurrentes del cliente'],
  ['fecha.larga', 'Fecha del contrato'], ['fecha.ciudad', 'Ciudad donde se firma'],
  ['empresa.email', 'Tu correo'], ['empresa.telefono', 'Tu teléfono'], ['empresa.iban', 'Tu IBAN (si no lo hay: «que figure en cada factura»)'],
  ['cliente.email', 'Correo del cliente'], ['cliente.telefono', 'Teléfono del cliente'],
  ['presupuesto.fecha', 'Fecha del presupuesto'], ['presupuesto.partidas', 'Partidas del presupuesto (precio cerrado, anual y mensual)'],
  ['presupuesto.plazos', 'Plazos de la forma de pago del presupuesto (100 %, 50 y 50 o tres pagos)'],
] as const;

/** Partidas de un presupuesto agrupadas como en su PDF: precio cerrado, pago anual (unidad «año») y cuota mensual (unidad «mes»). Sin IVA, sin «+ IVA» */
function partidasPresupuesto(lineas: any[] | undefined, ivaPct: number) {
  if (!lineas?.length) return '';
  const grupos = [
    { titulo: 'Precio cerrado', sufijo: '', es: (u: string) => u !== 'mes' && u !== 'año' },
    { titulo: 'Pago anual', sufijo: ' al año', es: (u: string) => u === 'año' },
    { titulo: 'Cuota mensual', sufijo: ' al mes', es: (u: string) => u === 'mes' },
  ];
  return grupos
    .map((g) => {
      const ls = [...lineas].sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0)).filter((l) => g.es(l.unidad));
      if (!ls.length) return '';
      const filas = ls.map((l) => {
        const [nombre, ...detalle] = String(l.concepto).split('\n');
        const cant = Number(l.cantidad) !== 1 && l.unidad !== 'mes' && l.unidad !== 'año' ? ` × ${Number(l.cantidad)}` : '';
        return `- **${nombre}**${detalle.length ? `: ${detalle.join(' ')}` : ''} · ${eurosEs(l.importe)}${g.sufijo}${cant}${ivaPct > 0 ? ' + IVA' : ''}`;
      });
      return [`**${g.titulo}**`, ...filas].join('\n');
    })
    .filter(Boolean)
    .join('\n\n');
}

const fechaLargaEs = (f?: string | null) =>
  f ? new Date(`${f.slice(0, 10)}T12:00:00Z`).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '';
const eurosEs = (n: unknown) =>
  new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', useGrouping: 'always' } as Intl.NumberFormatOptions).format(Number(n ?? 0));
const direccion = (x: any) =>
  [x?.direccion, [x?.cp, x?.ciudad, x?.provincia && x.provincia !== x.ciudad && `(${x.provincia})`].filter(Boolean).join(' ')].filter(Boolean).join(', ');

/**
 * Pone los datos en las variables de una plantilla. Lo que falta se deja marcado
 * como «[falta …]» para que se vea antes de enviarlo.
 */
export function rellenarPlantilla(
  cuerpo: string,
  d: { empresa?: any; cliente?: any; proyecto?: any; presupuesto?: any; servicios?: any[]; fecha?: string },
) {
  const periodo: Record<string, string> = { mensual: 'al mes', trimestral: 'al trimestre', semestral: 'al semestre', anual: 'al año' };
  const valores: Record<string, string> = {
    'empresa.nombre': d.empresa?.nombre ?? '',
    'empresa.cif': d.empresa?.cif ?? '',
    'empresa.direccion_completa': direccion(d.empresa),
    'empresa.ciudad': d.empresa?.ciudad ?? '',
    'empresa.dias_pago': d.empresa?.dias_vencimiento != null ? String(d.empresa.dias_vencimiento) : '',
    'cliente.nombre': d.cliente?.nombre ?? '',
    'cliente.cif': d.cliente?.cif ?? '',
    'cliente.direccion_completa': direccion(d.cliente),
    'cliente.contacto': d.cliente?.contacto ?? '',
    'proyecto.nombre': d.proyecto?.nombre ?? d.presupuesto?.titulo ?? '',
    'proyecto.inicio': fechaLargaEs(d.proyecto?.fecha_inicio),
    'proyecto.entrega': fechaLargaEs(d.proyecto?.fecha_fin),
    'presupuesto.numero': d.presupuesto?.numero ?? '',
    'presupuesto.base': d.presupuesto ? eurosEs(d.presupuesto.base) : '',
    'presupuesto.total': d.presupuesto ? eurosEs(d.presupuesto.total) : '',
    'servicios.lista': (d.servicios ?? []).map((s) => `- ${s.nombre}${s.detalle ? ` (${s.detalle})` : ''}: ${eurosEs(s.precio)} ${periodo[s.periodicidad] ?? ''}${Number(s.iva_pct ?? 0) > 0 ? ' + IVA' : ''}`).join('\n'),
    'fecha.larga': fechaLargaEs(d.fecha),
    'fecha.ciudad': d.empresa?.ciudad ?? '',
    'empresa.email': d.empresa?.email ?? '',
    'empresa.telefono': d.empresa?.telefono ?? '',
    // El IBAN no es obligatorio: sin él, «a la cuenta que figure en cada factura»
    'empresa.iban': d.empresa?.iban || 'que figure en cada factura',
    'cliente.email': d.cliente?.email ?? '',
    'cliente.telefono': d.cliente?.telefono ?? '',
    'presupuesto.fecha': fechaLargaEs(d.presupuesto?.fecha),
    'presupuesto.plazos': d.presupuesto
      ? plazosContrato(d.presupuesto)
      : '',
    'presupuesto.partidas': partidasPresupuesto(d.presupuesto?.lineas, Number(d.presupuesto?.iva_pct ?? 0)),
  };
  return cuerpo.replace(/\{([a-z_]+\.[a-z_]+)\}/g, (todo, clave: string) => {
    if (!(clave in valores)) return todo;
    return valores[clave] || `[falta ${clave.replace('.', ' · ').replace('_', ' ')}]`;
  });
}

/** «12345678Z» → «DNI», «X1234567L» → «NIE», «B12345678» → «CIF»: cómo llamar al NIF del emisor en los documentos */
export function etiquetaNif(nif?: string | null) {
  const n = (nif ?? '').replace(/[\s.-]/g, '').toUpperCase();
  if (/^\d{8}[A-Z]$/.test(n)) return 'DNI';
  if (/^[XYZ]\d{7}[A-Z]$/.test(n)) return 'NIE';
  return 'CIF';
}

export type ParteTexto = { texto: string; negrita?: boolean };
export type BloqueContrato = { tipo: 'titulo' | 'apartado' | 'parrafo' | 'lista'; partes: ParteTexto[] };

/** «# Título», «## Apartado», párrafos y «- » listas, con **negrita**. Lo usan la web y el PDF. */
export function bloquesContrato(cuerpo: string): BloqueContrato[] {
  const partes = (t: string): ParteTexto[] =>
    t.split(/(\*\*[^*]+\*\*)/).filter(Boolean).map((x) => (x.startsWith('**') && x.endsWith('**') ? { texto: x.slice(2, -2), negrita: true } : { texto: x }));
  const bloques: BloqueContrato[] = [];
  let parrafo: string[] = [];
  const cerrar = () => {
    if (parrafo.length) bloques.push({ tipo: 'parrafo', partes: partes(parrafo.join(' ')) });
    parrafo = [];
  };
  for (const linea of cuerpo.replace(/\r/g, '').split('\n')) {
    const l = linea.trim();
    if (!l) cerrar();
    else if (l.startsWith('## ')) { cerrar(); bloques.push({ tipo: 'apartado', partes: partes(l.slice(3)) }); }
    else if (l.startsWith('# ')) { cerrar(); bloques.push({ tipo: 'titulo', partes: partes(l.slice(2)) }); }
    else if (/^[-•] /.test(l)) { cerrar(); bloques.push({ tipo: 'lista', partes: partes(l.slice(2)) }); }
    else parrafo.push(l);
  }
  cerrar();
  return bloques;
}

// ───────────── Enviar como la empresa o como el usuario ─────────────

/** empresa: sale con el nombre de la empresa · usuario: con el nombre de quien lo envía y se le contesta a él */
export const ENVIAR_COMO = ['empresa', 'usuario'] as const;
export type EnviarComo = (typeof ENVIAR_COMO)[number];
export const enviarComoSchema = z.enum(ENVIAR_COMO).default('empresa');

export const nombreUsuarioSchema = z.object({ nombre: z.string().trim().min(2, 'Escribe tu nombre').max(80) });

/** Firma de un correo enviado por una persona: «Omar Somoza / Stella Group / Tel. …» */
export function firmaUsuario(nombre: string, empresa: { nombre?: string | null; telefono?: string | null } | null | undefined) {
  return [nombre, (empresa?.nombre ?? '').replace(/,?\s*(S\.?L\.?U?\.?|S\.?A\.?U?\.?)$/i, ''), empresa?.telefono ? `Tel. ${empresa.telefono}` : '']
    .filter(Boolean)
    .join('\n');
}

/**
 * Cambia la firma al final de un texto ya escrito (al pasar de enviar como la empresa
 * a enviar como el usuario o al revés). Si la persona ha tocado el final, no lo cambia.
 */
export function cambiarFirma(texto: string, de: string, a: string) {
  const sinEspacios = texto.replace(/\s+$/, '');
  return de && sinEspacios.endsWith(de) ? sinEspacios.slice(0, -de.length) + a : texto;
}

// ───────────── Firma electrónica ─────────────

export const enviarFirmaSchema = z.object({
  email: z.string().trim().toLowerCase().email('Escribe el correo de quien tiene que firmar'),
  nombre: texto,
  mensaje: texto,
  dias: z.coerce.number().int().min(1).max(90).default(30),
  como: enviarComoSchema,
});
export type EnviarFirmaInput = z.infer<typeof enviarFirmaSchema>;

export const firmarSchema = z.object({
  codigo: z.string().trim().regex(/^\d{6}$/, 'El código tiene 6 números'),
  nombre: z.string().trim().min(3, 'Escribe tu nombre y apellidos'),
  nif: z.string().trim().max(20).optional().nullable().transform((v) => (v ? v.toUpperCase() : null)),
  firma: z.string().startsWith('data:image/png;base64,', 'Firma en el recuadro').max(400_000, 'La firma es demasiado grande'),
  acepto: z.literal(true, { errorMap: () => ({ message: 'Marca que has leído el documento y lo aceptas' }) }),
});
export type FirmarInput = z.infer<typeof firmarSchema>;

export const rechazarFirmaSchema = z.object({ motivo: z.string().trim().min(3, 'Cuéntanos brevemente por qué').max(1000) });

// ───────────── Servicios recurrentes ─────────────

export const TIPOS_SERVICIO = [
  { clave: 'hosting', nombre: 'Hosting' },
  { clave: 'dominio', nombre: 'Dominio' },
  { clave: 'mantenimiento', nombre: 'Mantenimiento web' },
  { clave: 'soporte', nombre: 'Soporte técnico' },
  { clave: 'licencia', nombre: 'Licencia' },
  { clave: 'saas', nombre: 'Suscripción SaaS' },
  { clave: 'correo', nombre: 'Correo profesional' },
  { clave: 'otro', nombre: 'Otro' },
] as const;
export type TipoServicio = (typeof TIPOS_SERVICIO)[number]['clave'];
export const nombreTipoServicio = (t: string) => TIPOS_SERVICIO.find((x) => x.clave === t)?.nombre ?? t;

export const PERIODICIDADES = [
  { clave: 'mensual', nombre: 'Mensual', meses: 1 },
  { clave: 'trimestral', nombre: 'Trimestral', meses: 3 },
  { clave: 'semestral', nombre: 'Semestral', meses: 6 },
  { clave: 'anual', nombre: 'Anual', meses: 12 },
] as const;
export type Periodicidad = (typeof PERIODICIDADES)[number]['clave'];
export const mesesPeriodicidad = (p: string) => PERIODICIDADES.find((x) => x.clave === p)?.meses ?? 1;

/** Suma meses a una fecha; si el mes de destino no tiene ese día, usa el último (31/01 + 1 → 28/02) */
export function sumarMeses(fecha: string, meses: number) {
  const [a, m, d] = fecha.slice(0, 10).split('-').map(Number);
  const ultimo = new Date(Date.UTC(a, m - 1 + meses + 1, 0)).getUTCDate();
  return new Date(Date.UTC(a, m - 1 + meses, Math.min(d, ultimo))).toISOString().slice(0, 10);
}

/** Lo que supone un servicio cada mes (para la cuota recurrente mensual) */
export const importeMensual = (importe: number, periodicidad: string) => redondear(importe / mesesPeriodicidad(periodicidad));

export const servicioSchema = z.object({
  cliente_id: z.string().uuid('Elige un cliente'),
  proyecto_id: z.string().uuid().optional().nullable().or(z.literal('')).transform((v) => v || null),
  tipo: z.enum(TIPOS_SERVICIO.map((t) => t.clave) as [TipoServicio, ...TipoServicio[]]).default('hosting'),
  nombre: z.string().trim().min(1, 'Escribe qué servicio es'),
  detalle: texto,
  proveedor: texto,
  precio: numero.min(0),
  coste: numero.min(0).default(0),
  periodicidad: z.enum(PERIODICIDADES.map((p) => p.clave) as [Periodicidad, ...Periodicidad[]]).default('mensual'),
  iva_pct: numero.min(0).max(100).default(0),
  fecha_inicio: z.string().min(1, 'Pon la fecha de alta'),
  proxima_renovacion: z.string().min(1, 'Pon la fecha de la próxima renovación'),
  renovacion_auto: z.coerce.boolean().default(true),
  notas: texto,
});
export type ServicioInput = z.infer<typeof servicioSchema>;

/** Facturar las renovaciones que vencen hasta una fecha: una factura por cliente */
export const facturarRenovacionesSchema = z.object({
  hasta: z.string().min(1),
  fecha: z.string().min(1),
  servicios: z.array(z.string().uuid()).min(1, 'Elige al menos un servicio'),
  borrador: z.boolean().optional(),
});
export type FacturarRenovacionesInput = z.infer<typeof facturarRenovacionesSchema>;

// ───────────── Empleados ─────────────

export const empleadoSchema = z.object({
  nombre: z.string().trim().min(1, 'Escribe el nombre'),
  apellidos: texto,
  dni: texto,
  nss: texto,
  puesto: texto,
  telefono: texto,
  email: texto,
  iban: texto,
  fecha_alta: fecha,
  fecha_baja: fecha,
  activo: z.coerce.boolean().default(true),
  salario_bruto_anual: numero.min(0),
  pagas: z.coerce.number().refine((n) => n === 12 || n === 14).default(14),
  irpf_pct: numero.min(0).max(100),
  coste_hora: z.coerce.number().min(0).optional().nullable(),
  proyecto_id: z.string().uuid().optional().nullable().or(z.literal('')).transform((v) => v || null),
  notas: texto,
});
export type EmpleadoInput = z.infer<typeof empleadoSchema>;

export const PUESTOS = [
  'CEO',
  'Director/a comercial',
  'Comercial',
  'Director/a de operaciones',
  'Marketing',
  'Soporte técnico',
  'Recursos humanos',
  'Desarrollador/a full stack',
  'Desarrollador/a frontend',
  'Desarrollador/a backend',
  'Diseñador/a UX/UI',
  'Especialista en IA',
  'Especialista SEO',
  'Jefe/a de proyecto',
  'Administración',
];

// ───────────── Nóminas ─────────────

export const generarNominasSchema = z.object({
  periodo: z.string().regex(/^\d{4}-\d{2}/, 'Elige el mes'),
});

export interface CalculoNomina {
  bruto: number;
  ss_trabajador: number;
  irpf: number;
  neto: number;
  ss_empresa: number;
  coste_empresa: number;
}

/**
 * Estimación sencilla de nómina. La nómina oficial la calcula la gestoría;
 * esto sirve para saber cuánto pagar y cuánto cuesta cada persona.
 * Con 14 pagas, junio y diciembre llevan paga extra. La cotización se hace
 * sobre el salario anual / 12 (pagas extra prorrateadas).
 */
export function calcularNomina(
  salario_bruto_anual: number,
  pagas: number,
  irpf_pct: number,
  periodo: string,
  ss_trabajador_pct: number,
  ss_empresa_pct: number,
): CalculoNomina {
  const mes = Number(periodo.slice(5, 7));
  const mensual = salario_bruto_anual / pagas;
  const extra = pagas === 14 && (mes === 6 || mes === 12);
  const bruto = redondear(extra ? mensual * 2 : mensual);
  const baseCotizacion = salario_bruto_anual / 12;
  const ss_trabajador = redondear((baseCotizacion * ss_trabajador_pct) / 100);
  const irpf = redondear((bruto * irpf_pct) / 100);
  const ss_empresa = redondear((baseCotizacion * ss_empresa_pct) / 100);
  return {
    bruto,
    ss_trabajador,
    irpf,
    neto: redondear(bruto - ss_trabajador - irpf),
    ss_empresa,
    coste_empresa: redondear(bruto + ss_empresa),
  };
}

// ───────────── Empresa ─────────────

export const empresaSchema = z.object({
  nombre: z.string().trim().min(1),
  cif: texto,
  direccion: texto,
  cp: texto,
  ciudad: texto,
  provincia: texto,
  email: texto,
  telefono: texto,
  iban: texto,
  serie_factura: z.string().trim().max(5).default(''),
  numeracion: z.enum(['anual', 'continua']).default('anual'),
  proximo_numero: z.coerce.number().int().min(1).optional(),
  forma_pago: z.string().trim().min(1).default('Transferencia bancaria'),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#1f6feb'),
  logo: z
    .string()
    .max(1_500_000, 'El logo es demasiado grande')
    .optional()
    .nullable()
    .transform((v) => v || null),
  dias_vencimiento: z.coerce.number().int().min(0),
  iva_pct: numero.min(0).max(100),
  ss_trabajador_pct: numero.min(0).max(100),
  ss_empresa_pct: numero.min(0).max(100),
  pie_factura: texto,
  validez_presupuesto_dias: z.coerce.number().int().min(1).max(365).default(30),
  condiciones_presupuesto: texto,
  accion_principal: z.enum(['presupuesto', 'facturar_mes']).default('presupuesto'),
});
export type EmpresaInput = z.infer<typeof empresaSchema>;

/** Cómo quedará el número de factura: F2026-0001 o 29 */
export function ejemploNumero(serie: string, numeracion: 'anual' | 'continua', n: number, anio = new Date().getFullYear()) {
  return numeracion === 'continua' ? `${serie}${n}` : `${serie}${anio}-${String(n).padStart(4, '0')}`;
}

// ───────────── Usuarios, roles y permisos ─────────────

/** Módulos de la app a los que se puede dar permiso */
export const PERMISOS = [
  { clave: 'inicio', nombre: 'Inicio', descripcion: 'Resumen con lo pendiente y cifras del año' },
  { clave: 'facturas', nombre: 'Facturas', descripcion: 'Ver, crear y emitir facturas y prefacturas' },
  { clave: 'clientes', nombre: 'Clientes', descripcion: 'Datos y condiciones de pago de los clientes' },
  { clave: 'proyectos', nombre: 'Proyectos', descripcion: 'Proyectos, hitos, horas y prefacturas' },
  { clave: 'crm', nombre: 'CRM', descripcion: 'Oportunidades de venta y su seguimiento' },
  { clave: 'agenda', nombre: 'Agenda', descripcion: 'Calendario de reuniones, llamadas, tareas y entregas' },
  { clave: 'presupuestos', nombre: 'Presupuestos', descripcion: 'Preparar, enviar a firmar y aceptar presupuestos' },
  { clave: 'contratos', nombre: 'Contratos', descripcion: 'Contratos, sus plantillas y la firma electrónica' },
  { clave: 'servicios', nombre: 'Servicios', descripcion: 'Hosting, dominios, mantenimientos y sus renovaciones' },
  { clave: 'empleados', nombre: 'Equipo', descripcion: 'Fichas y sueldos del equipo' },
  { clave: 'nominas', nombre: 'Nóminas', descripcion: 'Preparar y marcar nóminas como pagadas' },
  { clave: 'cobros', nombre: 'Cobros', descripcion: 'Seguimiento de cobros y recordatorios' },
  { clave: 'gastos', nombre: 'Gastos', descripcion: 'Gastos de material, suscripciones y horas, y su reparto entre clientes' },
  { clave: 'gestoria', nombre: 'Gestoría', descripcion: 'Informes para la gestoría' },
  { clave: 'empresa', nombre: 'Mi empresa', descripcion: 'Datos fiscales, logo y numeración' },
] as const;
export type Permiso = (typeof PERMISOS)[number]['clave'];
export const TODOS_LOS_PERMISOS = PERMISOS.map((p) => p.clave) as Permiso[];

export type TipoRol = 'admin' | 'oficina' | 'trabajador';

/** Permiso que exige cada prefijo de la API (/api/<prefijo>/...). Lo que no está aquí es solo para administradores. */
const PERMISO_DE_PREFIJO: Record<string, Permiso | 'usuarios'> = {
  inicio: 'inicio',
  facturas: 'facturas',
  clientes: 'clientes',
  proyectos: 'proyectos',
  hitos: 'proyectos',
  presupuestos: 'presupuestos',
  oportunidades: 'crm',
  agenda: 'agenda',
  catalogo: 'presupuestos',
  contratos: 'contratos',
  'plantillas-contrato': 'contratos',
  servicios: 'servicios',
  empleados: 'empleados',
  nominas: 'nominas',
  cobros: 'cobros',
  gastos: 'gastos',
  cuestionarios: 'clientes',
  telegram: 'cobros',
  gestoria: 'gestoria',
  empresa: 'empresa',
  usuarios: 'usuarios',
  roles: 'usuarios',
  avisos: 'usuarios',
};

/**
 * Consultas que también necesitan otros módulos para funcionar (p. ej. al hacer
 * una factura hay que elegir cliente y proyecto). Solo lectura (GET).
 */
const LECTURA_TAMBIEN: Partial<Record<Permiso, Permiso[]>> = {
  clientes: ['facturas', 'proyectos', 'presupuestos', 'servicios', 'cobros', 'contratos', 'crm', 'agenda', 'gastos'],
  proyectos: ['facturas', 'clientes', 'empleados', 'presupuestos', 'servicios', 'contratos', 'crm', 'agenda'],
  empleados: ['proyectos', 'crm', 'agenda'],
  crm: ['agenda', 'presupuestos'],
  presupuestos: ['clientes', 'proyectos', 'contratos'],
  servicios: ['inicio', 'clientes', 'contratos'],
  facturas: ['cobros'],
};

/**
 * ¿Puede un usuario con estos permisos hacer esta petición? `ruta` sin /api,
 * p. ej. '/facturas/123'. GET /empresa lo puede ver cualquiera de la oficina
 * (sale en las facturas y en las nóminas).
 */
export function puedeAcceder(metodo: string, ruta: string, permisos: readonly string[]) {
  const prefijo = ruta.replace(/^\/+/, '').split(/[/?]/)[0];
  const necesario = PERMISO_DE_PREFIJO[prefijo];
  if (!necesario) return false;
  if (permisos.includes(necesario)) return true;
  if (metodo === 'GET') {
    if (necesario === 'empresa') return true;
    const tambien = LECTURA_TAMBIEN[necesario as Permiso] ?? [];
    return tambien.some((p) => permisos.includes(p));
  }
  return false;
}

export const rolSchema = z.object({
  nombre: z.string().trim().min(1, 'Ponle un nombre al rol').max(40),
  permisos: z.array(z.enum(TODOS_LOS_PERMISOS as [Permiso, ...Permiso[]])),
});
export type RolInput = z.infer<typeof rolSchema>;

export const usuarioCrearSchema = z.object({
  email: z.string().trim().toLowerCase().email('Escribe un email válido'),
  password: z.string().min(8, 'La contraseña tiene que tener al menos 8 caracteres'),
  rol_id: z.string().uuid('Elige un rol'),
  empleado_id: z.string().uuid().nullable().optional().transform((v) => v || null),
  permisos: z.array(z.enum(TODOS_LOS_PERMISOS as [Permiso, ...Permiso[]])).nullable().optional().transform((v) => v ?? null),
});
export type UsuarioCrearInput = z.infer<typeof usuarioCrearSchema>;

export const usuarioEditarSchema = usuarioCrearSchema.omit({ email: true, password: true });
export type UsuarioEditarInput = z.infer<typeof usuarioEditarSchema>;

export const contrasenaSchema = z.object({ password: z.string().min(8, 'La contraseña tiene que tener al menos 8 caracteres') });

// ───────── Correo de factura: el mismo texto desde la app y desde Telegram ─────────

const eurosCorreo = (n: number) =>
  new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', useGrouping: 'always' } as Intl.NumberFormatOptions).format(n);
const fechaCorreo = (f: string) =>
  new Date(`${f.slice(0, 10)}T12:00:00Z`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** «Stella Group Soluciones Digitales, S.L.» → «El equipo de Stella Group / Soluciones Digitales / Tel. …» */
export function firmaCorreo(empresa: { nombre?: string | null; telefono?: string | null } | null | undefined) {
  const palabras = (empresa?.nombre ?? '').replace(/,?\s*(S\.?L\.?U?\.?|S\.?A\.?U?\.?)$/i, '').split(' ');
  // Las dos primeras palabras suelen ser la marca y el resto la actividad, como en el logo
  const nombre = palabras.length > 3 ? `${palabras.slice(0, 2).join(' ')}\n${palabras.slice(2).join(' ')}` : palabras.join(' ');
  return [`El equipo de ${nombre}`, empresa?.telefono ? `Tel. ${empresa.telefono}` : ''].filter(Boolean).join('\n');
}

/** Texto del correo con el que se manda una factura o prefactura (f como lo devuelve GET /facturas/:id) */
export function mensajeFactura(f: any) {
  const saludo = `Hola${f.cliente?.contacto ? `, ${f.cliente.contacto}:` : ','}`;
  const mes = f.periodo ? ` de ${nombreMes(f.periodo).replace(' ', ' de ')}` : '';
  const proyecto = f.proyecto ? ` del proyecto ${f.proyecto.nombre}` : '';
  const intro = f.numero
    ? f.rectificada
      ? `Te adjuntamos la factura rectificativa ${f.numero}, que corrige la factura ${f.rectificada.numero}${f.motivo_rectificacion ? ` (${f.motivo_rectificacion.toLowerCase()})` : ''}.`
      : `Te adjuntamos la factura ${f.numero}, correspondiente a los servicios${mes}${proyecto}.`
    : `Te adjuntamos la prefactura${mes}${proyecto} para que le eches un vistazo antes de emitirla. Si está todo bien, dínoslo y la emitimos.`;
  const ayuda = f.numero
    ? 'Si necesitas alguna aclaración o documentación adicional para tramitarla, escríbenos por aquí y lo revisamos.'
    : 'Si hay que ajustar algo o necesitas alguna documentación adicional, escríbenos por aquí y lo revisamos.';
  return [saludo, intro, ayuda, `Gracias y un saludo,\n\n${firmaCorreo(f.empresa)}`].join('\n\n');
}

export function asuntoFactura(f: any) {
  const doc = f.rectifica_id ? `Factura rectificativa ${f.numero}` : f.numero ? `Factura ${f.numero}` : 'Prefactura';
  const extra = f.numero && f.vencimiento ? `vence el ${fechaCorreo(f.vencimiento)}` : f.proyecto?.nombre;
  return [doc, eurosCorreo(Number(f.total)), extra].filter(Boolean).join(' · ');
}

// ───────────── Gastos y su reparto entre clientes ─────────────

export const CATEGORIAS_GASTO = [
  { valor: 'material', texto: 'Material' },
  { valor: 'suscripcion', texto: 'Suscripción' },
  { valor: 'horas', texto: 'Horas de trabajo' },
  { valor: 'otro', texto: 'Otro' },
] as const;
export type CategoriaGasto = (typeof CATEGORIAS_GASTO)[number]['valor'];
export const nombreCategoriaGasto = (c: string) => CATEGORIAS_GASTO.find((x) => x.valor === c)?.texto ?? c;

const vacioANull = (v: unknown) => (typeof v === 'string' && !v.trim() ? null : v);

export const gastoSchema = z
  .object({
    fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pon la fecha'),
    concepto: z.string().trim().min(1, 'Escribe el concepto').max(160),
    categoria: z.enum(['material', 'suscripcion', 'horas', 'otro']).default('material'),
    proveedor: z.preprocess(vacioANull, z.string().trim().max(120).nullable()).default(null),
    importe: z.coerce.number().positive('El importe tiene que ser mayor que cero').max(9_999_999),
    nota: z.preprocess(vacioANull, z.string().trim().max(500).nullable()).default(null),
    /** Vacío: gasto general, sin cliente. Si hay clientes, los porcentajes suman 100. */
    reparto: z
      .array(z.object({ cliente_id: z.string().uuid('Elige el cliente'), porcentaje: z.coerce.number().positive('Pon un porcentaje mayor que cero').max(100) }))
      .max(100)
      .default([]),
  })
  .superRefine((g, ctx) => {
    const ids = g.reparto.map((r) => r.cliente_id);
    if (new Set(ids).size !== ids.length) ctx.addIssue({ code: 'custom', path: ['reparto'], message: 'Hay un cliente repetido en el reparto' });
    const suma = g.reparto.reduce((t, r) => t + r.porcentaje, 0);
    if (g.reparto.length && Math.abs(suma - 100) > 0.01)
      ctx.addIssue({ code: 'custom', path: ['reparto'], message: `Los porcentajes suman ${Math.round(suma * 100) / 100} % y tienen que sumar 100 %` });
  });
export type GastoInput = z.infer<typeof gastoSchema>;

/** Reparte el 100 % a partes iguales entre n clientes (el último ajusta el redondeo) */
export function aPartesIguales(n: number): number[] {
  if (n <= 0) return [];
  const parte = Math.floor((100 / n) * 100) / 100;
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? Math.round((100 - parte * (n - 1)) * 100) / 100 : parte));
}

/** Lo que le toca a cada cliente de un gasto, en euros (el último ajusta el redondeo) */
export function importesReparto(importe: number, reparto: { cliente_id: string; porcentaje: number }[]) {
  let resto = Math.round(importe * 100);
  return reparto.map((r, i) => {
    const centimos = i === reparto.length - 1 ? resto : Math.round((importe * 100 * Number(r.porcentaje)) / 100);
    resto -= centimos;
    return { ...r, importe: centimos / 100 };
  });
}

// ─── Cuestionarios para clientes ─────────────────────────────────────────────
// Un formulario web pregunta a pregunta que el cliente rellena con un enlace personal.
// Cada pregunta puede ofrecer opciones para tocar y, además, un texto libre.

export type BloqueCuestionario = { id: string; titulo: string; emoji: string; descripcion: string };
export type PreguntaCuestionario = {
  id: string;
  bloque: string;
  texto: string;
  /** Opciones para tocar; si no hay, la respuesta es solo texto */
  opciones?: string[];
  /** Se pueden marcar varias opciones */
  multiple?: boolean;
  /** Pista del cuadro de texto */
  pista?: string;
};
export type ContenidoCuestionario = { intro: string; bloques: BloqueCuestionario[]; preguntas: PreguntaCuestionario[] };
export type RespuestaCuestionario = { opciones?: string[]; texto?: string };

export const PLANTILLAS_CUESTIONARIO: Record<string, { nombre: string; titulo: string; contenido: ContenidoCuestionario }> = {
  'diagnostico-clinica': {
    nombre: 'Diagnóstico de clínica',
    titulo: 'Diseñemos juntas vuestra clínica',
    contenido: {
      intro:
        'Antes de hablar de la web, queremos entender qué empresa queréis construir. Son unas preguntas cortas, una a una: tocad la opción que más encaje o escribid con vuestras palabras. Todo se guarda solo, así que podéis parar y seguir cuando queráis.',
      bloques: [
        { id: 'vision', titulo: 'Visión empresarial', emoji: '🔭', descripcion: 'Hacia dónde queréis llevar la clínica' },
        { id: 'inversion', titulo: 'Inversión y rentabilidad', emoji: '💶', descripcion: 'Los números que sostienen el proyecto' },
        { id: 'marca', titulo: 'Marca y posicionamiento', emoji: '✨', descripcion: 'Por qué os van a elegir a vosotras' },
        { id: 'captacion', titulo: 'Captación y crecimiento', emoji: '🚀', descripcion: 'Cómo van a llegar los pacientes' },
        { id: 'gestion', titulo: 'Gestión y operaciones', emoji: '⚙️', descripcion: 'Cómo va a funcionar el día a día' },
      ],
      preguntas: [
        { id: 'v1', bloque: 'vision', texto: '¿Cómo os imagináis la clínica dentro de tres años?', opciones: ['Un centro pequeño y acogedor, con 2 o 3 profesionales', 'Un equipo de 5 a 8 psicólogos con varias especialidades', 'Una clínica de referencia en la ciudad', 'Varios centros o una marca reconocida', 'Una clínica que funcione sin depender de nosotras'], multiple: true },
        { id: 'v2', bloque: 'vision', texto: '¿Queréis tener una clínica que os permita vivir bien o construir una empresa con capacidad de expansión?', opciones: ['Una clínica que nos permita vivir bien', 'Una empresa con capacidad de expansión', 'Aún no lo tenemos claro'] },
        { id: 'v3', bloque: 'vision', texto: '¿Cuántos profesionales os gustaría tener al finalizar el primer año?', opciones: ['Solo nosotras', '2 o 3', 'De 4 a 6', 'Más de 6'] },
        { id: 'v4', bloque: 'vision', texto: '¿Queréis seguir pasando consulta o evolucionar hacia un rol de dirección?', opciones: ['Seguir pasando consulta', 'Combinar consulta y dirección', 'Evolucionar hacia la dirección'] },
        { id: 'v5', bloque: 'vision', texto: '¿Os planteáis abrir más centros en el futuro?', opciones: ['Sí, a corto plazo', 'Sí, más adelante', 'No por ahora', 'No lo sabemos todavía'] },
        { id: 'v6', bloque: 'vision', texto: '¿Qué papel tendrá cada una de vosotras dentro de la empresa?', opciones: ['Las dos en consulta y repartiendo la gestión', 'Una dirige y la otra se centra en la parte clínica', 'Cada una lleva un área: clínica, equipo, números, comunicación', 'Aún no lo hemos hablado'] },

        { id: 'i1', bloque: 'inversion', texto: '¿Qué capital habéis reservado para poner en marcha el negocio?', opciones: ['Menos de 10.000 €', 'De 10.000 a 30.000 €', 'De 30.000 a 60.000 €', 'Más de 60.000 €', 'Prefiero no decirlo'] },
        { id: 'i2', bloque: 'inversion', texto: '¿Habéis calculado cuánto os costará mantener la clínica cada mes?', opciones: ['Sí, lo tenemos calculado', 'Tenemos una idea aproximada', 'Todavía no'], pista: 'Si lo sabéis, poned la cifra aproximada' },
        { id: 'i3', bloque: 'inversion', texto: '¿Cuánto necesitáis facturar para que el negocio sea rentable?', opciones: ['Menos de 5.000 € al mes', 'Entre 5.000 y 10.000 € al mes', 'Entre 10.000 y 20.000 € al mes', 'Más de 20.000 € al mes', 'No lo hemos calculado'] },
        { id: 'i4', bloque: 'inversion', texto: '¿Cuántos meses podéis asumir pérdidas durante el lanzamiento?', opciones: ['Ninguno', 'De 1 a 3 meses', 'De 3 a 6 meses', 'De 6 a 12 meses', 'Más de un año'] },
        { id: 'i5', bloque: 'inversion', texto: '¿Qué remuneración esperáis obtener como propietarias?', opciones: ['Menos de 1.500 € al mes cada una', 'Entre 1.500 y 2.500 € al mes', 'Entre 2.500 y 4.000 € al mes', 'Más de 4.000 € al mes', 'El primer año no contamos con cobrar'] },
        { id: 'i6', bloque: 'inversion', texto: '¿Habéis definido cómo vais a remunerar a los psicólogos que se incorporen?', opciones: ['Porcentaje por sesión', 'Sueldo fijo', 'Fijo más variable', 'Aún no lo hemos definido'] },
        { id: 'i7', bloque: 'inversion', texto: '¿Tenéis previsto reinvertir los beneficios durante el primer año?', opciones: ['Sí, todo', 'Una parte', 'No', 'Depende de cómo vaya'] },

        { id: 'm1', bloque: 'marca', texto: '¿Por qué debería elegir un paciente vuestra clínica frente a otras?', opciones: ['Trato cercano y humano', 'Especialización en problemas concretos', 'Profesionales con mucha experiencia', 'Cita rápida, sin listas de espera', 'Instalaciones y ambiente cuidados', 'Terapia online y horarios flexibles', 'Precio'], multiple: true },
        { id: 'm2', bloque: 'marca', texto: '¿Queréis posicionaros como una clínica generalista o especializada?', opciones: ['Generalista', 'Especializada', 'Generalista con alguna especialidad estrella'], pista: 'Si es especializada, ¿en qué?' },
        { id: 'm3', bloque: 'marca', texto: '¿Queréis competir por precio, especialización, prestigio o experiencia?', opciones: ['Precio', 'Especialización', 'Prestigio', 'Experiencia del paciente'], multiple: true },
        { id: 'm4', bloque: 'marca', texto: '¿Qué perfil de paciente queréis atraer?', opciones: ['Niños y adolescentes', 'Jóvenes y universitarios', 'Adultos', 'Parejas y familias', 'Personas mayores', 'Empresas y sus empleados'], multiple: true },
        { id: 'm5', bloque: 'marca', texto: '¿Queréis que la clínica dependa de la reputación de Paola o que tenga una identidad independiente?', opciones: ['Ligada a la reputación de Paola', 'Con identidad propia', 'Un equilibrio entre las dos'] },
        { id: 'm6', bloque: 'marca', texto: '¿Qué clínicas consideráis referentes?', opciones: ['Sí, hay clínicas que nos inspiran', 'Nos fijamos en alguna, pero sin un modelo claro', 'No tenemos referentes'], pista: 'Nombres o webs, y qué os gusta de ellas' },

        { id: 'c1', bloque: 'captacion', texto: '¿De dónde proceden actualmente vuestros pacientes?', opciones: ['Boca a boca', 'Redes sociales', 'Google', 'Doctoralia u otros directorios', 'Derivaciones de otros profesionales', 'Mutuas o empresas'], multiple: true },
        { id: 'c2', bloque: 'captacion', texto: '¿Cuántos pacientes nuevos recibís cada mes?', opciones: ['Menos de 5', 'De 5 a 10', 'De 10 a 20', 'Más de 20'] },
        { id: 'c3', bloque: 'captacion', texto: '¿Cuántos pacientes adicionales podéis atender?', opciones: ['Ninguno, vamos llenas', 'Hasta 5 más', 'De 5 a 15 más', 'Más de 15'] },
        { id: 'c4', bloque: 'captacion', texto: '¿Cuánto estaríais dispuestas a invertir para conseguir un nuevo paciente?', opciones: ['Menos de 20 €', 'De 20 a 50 €', 'De 50 a 100 €', 'Más de 100 €', 'No lo sabemos'] },
        { id: 'c5', bloque: 'captacion', texto: '¿Quién atenderá las solicitudes mientras estáis pasando consulta?', opciones: ['Nosotras, entre sesiones', 'Una recepcionista', 'Un servicio externo', 'Querríamos automatizarlo', 'No lo hemos pensado'] },
        { id: 'c6', bloque: 'captacion', texto: '¿Cómo vais a conseguir pacientes para los nuevos psicólogos?', opciones: ['Derivando pacientes de nuestra propia agenda', 'Redes sociales y web', 'Google y anuncios', 'Directorios como Doctoralia o Top Doctors', 'Acuerdos con empresas y centros', 'Que cada psicólogo traiga los suyos', 'Aún no lo sabemos'], multiple: true },
        { id: 'c7', bloque: 'captacion', texto: '¿Qué estrategia tenéis para establecer acuerdos con empresas, universidades y otros profesionales sanitarios?', opciones: ['Ya tenemos acuerdos en marcha', 'Tenemos contactos, pero nada cerrado', 'Queremos hacerlo, pero no sabemos cómo empezar', 'No es una prioridad ahora'] },

        { id: 'g1', bloque: 'gestion', texto: '¿Quién se encargará de la administración?', opciones: ['Nosotras', 'Una persona contratada', 'Una gestoría externa', 'Aún sin decidir'] },
        { id: 'g2', bloque: 'gestion', texto: '¿Quién controlará la rentabilidad de cada profesional?', opciones: ['Nosotras', 'La persona de administración', 'Un programa de gestión', 'Nadie todavía'] },
        { id: 'g3', bloque: 'gestion', texto: '¿Cómo gestionaréis las cancelaciones, los pagos y la ocupación de agendas?', opciones: ['Lo haremos nosotras a mano', 'Con una persona en recepción', 'Con un programa de gestión y citas online', 'Aún no lo hemos pensado'] },
        { id: 'g4', bloque: 'gestion', texto: '¿Cómo seleccionaréis y formaréis a los nuevos psicólogos?', opciones: ['Entrevistas y periodo de prueba', 'Por recomendación de nuestra red', 'Con un plan de formación interno', 'Supervisión de casos al empezar', 'Aún no lo tenemos definido'], multiple: true },
        { id: 'g5', bloque: 'gestion', texto: '¿Cómo garantizaréis una experiencia homogénea entre profesionales, respetando su criterio clínico?', opciones: ['Protocolos comunes de primera visita y seguimiento', 'Reuniones de equipo y supervisión de casos', 'Mismo trato en recepción y comunicación', 'Encuestas de satisfacción a pacientes', 'Lo dejamos al criterio de cada profesional'], multiple: true },
        { id: 'g6', bloque: 'gestion', texto: '¿Qué decisiones queréis seguir tomando personalmente y cuáles preferís delegar?', opciones: ['Queremos decidirlo casi todo nosotras', 'Delegaríamos la administración y los cobros', 'Delegaríamos el marketing y la captación', 'Delegaríamos la selección del equipo', 'Delegaríamos la organización de agendas'], multiple: true },
      ],
    },
  },
};

export const nuevoCuestionarioSchema = z.object({
  cliente_id: z.string().uuid('Elige el cliente'),
  plantilla: z.string().refine((p) => p in PLANTILLAS_CUESTIONARIO, 'Esa plantilla no existe'),
});
export type NuevoCuestionarioInput = z.infer<typeof nuevoCuestionarioSchema>;

const respuestaCuestionarioSchema = z.object({
  opciones: z.array(z.string().max(200)).max(20).optional(),
  texto: z.string().max(5000).optional(),
});
export const responderCuestionarioSchema = z.object({
  respuestas: z.record(z.string().max(40), respuestaCuestionarioSchema).refine((r) => Object.keys(r).length <= 200, 'Demasiadas respuestas'),
  terminar: z.boolean().optional(),
});
export type ResponderCuestionarioInput = z.infer<typeof responderCuestionarioSchema>;

/** Si una respuesta tiene algo: alguna opción marcada o texto escrito */
export const respondida = (r?: RespuestaCuestionario | null) => !!r && ((r.opciones?.length ?? 0) > 0 || !!r.texto?.trim());
