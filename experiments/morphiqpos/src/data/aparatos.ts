// LOS APARATOS DEL NEGOCIO (P13): tabletas, teléfonos y computadoras, la impresora de cada uno y la terminal de tarjetas. Aquí se
// agregan, se ve cuáles están en línea, se prueban y se quitan. Reglas sueltas, sin pantalla: las usan la demostración y las
// pruebas. La firma del motor es D:\mpos-tmp\equipo\firmas\P13.ts.

/** `terminal` es la computadora con la app de Windows, como la nombra el motor; `tarjeta`, la terminal que cobra con tarjeta. */
export type TipoDeAparato = 'telefono' | 'tableta' | 'terminal' | 'computadora' | 'tarjeta'
export type Conexion = 'red' | 'usb' | 'bluetooth' | 'driver'
export type QuePrueba = 'impresora' | 'cajon' | 'cobro'
/** En orden. Cada paso necesita el anterior. */
export const PASOS = ['app', 'encuentra', 'acepta', 'sale'] as const
export type Paso = (typeof PASOS)[number]
export type Falla = 'sinApp' | 'noContesta' | 'sinImpresora' | 'apagada' | 'ocupada' | 'sinPapel' | 'tapa' | 'noSalio' | 'muda'
export type SalioPrueba = Readonly<{ que: QuePrueba; paso: Paso; falla: Falla | null }>

export type Impresora = Readonly<{ nombre: string; anchoMm: 58 | 80; por: Conexion }>

export type Aparato = Readonly<{
  id: string
  nombre: string
  tipo: TipoDeAparato
  sistema: string
  esEste: boolean
  /** Quién lo trae ahora. `null`: está en la entrada. */
  persona: Readonly<{ id: string; nombre: string }> | null
  /** Hace cuántos minutos se vio. 0 o 1: está en línea. */
  haceMin: number
  cajaId: string | null
  cajaAbierta: boolean
  impresora: Impresora | null
  cajon: boolean
  /** Guardado sin mandar porque se quedó sin red. */
  sinMandar: number
  /** Su sesión se cierra en cuanto vuelva a tener red. */
  porCerrar?: boolean
}>

export const enLinea = (a: Aparato) => a.haceMin < 2
export const esTarjeta = (a: Aparato) => a.tipo === 'tarjeta'
/** Lo que falla al probar, dicho con lo que hay que hacer. */
export const FALLAS: Record<Falla, Readonly<{ paso: Paso; dice: string; haz: string }>> = {
  sinApp: { paso: 'app', dice: 'Este navegador no llega a la impresora', haz: 'Abre MorphiqPOS desde su app en este aparato.' },
  noContesta: { paso: 'app', dice: 'El aparato no contestó', haz: 'Préndelo y abre MorphiqPOS.' },
  sinImpresora: { paso: 'encuentra', dice: 'No hay impresora elegida', haz: 'Elígela en la app de ese aparato.' },
  apagada: { paso: 'encuentra', dice: 'No encontró la impresora', haz: 'Revisa que esté prendida y con su cable.' },
  ocupada: { paso: 'acepta', dice: 'La impresora no aceptó el papel', haz: 'Apágala y préndela.' },
  sinPapel: { paso: 'sale', dice: 'Se quedó sin papel', haz: 'Ponle un rollo nuevo.' },
  tapa: { paso: 'sale', dice: 'Tiene la tapa abierta', haz: 'Ciérrala hasta que haga clic.' },
  noSalio: { paso: 'sale', dice: 'No terminó de salir', haz: 'Revisa el rollo y que la tapa esté cerrada.' },
  muda: { paso: 'app', dice: 'La terminal no contestó', haz: 'Préndela y revisa que tenga internet.' },
}
/** Cómo se llama cada paso. */
export const DICE_PASO: Record<QuePrueba, Record<Paso, string>> = {
  impresora: { app: 'Contesta', encuentra: 'La encuentra', acepta: 'Acepta', sale: 'Sale el papel' },
  cajon: { app: 'Contesta', encuentra: 'Encuentra la impresora', acepta: 'Acepta', sale: 'Se abre' },
  cobro: { app: 'Contesta', encuentra: 'Tiene internet', acepta: 'Acepta', sale: 'Lista' },
}
/** Dónde está cada paso en el tubo: de 0, el aparato, a 1, la impresora. */
export const EN_EL_TUBO: Record<Paso, number> = { app: 0.09, encuentra: 0.36, acepta: 0.64, sale: 1 }
/** Mientras contesta, el líquido se asoma hasta aquí y espera. */
const ESPERA = 0.3
/** Hasta dónde llega el líquido. Si algo falla, se queda antes de ese paso. */
export function hastaDonde(va: { readonly salio: SalioPrueba | null } | null): number {
  if (!va) return 0
  if (!va.salio) return ESPERA
  if (!va.salio.falla) return 1
  const i = PASOS.indexOf(va.salio.paso)
  return ((i ? EN_EL_TUBO[PASOS[i - 1]!] : 0) + EN_EL_TUBO[va.salio.paso]) / 2
}

