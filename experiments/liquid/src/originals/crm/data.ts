// CRM con pulso · los datos de Cenit Solar: una empresa regiomontana que instala sistemas
// fotovoltaicos para negocios. Tratos en pesos sin IVA (el IVA se desglosa al abrir uno), sistemas
// en kWp, fechas y horas de es-MX (24 h). Empresas y personas inventadas, con montos creíbles
// (entre $17,000 y $21,000 por kWp instalado).

export const DIA = 86_400_000

// ── Etapas del pipeline ──

export type Etapa = 'prospecto' | 'contactado' | 'propuesta' | 'negociacion' | 'ganado'

export type EtapaInfo = {
  id: Etapa
  nombre: string
  /** Probabilidad de cierre, para el pipeline ponderado. */
  prob: number
  /** Color plano del punto de la etapa (claro, oscuro). */
  color: string
}

export const ETAPAS: readonly EtapaInfo[] = [
  { id: 'prospecto', nombre: 'Prospecto', prob: 0.1, color: '#8a93a8' },
  { id: 'contactado', nombre: 'Contactado', prob: 0.25, color: '#22b8e6' },
  { id: 'propuesta', nombre: 'Propuesta', prob: 0.5, color: '#3d7bff' },
  { id: 'negociacion', nombre: 'Negociación', prob: 0.75, color: '#9b7bff' },
  { id: 'ganado', nombre: 'Ganado', prob: 1, color: '#c99a2e' },
]

export const ETAPA = Object.fromEntries(ETAPAS.map((e) => [e.id, e])) as Record<Etapa, EtapaInfo>

export const indiceDe = (e: Etapa) => ETAPAS.findIndex((x) => x.id === e)

/** La etapa que sigue (null en Ganado). */
export const siguienteEtapa = (e: Etapa): Etapa | null => ETAPAS[indiceDe(e) + 1]?.id ?? null

// ── El equipo de ventas ──

export type VendedorId = 'av' | 'hg' | 'st' | 'ec'
export type Vendedor = { id: VendedorId; nombre: string; puesto: string; color: string }

export const VENDEDORES: Record<VendedorId, Vendedor> = {
  av: { id: 'av', nombre: 'Andrea Villalobos', puesto: 'Gerente comercial', color: '#2f6bff' },
  hg: { id: 'hg', nombre: 'Héctor Garza', puesto: 'Ejecutivo de cuenta', color: '#0f8f86' },
  st: { id: 'st', nombre: 'Sofía Treviño', puesto: 'Ejecutiva de cuenta', color: '#c26a12' },
  ec: { id: 'ec', nombre: 'Emilio Cantú', puesto: 'Ejecutivo de cuenta', color: '#7a4fe0' },
}

/** Quien usa el CRM en la demo. */
export const YO: VendedorId = 'av'

// ── Tratos ──

export type Etiqueta = 'Formulario web' | 'Referido' | 'Expo Energía' | 'Financiamiento' | 'Licitación' | 'Urgente' | 'Tarifa GDMTH' | 'Tarifa PDBT'

export type Accion = 'llamada' | 'reunion' | 'correo' | 'visita'
export const ACCIONES: Record<Accion, string> = { llamada: 'Llamada', reunion: 'Reunión', correo: 'Correo', visita: 'Visita técnica' }

export type TipoEvento = 'alta' | 'llamada' | 'correo' | 'reunion' | 'visita' | 'propuesta' | 'etapa' | 'ganado' | 'perdido' | 'nota' | 'agenda'

export type Evento = { id: string; cuando: number; tipo: TipoEvento; texto: string; quien: VendedorId | null }

export type Contacto = { nombre: string; puesto: string; telefono: string; correo: string }