const DICE_TIPO: Record<TipoDeAparato, string> = { telefono: 'Teléfono', tableta: 'Tableta', terminal: 'Computadora', computadora: 'Computadora', tarjeta: 'Terminal' }
export const CONEXION: Record<Conexion, string> = { red: 'por red', usb: 'por USB', bluetooth: 'por Bluetooth', driver: 'instalada en Windows' }

/** «Tableta», «Tableta 2»…: el nombre con el que se apunta un aparato nuevo. */
export function nombreNuevo(tipo: TipoDeAparato, hay: readonly string[]) {
  const base = DICE_TIPO[tipo]
  for (let n = 1; ; n++) {
    const nombre = n === 1 ? base : `${base} ${n}`
    if (!hay.some((h) => igual(h, nombre))) return nombre
  }
}
const igual = (a: string, b: string) => a.trim().toLocaleLowerCase('es-MX') === b.trim().toLocaleLowerCase('es-MX')
export const LARGO_NOMBRE = 28
/** Por qué no sirve ese nombre. `null`: sí sirve. */
export function malNombre(nombre: string, otros: readonly string[]): string | null {
  const n = nombre.trim()
  if (!n) return 'Ponle un nombre.'
  if (n.length > LARGO_NOMBRE) return 'Más corto.'
  return otros.some((o) => igual(o, n)) ? 'Ya hay uno que se llama así.' : null
}

// ─── Agregar ────────────────────────────────────────────────────────────────

/** Lo que se puede agregar: un aparato para trabajar, una impresora o la terminal que cobra con tarjeta. */
export const ALTAS = ['aparato', 'impresora', 'tarjeta'] as const
export type Alta = (typeof ALTAS)[number]
/** Lo que se encontró cerca, para tocarlo. */
export type Encontrada = Readonly<{ id: string; nombre: string; nota: string; impresora?: Impresora; cajon?: boolean }>

const CIFRAS = 6
/** El código de un solo uso con el que entra un aparato nuevo. `azar`: de 0 a 1. */
export const codigoDeAlta = (azar: number) => String(Math.floor(Math.min(Math.max(azar, 0), 0.999999) * 10 ** CIFRAS)).padStart(CIFRAS, '0')
/** «482 159»: en dos partes se copia sin equivocarse. */
export const diceCodigo = (codigo: string) => `${codigo.slice(0, CIFRAS / 2)} ${codigo.slice(CIFRAS / 2)}`
/** Lo que lleva el cuadro: abre MorphiqPOS en el aparato nuevo, ya con su código. Sin él, se entra con el PIN de siempre. */
export const direccionDeAlta = (origen: string, codigo?: string) => `${origen}/morphiqpos/${codigo ? `?alta=${codigo}` : ''}`

/** Uno recién agregado: sin nadie adentro todavía, en línea y con un nombre que nadie tiene. */
export const aparatoNuevo = (id: string, tipo: TipoDeAparato, sistema: string, hay: readonly string[]): Aparato => ({
  id,
  nombre: nombreNuevo(tipo, hay),
  tipo,
  sistema,
  esEste: false,
  persona: null,
  haceMin: 0,
  cajaId: null,
  cajaAbierta: false,
  impresora: null,
  cajon: false,
  sinMandar: 0,
})

/** A cuáles se les puede poner una impresora. */
export const paraImpresora = (lista: readonly Aparato[]) => lista.filter((a) => !esTarjeta(a))
/** En cuál queda si no se dice: el que se está viendo si le falta; si no, éste; si no, el primero que no tenga. */
export function dondeVa(lista: readonly Aparato[], viendo: string): string {
  const van = paraImpresora(lista)
  const [visto, este] = [van.find((a) => a.id === viendo), van.find((a) => a.esEste)]
  return [visto, este, ...van].find((a) => a && !a.impresora)?.id ?? visto?.id ?? este?.id ?? viendo
}

export const ENCONTRADAS: Record<Exclude<Alta, 'aparato'>, readonly Encontrada[]> = {
  impresora: [
    { id: 'tm-m30', nombre: 'Epson TM-m30', nota: '80 mm, por red', impresora: { nombre: 'Epson TM-m30', anchoMm: 80, por: 'red' }, cajon: true },
    { id: 'mtp', nombre: 'Portátil MTP-II', nota: '58 mm, por Bluetooth', impresora: { nombre: 'Portátil MTP-II', anchoMm: 58, por: 'bluetooth' }, cajon: false },
  ],
  tarjeta: [{ id: 'n950', nombre: 'Terminal N950', nota: 'Serie 7203' }],
}

// ─── Cómo está cada uno ─────────────────────────────────────────────────────