export type Trato = {
  id: string
  empresa: string
  giro: string
  ciudad: string
  contacto: Contacto
  /** Tamaño del sistema, en kWp. */
  kwp: number
  /** Monto sin IVA. */
  monto: number
  etapa: Etapa
  /** Cuándo entró a su etapa (ms). */
  desde: number
  vendedor: VendedorId
  fuente: Fuente
  etiquetas: Etiqueta[]
  siguiente: { accion: Accion; cuando: string } | null
  recordatorio: boolean
  /** Cuándo se envió la última propuesta. */
  propuesta: number | null
  /** Cuándo se ganó (confirmado). Un trato que se soltó en Ganado espera su giro con `null`. */
  ganado: number | null
  perdido: { cuando: number; motivo: string } | null
  historial: Evento[]
  /** Un prospecto que llegó pero aún no entra al tablero (su aviso está en camino). */
  llegando?: boolean
  /** El prospecto más reciente: lleva la insignia «Nuevo» hasta que se abre o se mueve. */
  nuevo?: boolean
}

export type Fuente = 'web' | 'referido' | 'expo' | 'llamada'

const FUENTES: Record<Fuente, string> = {
  web: 'Llenó el formulario de cotización del sitio.',
  referido: 'Llegó recomendado por un cliente.',
  expo: 'Dejó sus datos en el stand de la Expo Energía Monterrey.',
  llamada: 'Llamó a la línea de ventas.',
}

/** Metas y cifras del trimestre que no están en el tablero (para la tasa de cierre). */
export const META_MES = 4_000_000
export const TRIMESTRE = { ganados: 7, perdidos: 13 }

export const MOTIVOS = ['Precio', 'Eligió a la competencia', 'Sin presupuesto', 'Dejó de responder'] as const

// ── Fechas (es-MX, 24 h) ──

const pad = (n: number) => String(n).padStart(2, '0')