export function cuando(a: Aparato): string {
  if (enLinea(a)) return 'ahora'
  if (a.haceMin < 60) return `hace ${a.haceMin} min`
  const h = Math.round(a.haceMin / 60)
  if (h < 24) return h === 1 ? 'hace 1 hora' : `hace ${h} horas`
  const d = Math.round(h / 24)
  return d === 1 ? 'ayer' : `hace ${d} días`
}

const enUso = (a: Aparato) => enLinea(a) && (!!a.persona || esTarjeta(a))
/** Se quedó sin conexión con alguien dentro: es el que hay que ver, y no debe quedar escondido al final del riel. */
const seCorto = (a: Aparato) => !enLinea(a) && !!a.persona
/** Primero éste; luego el que se cortó; luego los que están en uso; al final, por lo último que se vieron. */
export const enOrden = (lista: readonly Aparato[]): readonly Aparato[] =>
  [...lista].sort((a, b) => Number(b.esEste) - Number(a.esEste) || Number(seCorto(b)) - Number(seCorto(a)) || Number(enUso(b)) - Number(enUso(a)) || a.haceMin - b.haceMin || a.nombre.localeCompare(b.nombre, 'es-MX'))

/** Lo que hay que saber antes de cerrarle la sesión. */
export function alCerrar(a: Aparato, caja: string | null): readonly string[] {
  return [
    a.sinMandar > 0 && `Tiene ${a.sinMandar === 1 ? 'un pedido' : `${a.sinMandar} pedidos`} sin mandar: se ${a.sinMandar === 1 ? 'pierde' : 'pierden'}.`,
    a.cajaAbierta && caja && `${caja} se queda abierta.`,
    !enLinea(a) && 'No está conectado: se cierra en cuanto vuelva.',
  ].filter((x): x is string => typeof x === 'string')
}
/** Por qué no se puede quitar. `null`: sí se puede. */
export const porQueSeQueda = (a: Aparato, caja: string | null): string | null => (a.esEste ? 'Es éste.' : a.cajaAbierta ? `Para quitarlo, primero cierra ${caja ?? 'su caja'}.` : null)

/** Lo que pasa al quitarlo, para leerlo antes de poner el PIN. */
export const alQuitar = (a: Aparato): string =>
  esTarjeta(a) ? 'Ya no recibe cobros.' : [`Nadie podrá entrar desde ahí${enLinea(a) ? '' : ', aunque vuelva a prenderse'}.`, a.sinMandar > 0 && `Se ${a.sinMandar === 1 ? 'pierde un pedido' : `pierden ${a.sinMandar} pedidos`} sin mandar.`].filter(Boolean).join(' ')

export const conSesionCerrada = (a: Aparato): Aparato => (enLinea(a) ? { ...a, persona: null, sinMandar: 0 } : { ...a, porCerrar: true })

/** Los de la demostración. `falla`: con qué se topa «Probar» en cada uno. */
export type DeMuestra = Aparato & Readonly<{ falla?: Falla }>
export const APARATOS_DE_MUESTRA: readonly DeMuestra[] = [
  { id: 'barra', nombre: 'Computadora de la barra', tipo: 'terminal', sistema: 'Windows, con la app', esEste: false, persona: { id: 'miguel', nombre: 'Miguel' }, haceMin: 0, cajaId: null, cajaAbierta: false, impresora: { nombre: 'Epson TM-T20', anchoMm: 80, por: 'red' }, cajon: true, sinMandar: 0 },
  { id: 'cocina', nombre: 'Pantalla de cocina', tipo: 'terminal', sistema: 'Android, con la app', esEste: false, persona: { id: 'tomas', nombre: 'Tomás' }, haceMin: 0, cajaId: null, cajaAbierta: false, impresora: { nombre: 'Xprinter XP-80', anchoMm: 80, por: 'usb' }, cajon: false, sinMandar: 0, falla: 'sinPapel' },
  { id: 'itzel', nombre: 'Tableta de Itzel', tipo: 'tableta', sistema: 'Android, con la app', esEste: false, persona: { id: 'itzel', nombre: 'Itzel' }, haceMin: 0, cajaId: null, cajaAbierta: false, impresora: null, cajon: false, sinMandar: 0 },
  { id: 'ramiro', nombre: 'Teléfono de Ramiro', tipo: 'telefono', sistema: 'Android, con la app', esEste: false, persona: { id: 'ramiro', nombre: 'Ramiro' }, haceMin: 14, cajaId: null, cajaAbierta: false, impresora: { nombre: 'Portátil MTP-II', anchoMm: 58, por: 'bluetooth' }, cajon: false, sinMandar: 2, falla: 'noContesta' },
  { id: 'tarjeta', nombre: 'Terminal 2', tipo: 'tarjeta', sistema: 'Serie 4418', esEste: false, persona: null, haceMin: 0, cajaId: null, cajaAbierta: false, impresora: null, cajon: false, sinMandar: 0 },
]