/** 2026-12-10T09:00, la forma de UI SDK (hora local). */
export const isoLocal = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`

/** De la forma de UI SDK a una fecha local. */
export function fechaDe(iso: string) {
  const [f, h = '00:00'] = iso.split('T')
  const [y, m, d] = f.split('-').map(Number)
  const [hh, mm] = h.split(':').map(Number)
  return new Date(y, m - 1, d, hh, mm)
}

/** Un día a partir de hoy (negativo: atrás) a una hora «HH:MM». */
export function enDias(ahora: number, dias: number, hhmm: string) {
  const d = new Date(ahora)
  d.setDate(d.getDate() + dias)
  const [h, m] = hhmm.split(':').map(Number)
  d.setHours(h, m, 0, 0)
  return d
}

const horas = new Intl.DateTimeFormat('es-MX', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const semanaCorta = new Intl.DateTimeFormat('es-MX', { weekday: 'short', day: 'numeric' })
const diaMes = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' })
const largo = new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })
const mes = new Intl.DateTimeFormat('es-MX', { month: 'long' })

export const hora = (ms: number) => horas.format(ms)
export const nombreMes = (ms: number) => mes.format(ms)

/** Medianoche del día de `ms`. */
export const inicioDia = (ms: number) => {
  const d = new Date(ms)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

/** Cuántos días de calendario van de `a` a `b` (b después: positivo). */
export const diasEntre = (a: number, b: number) => Math.round((inicioDia(b) - inicioDia(a)) / DIA)

/** «Hoy», «Ayer», «Mañana» o «vie 12». */
export function diaCorto(ms: number, ahora: number) {
  const n = diasEntre(ahora, ms)
  if (n === 0) return 'Hoy'
  if (n === -1) return 'Ayer'
  if (n === 1) return 'Mañana'
  return semanaCorta.format(ms)
}

/** «Hoy 16:30», «Mañana 09:00», «vie 12 · 10:00». */
export const cuandoCorto = (ms: number, ahora: number) => {
  const d = diaCorto(ms, ahora)
  return `${d}${d.length > 6 ? ' ·' : ''} ${hora(ms)}`
}

/** «Hoy · 10:32», «Ayer · 16:20», «3 dic · 12:40». */
export function cuandoEvento(ms: number, ahora: number) {
  const n = diasEntre(ms, ahora)
  const d = n === 0 ? 'Hoy' : n === 1 ? 'Ayer' : diaMes.format(ms)
  return `${d} · ${hora(ms)}`
}

/** «Hoy», «Ayer» o «lunes 7 de diciembre», con mayúscula. */
export function diaLargo(ms: number, ahora: number) {
  const n = diasEntre(ms, ahora)
  if (n === 0) return 'Hoy'
  if (n === 1) return 'Ayer'
  const t = largo.format(ms).replace(',', '')
  return t[0].toUpperCase() + t.slice(1)
}

export const fechaCorta = (ms: number) => diaMes.format(ms)

/** Días completos en la etapa. */
export const diasEnEtapa = (t: Trato, ahora: number) => Math.max(0, diasEntre(t.desde, ahora))

/** Un trato se estanca si pasa más de dos semanas en la misma etapa. */
export const ESTANCADO = 14

// ── Semillas ──

type Semilla = {
  id: string
  empresa: string
  giro: string
  ciudad: string
  contacto: [nombre: string, puesto: string, telefono: string, correo: string]
  kwp: number
  monto: number
  vendedor: VendedorId
  fuente: Fuente
  etiquetas: Etiqueta[]
  etapa?: Etapa
  /** Días en la etapa (en Ganado: hace cuántos días se ganó). */
  dias?: number
  siguiente?: [accion: Accion, enDias: number, hora: string]
  recordatorio?: boolean
  /** Lo último que se habló en la negociación. */
  nota?: string
}

const SEMILLAS: Semilla[] = [
  // Prospecto
  {
    id: 'clinica-santa-fe',
    empresa: 'Clínica Santa Fe',
    giro: 'Clínica',
    ciudad: 'San Pedro Garza García, N.L.',
    contacto: ['Fernanda Ochoa', 'Administradora', '81 8356 2140', 'fochoa@clinicasantafe.mx'],
    kwp: 30,
    monto: 612_000,
    etapa: 'prospecto',
    dias: 3,
    vendedor: 'st',
    fuente: 'web',
    etiquetas: ['Formulario web', 'Tarifa GDMTH'],
    siguiente: ['llamada', 0, '16:30'],
  },
  {
    id: 'estudio-patzcuaro',
    empresa: 'Estudio Pátzcuaro',
    giro: 'Estudio de diseño',
    ciudad: 'Monterrey, N.L.',
    contacto: ['Valeria Méndez', 'Fundadora', '81 1974 3308', 'valeria@estudiopatzcuaro.mx'],
    kwp: 12,
    monto: 248_000,
    etapa: 'prospecto',
    dias: 1,
    vendedor: 'ec',
    fuente: 'referido',
    etiquetas: ['Referido', 'Tarifa PDBT'],
    siguiente: ['correo', 1, '09:00'],
  },
  {
    id: 'taqueria-los-cuates',
    empresa: 'Taquería Los Cuates',
    giro: 'Restaurante',
    ciudad: 'Guadalupe, N.L.',
    contacto: ['Miguel Ángel Pérez', 'Dueño', '81 2231 6047', 'miguel@loscuates.mx'],
    kwp: 15,
    monto: 289_000,
    etapa: 'prospecto',
    dias: 6,
    vendedor: 'hg',
    fuente: 'web',
    etiquetas: ['Formulario web'],
  },
  // Contactado
  {
    id: 'gimnasio-fuerza-regia',
    empresa: 'Gimnasio Fuerza Regia',
    giro: 'Gimnasio',
    ciudad: 'San Nicolás de los Garza, N.L.',
    contacto: ['Daniela Cavazos', 'Gerente de operaciones', '81 1650 9921', 'dcavazos@fuerzaregia.mx'],
    kwp: 40,
    monto: 742_000,
    etapa: 'contactado',
    dias: 4,
    vendedor: 'av',
    fuente: 'expo',
    etiquetas: ['Expo Energía', 'Financiamiento'],
    siguiente: ['visita', 2, '11:00'],
  },
  {
    id: 'panaderia-la-espiga',
    empresa: 'Panadería La Espiga',
    giro: 'Panadería',
    ciudad: 'Santa Catarina, N.L.',
    contacto: ['Patricia Aguilar', 'Dueña', '81 8390 1176', 'paty@laespiga.mx'],
    kwp: 18,
    monto: 356_000,
    etapa: 'contactado',
    dias: 9,
    vendedor: 'st',
    fuente: 'llamada',
    etiquetas: ['Tarifa PDBT'],
    siguiente: ['llamada', 1, '12:30'],
  },
  {
    id: 'colegio-montebello',
    empresa: 'Colegio Montebello',
    giro: 'Escuela',
    ciudad: 'Monterrey, N.L.',
    contacto: ['Lucía Garza', 'Directora administrativa', '81 8115 2290', 'lgarza@colegiomontebello.edu.mx'],
    kwp: 95,
    monto: 1_720_000,
    etapa: 'contactado',
    dias: 16,
    vendedor: 'hg',
    fuente: 'web',
    etiquetas: ['Licitación'],
    siguiente: ['reunion', -1, '13:00'],
  },
  // Propuesta
  {
    id: 'hotel-casa-jacaranda',
    empresa: 'Hotel Casa Jacaranda',
    giro: 'Hotel',
    ciudad: 'Monterrey, N.L.',
    contacto: ['Ximena Robles', 'Gerente general', '81 8344 7015', 'xrobles@casajacaranda.mx'],
    kwp: 60,
    monto: 1_180_000,
    etapa: 'propuesta',
    dias: 5,
    vendedor: 'av',
    fuente: 'referido',
    etiquetas: ['Referido', 'Tarifa GDMTH'],
    siguiente: ['llamada', 0, '17:00'],
    recordatorio: true,
  },
  {
    id: 'ferreteria-el-tornillo',
    empresa: 'Ferretería El Tornillo',
    giro: 'Ferretería',
    ciudad: 'Escobedo, N.L.',
    contacto: ['Armando Ríos', 'Dueño', '81 8307 6624', 'armando@eltornillo.mx'],
    kwp: 22,
    monto: 418_000,
    etapa: 'propuesta',
    dias: 11,
    vendedor: 'ec',
    fuente: 'web',
    etiquetas: ['Formulario web', 'Financiamiento'],
    siguiente: ['llamada', 3, '10:00'],
  },
  {
    id: 'distribuidora-sierra-madre',
    empresa: 'Distribuidora Sierra Madre',
    giro: 'Distribuidora',
    ciudad: 'Saltillo, Coah.',
    contacto: ['Luis Ángel Ramírez', 'Gerente regional', '844 415 2083', 'lramirez@sierramadre.com.mx'],
    kwp: 80,
    monto: 1_460_000,
    etapa: 'propuesta',
    dias: 2,
    vendedor: 'hg',
    fuente: 'referido',
    etiquetas: ['Referido', 'Tarifa GDMTH'],
    siguiente: ['reunion', 4, '09:30'],
  },
  // Negociación
  {
    id: 'grupo-alameda',
    empresa: 'Grupo Alameda',
    giro: 'Centro comercial',
    ciudad: 'Monterrey, N.L.',
    contacto: ['Mariana Torres', 'Directora de compras', '81 8122 4580', 'mtorres@grupoalameda.mx'],
    kwp: 120,
    monto: 2_140_000,
    etapa: 'negociacion',
    dias: 7,
    vendedor: 'av',
    fuente: 'expo',
    etiquetas: ['Urgente', 'Tarifa GDMTH'],
    siguiente: ['reunion', 1, '10:00'],
    recordatorio: true,
    nota: 'Pidió 4 % de descuento por pago de contado.',
  },
  {
    id: 'constructora-valle-alto',
    empresa: 'Constructora Valle Alto',
    giro: 'Constructora',
    ciudad: 'San Pedro Garza García, N.L.',
    contacto: ['Jorge Castañeda', 'Socio', '81 8378 9012', 'jcastaneda@vallealto.mx'],
    kwp: 45,
    monto: 865_000,
    etapa: 'negociacion',
    dias: 18,
    vendedor: 'st',
    fuente: 'llamada',
    etiquetas: ['Financiamiento'],
    siguiente: ['llamada', 2, '16:00'],
    nota: 'Revisa el financiamiento a 36 meses con su banco.',
  },
  {
    id: 'logistica-del-bajio',
    empresa: 'Logística del Bajío',
    giro: 'Centro de distribución',
    ciudad: 'Celaya, Gto.',
    contacto: ['Rodrigo Salinas', 'Director de operaciones', '461 612 3347', 'rsalinas@logisticabajio.mx'],
    kwp: 250,
    monto: 4_350_000,
    etapa: 'negociacion',
    dias: 3,
    vendedor: 'av',
    fuente: 'expo',
    etiquetas: ['Licitación', 'Tarifa GDMTH'],
    siguiente: ['reunion', 5, '12:00'],
    nota: 'Dirección quiere arrancar la obra en enero.',
  },
  // Ganado
  {
    id: 'automotriz-cumbres',
    empresa: 'Agencia Automotriz Cumbres',
    giro: 'Agencia de autos',
    ciudad: 'Monterrey, N.L.',
    contacto: ['Gabriela Sáenz', 'Gerente de administración', '81 8333 6150', 'gsaenz@autocumbres.mx'],
    kwp: 70,
    monto: 1_310_000,
    etapa: 'ganado',
    dias: 2,
    vendedor: 'hg',
    fuente: 'referido',
    etiquetas: ['Referido', 'Tarifa GDMTH'],
  },
  {
    id: 'mezcaleria-tres-lunas',
    empresa: 'Mezcalería Tres Lunas',
    giro: 'Bar',
    ciudad: 'Monterrey, N.L.',
    contacto: ['Tomás Uc', 'Socio fundador', '81 2087 4431', 'tomas@treslunas.mx'],
    kwp: 10,
    monto: 214_000,
    etapa: 'ganado',
    dias: 6,
    vendedor: 'ec',
    fuente: 'web',
    etiquetas: ['Formulario web', 'Tarifa PDBT'],
  },
]

/** Los prospectos que «llegan» en la demo, en orden. */
const LLEGADAS: Semilla[] = [
  {
    id: 'plasticos-del-norte',
    empresa: 'Plásticos del Norte',
    giro: 'Manufactura',
    ciudad: 'Apodaca, N.L.',
    contacto: ['Ricardo Leal', 'Gerente de planta', '81 1088 4410', 'rleal@plasticosdelnorte.mx'],
    kwp: 310,
    monto: 5_280_000,
    vendedor: 'st',
    fuente: 'web',
    etiquetas: ['Formulario web', 'Tarifa GDMTH'],
  },
  {
    id: 'rancho-lacteo-san-isidro',
    empresa: 'Rancho Lácteo San Isidro',
    giro: 'Agroindustria',
    ciudad: 'Linares, N.L.',
    contacto: ['Eduardo Villarreal', 'Director general', '821 212 0457', 'evillarreal@lacteosanisidro.mx'],
    kwp: 150,
    monto: 2_690_000,
    vendedor: 'hg',
    fuente: 'referido',
    etiquetas: ['Referido', 'Financiamiento'],
  },
  {
    id: 'farmacias-del-valle',
    empresa: 'Farmacias Del Valle',
    giro: 'Cadena de farmacias',
    ciudad: 'Guadalupe, N.L.',
    contacto: ['Claudia Ibarra', 'Jefa de mantenimiento', '81 8367 1902', 'cibarra@farmaciasdelvalle.mx'],
    kwp: 48,
    monto: 894_000,
    vendedor: 'ec',
    fuente: 'web',
    etiquetas: ['Formulario web'],
  },
  {
    id: 'bodegas-anahuac',
    empresa: 'Bodegas Anáhuac',
    giro: 'Almacenes',
    ciudad: 'Escobedo, N.L.',
    contacto: ['Silvia Montemayor', 'Gerente de finanzas', '81 8058 3376', 'smontemayor@bodegasanahuac.mx'],
    kwp: 180,
    monto: 3_150_000,
    vendedor: 'av',
    fuente: 'expo',
    etiquetas: ['Expo Energía', 'Licitación'],
  },
  {
    id: 'restaurante-la-nogalera',
    empresa: 'Restaurante La Nogalera',
    giro: 'Restaurante',
    ciudad: 'Santiago, N.L.',
    contacto: ['Arturo Zambrano', 'Dueño', '81 2285 0619', 'arturo@lanogalera.mx'],
    kwp: 20,
    monto: 382_000,
    vendedor: 'st',
    fuente: 'llamada',
    etiquetas: ['Tarifa PDBT'],
  },
]

const kwhAlMes = (kwp: number) => Math.round((kwp * 135) / 10) * 10
const enteros = new Intl.NumberFormat('es-MX')
const decimal = new Intl.NumberFormat('es-MX', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

/** En cuántos años se paga el sistema: menos en tarifa GDMTH (la luz cuesta más). */
export const retorno = (t: Pick<Trato, 'etiquetas' | 'kwp'>) => decimal.format((t.etiquetas.includes('Tarifa GDMTH') ? 3.3 : 4.1) + (t.kwp % 7) / 20)

let consecutivo = 0
const nuevoId = () => `e${++consecutivo}`

export function evento(cuando: number, tipo: TipoEvento, texto: string, quien: VendedorId | null): Evento {
  return { id: nuevoId(), cuando, tipo, texto, quien }
}

/** Una hora del día de `ms`. */
const a = (ms: number, hhmm: string) => {
  const d = new Date(ms)
  const [h, m] = hhmm.split(':').map(Number)
  d.setHours(h, m, 0, 0)
  return d.getTime()
}

/** Lo que ya pasó con un trato hasta llegar a su etapa: entró, se llamó, se visitó, se propuso… */
function historialDe(s: Semilla, etapa: Etapa, desde: number): Evento[] {
  const i = indiceDe(etapa)
  const quien = s.vendedor
  // Cuándo entró a cada etapa: una cada cuatro días hasta la de hoy.
  const entro = (k: number) => desde - (i - k) * 4 * DIA
  const eventos: Evento[] = [evento(a(entro(0), '09:40'), 'alta', FUENTES[s.fuente], null)]
  if (i >= 1) eventos.push(evento(a(entro(1), '11:15'), 'llamada', `Llamada de diagnóstico: consume ${enteros.format(kwhAlMes(s.kwp))} kWh al mes.`, quien))
  if (i >= 2) {
    eventos.push(evento(a(entro(2) - 2 * DIA, '10:30'), 'visita', `Visita técnica: ${enteros.format(Math.round(s.kwp * 5.6))} m² de azotea sin sombra.`, quien))
    eventos.push(evento(a(entro(2), '13:05'), 'propuesta', `Propuesta enviada: ${s.kwp} kWp, retorno estimado en ${retorno(s)} años.`, quien))
  }
  if (i >= 3) eventos.push(evento(a(entro(3) + (i === 3 ? Math.min(2, s.dias ?? 0) : 1) * DIA, '12:40'), 'reunion', s.nota ?? 'Revisaron la propuesta con su consejo y pidieron el contrato.', quien))
  if (etapa === 'ganado') eventos.push(evento(a(desde, '17:20'), 'ganado', 'Contrato firmado. Instalación programada para enero.', quien))
  return eventos
}

function tratoDe(s: Semilla, ahora: number): Trato {
  const etapa = s.etapa ?? 'prospecto'
  // Lo de hoy pasó en la mañana; lo de días atrás, a media tarde.
  let desde = a(ahora - (s.dias ?? 0) * DIA, (s.dias ?? 0) === 0 ? '09:10' : '15:20')
  // Lo ganado de la demo cae en el mes en curso (la meta es del mes), aunque hoy sea día 1.
  if (etapa === 'ganado') {
    const mes = new Date(ahora)
    desde = Math.max(desde, new Date(mes.getFullYear(), mes.getMonth(), 1, 10, 0).getTime())
  }
  desde = Math.min(ahora - 2 * 60_000, desde)
  const [nombre, puesto, telefono, correo] = s.contacto
  return {
    id: s.id,
    empresa: s.empresa,
    giro: s.giro,
    ciudad: s.ciudad,
    contacto: { nombre, puesto, telefono, correo },
    kwp: s.kwp,
    monto: s.monto,
    etapa,
    desde,
    vendedor: s.vendedor,
    fuente: s.fuente,
    etiquetas: s.etiquetas,
    siguiente: s.siguiente ? { accion: s.siguiente[0], cuando: isoLocal(enDias(ahora, s.siguiente[1], s.siguiente[2])) } : null,
    recordatorio: s.recordatorio ?? false,
    propuesta: indiceDe(etapa) >= 2 ? a(desde - (indiceDe(etapa) - 2) * 4 * DIA, '13:05') : null,
    ganado: etapa === 'ganado' ? Math.min(ahora - 60_000, a(desde, '17:20')) : null,
    perdido: null,
    historial: historialDe(s, etapa, desde).filter((e) => e.cuando <= ahora),
  }
}

/** El tablero de hoy. Las fechas se cuentan desde `ahora` para que la demo siempre esté al día. */
export function crearTratos(ahora: number): Trato[] {
  return SEMILLAS.map((s) => tratoDe(s, ahora))
}

/** El prospecto número `n` que llega en la demo (se repiten con otro folio cuando se acaban). */
export function llegada(n: number, ahora: number): Trato {
  const s = LLEGADAS[n % LLEGADAS.length]
  const vuelta = Math.floor(n / LLEGADAS.length)
  const t = tratoDe({ ...s, id: vuelta ? `${s.id}-${vuelta + 1}` : s.id, etapa: 'prospecto', dias: 0 }, ahora)
  return {
    ...t,
    desde: ahora,
    historial: [evento(ahora, 'alta', FUENTES[s.fuente], null)],
    // La primera llamada: en la próxima hora en punto si aún es horario de oficina; si no, mañana a las 9.
    siguiente: { accion: 'llamada', cuando: isoLocal(new Date(ahora).getHours() < 17 ? enDias(ahora, 0, `${new Date(ahora).getHours() + 1}:00`) : enDias(ahora, 1, '09:00')) },
  }
}

export const LLEGADAS_TOTAL = LLEGADAS.length

// ── Cifras ──

export const esAbierto = (t: Trato) => !t.perdido && !t.llegando && t.ganado === null

export type Cifras = {
  pipeline: number
  ponderado: number
  abiertos: number
  ganadoMes: number
  ganadosMes: number
  meta: number
  tasa: number
  ganadosTrim: number
  perdidosTrim: number
}

export function cifras(tratos: readonly Trato[], ahora: number): Cifras {
  const hoy = new Date(ahora)
  const abiertos = tratos.filter(esAbierto)
  const delMes = tratos.filter((t) => {
    if (t.ganado === null || t.perdido) return false
    const d = new Date(t.ganado)
    return d.getMonth() === hoy.getMonth() && d.getFullYear() === hoy.getFullYear()
  })
  const ganadosTrim = TRIMESTRE.ganados + tratos.filter((t) => t.ganado !== null && !t.perdido).length
  const perdidosTrim = TRIMESTRE.perdidos + tratos.filter((t) => t.perdido).length
  return {
    pipeline: abiertos.reduce((s, t) => s + t.monto, 0),
    ponderado: abiertos.reduce((s, t) => s + t.monto * ETAPA[t.etapa === 'ganado' ? 'negociacion' : t.etapa].prob, 0),
    abiertos: abiertos.length,
    ganadoMes: delMes.reduce((s, t) => s + t.monto, 0),
    ganadosMes: delMes.length,
    meta: META_MES,
    tasa: ganadosTrim / Math.max(1, ganadosTrim + perdidosTrim),
    ganadosTrim,
    perdidosTrim,
  }
}
