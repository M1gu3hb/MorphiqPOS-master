import { coloresDe, esHex, PAPEL_CREMA, PAPEL_NOCHE, type Hex, type Tema } from './colores'

// CÓMO SE VE EL PORTAL. Cuatro diseños, y encima de cualquiera de ellos, lo que el negocio quiera cambiar. Los cuatro hacen
// exactamente lo mismo (la mesa, pedir, llamar, la cuenta, calificar): qué se puede hacer vive en `Ajustes`, no aquí.
//
// Se guarda el diseño y sólo lo que se le cambió (`Guardado`). Así «Volver al diseño» es borrar los cambios, y si un diseño
// mejora, a quien no lo tocó le llega. Todo lo que entra pasa por `leerEstilo`: lo que no se entienda se queda como venía.

export type DisenoId = 'color' | 'impresa' | 'grande' | 'barra'
export type LetraId = 'limpia' | 'clasica' | 'revista' | 'rotulo' | 'cercana'
export type FondoId = 'color' | 'liso' | 'papel' | 'noche'
export type FormaId = 'redonda' | 'suave' | 'recta'

/** De dónde sale el color: cada sección trae el suyo, o todo va de uno solo. */
export type ColorDe = { de: 'secciones' } | { de: 'negocio' } | { de: 'suyo'; hex: Hex }

/** Qué se ve en la carta. Quitar algo de aquí nunca quita una función. */
export type Ve = {
  precios: boolean
  fotos: boolean
  descripciones: boolean
  /** Vegetariano, picante, nuevo. */
  marcas: boolean
  /** El más pedido de cada sección, destacado. */
  masPedido: boolean
  /** Las iniciales de quien ya lo pidió en la mesa. */
  quienPidio: boolean
  buscar: boolean
  /** Al pagar, «¿Cómo estuvo?». */
  calificar: boolean
}

export type Estilo = {
  diseno: DisenoId
  color: ColorDe
  letra: LetraId
  fondo: FondoId
  forma: FormaId
  /** El logo de «El negocio» en lugar del nombre en letras. Sin logo, va el nombre. */
  logo: boolean
  /** La foto de arriba (la dirección de una imagen ya recortada), o nada. Las letras nunca van encima de la foto. */
  portada: string | null
  saludo: string
  /** El orden de las secciones, por su id. Las que falten van al final: una sección nueva siempre sale. */
  orden: readonly string[]
  /** Las que no salen. */
  fuera: readonly string[]
  ve: Ve
}

/** Lo que se guarda: el diseño y lo que se apartó de él. */
export type Cambios = Partial<Omit<Estilo, 'diseno' | 've'>> & { ve?: Partial<Ve> }
export type Guardado = { diseno: DisenoId; cambios: Cambios }

// ─── Las piezas para elegir ─────────────────────────────────────────────────

export type Letra = {
  nombre: string
  /** La de los nombres grandes. `escala`: cuánto crece o se achica para que todas ocupen parecido. */
  titulo: { familia: string; peso: number; aire: string; renglon: number; escala: number; mayusculas?: true }
  /** `ajuste`: qué tan alta se ve la letra chica (`font-size-adjust`), para que ninguna salga más menuda que Geist. */
  texto: { familia: string; ajuste?: number }
  /** Lo que hay que traer además de Geist. Nunca más de dos archivos. */
  archivos: readonly { familia: string; src: string; peso: number }[]
}
const GEIST = "'Geist', ui-sans-serif, system-ui, sans-serif"
const DE = '/fonts/'
export const LETRAS: Record<LetraId, Letra> = {
  limpia: { nombre: 'Limpia', titulo: { familia: GEIST, peso: 300, aire: '-0.055em', renglon: 1.02, escala: 1 }, texto: { familia: GEIST }, archivos: [] },
  clasica: {
    nombre: 'Clásica',
    titulo: { familia: "'Cormorant Garamond', 'Iowan Old Style', Georgia, serif", peso: 400, aire: '-0.02em', renglon: 0.98, escala: 1.14 },
    texto: { familia: "'EB Garamond', 'Iowan Old Style', Georgia, serif", ajuste: 0.46 },
    archivos: [{ familia: 'Cormorant Garamond', src: `${DE}cormorant-400.woff2`, peso: 400 }, { familia: 'EB Garamond', src: `${DE}eb-garamond-400.woff2`, peso: 400 }],
  },
  revista: {
    nombre: 'De revista',
    titulo: { familia: "'Bodoni Moda', Didot, Georgia, serif", peso: 400, aire: '-0.035em', renglon: 1.02, escala: 0.96 },
    texto: { familia: GEIST },
    archivos: [{ familia: 'Bodoni Moda', src: `${DE}bodoni-moda-400.woff2`, peso: 400 }],
  },
  rotulo: {
    nombre: 'De rótulo',
    titulo: { familia: "'Barlow Condensed', 'Arial Narrow', sans-serif", peso: 700, aire: '-0.005em', renglon: 0.94, escala: 1.12, mayusculas: true },
    texto: { familia: GEIST },
    archivos: [{ familia: 'Barlow Condensed', src: `${DE}barlow-condensed-700.woff2`, peso: 700 }],
  },
  cercana: {
    nombre: 'Cercana',
    titulo: { familia: "'Fredoka', ui-rounded, 'Arial Rounded MT Bold', sans-serif", peso: 400, aire: '-0.02em', renglon: 1.04, escala: 0.96 },
    texto: { familia: GEIST },
    archivos: [{ familia: 'Fredoka', src: `${DE}fredoka-400.woff2`, peso: 400 }],
  },
}

/** Las esquinas, en pixeles. `boton`: lo que se toca. `campo`: donde se escribe y los controles. */
export const FORMAS: Record<FormaId, { nombre: string; tarjeta: number; boton: number; campo: number }> = {
  redonda: { nombre: 'Redonda', tarjeta: 32, boton: 999, campo: 16 },
  suave: { nombre: 'Suave', tarjeta: 16, boton: 14, campo: 12 },
  recta: { nombre: 'Recta', tarjeta: 2, boton: 2, campo: 2 },
}
export const FONDOS: Record<FondoId, { nombre: string }> = {
  color: { nombre: 'De color' },
  liso: { nombre: 'Liso' },
  papel: { nombre: 'Papel' },
  /** Siempre oscuro, aunque el teléfono esté en claro. */
  noche: { nombre: 'De noche' },
}
export const NOMBRE_VE: Record<keyof Ve, string> = {
  precios: 'Precios',
  fotos: 'Fotos',
  descripciones: 'Descripciones',
  marcas: 'Vegetariano, picante y nuevo',
  masPedido: 'Lo más pedido, destacado',
  quienPidio: 'Quién ya lo pidió',
  buscar: 'Buscar',
  calificar: 'Preguntar cómo estuvo',
}

// ─── Los cuatro diseños ─────────────────────────────────────────────────────

/** Cómo se arma la carta: es lo que un diseño tiene y ningún ajuste cambia. */
export type Traza = {
  /** De corrido, por páginas que se pasan de lado, un platillo a la vez, o apretada con las secciones a un lado. */
  carta: 'corrida' | 'paginas' | 'uno-a-uno' | 'riel'
  /** Dónde van los nombres de las secciones. */
  secciones: 'titulo' | 'centrado' | 'arriba' | 'costado'
  /** El precio: a la derecha, tras una línea de puntos, o grande debajo. */
  precio: 'derecha' | 'puntos' | 'grande'
  /** Lo de abajo: tres botones, un renglón de texto o una sola barra. */
  muelle: 'botones' | 'renglon' | 'barra'
}
type DelDiseno = Omit<Estilo, 'diseno' | 'logo' | 'portada' | 'saludo' | 'orden' | 'fuera'>
export type Diseno = { nombre: string; /** Para quién le queda, en pocas palabras. */ para: string; traza: Traza; estilo: DelDiseno }

const TODO: Ve = { precios: true, fotos: false, descripciones: true, marcas: true, masPedido: true, quienPidio: true, buscar: true, calificar: true }

export const DISENOS: Record<DisenoId, Diseno> = {
  /** El aprobado el 22-12-2026. No cambia y es el de fábrica. */
  color: {
    nombre: 'A color',
    para: 'Para casi todos',
    traza: { carta: 'corrida', secciones: 'titulo', precio: 'derecha', muelle: 'botones' },
    estilo: { color: { de: 'secciones' }, letra: 'limpia', fondo: 'color', forma: 'redonda', ve: TODO },
  },
  impresa: {
    nombre: 'Carta impresa',
    para: 'Mantel y servilleta de tela',
    traza: { carta: 'paginas', secciones: 'centrado', precio: 'puntos', muelle: 'renglon' },
    estilo: { color: { de: 'suyo', hex: '#7a2233' }, letra: 'clasica', fondo: 'papel', forma: 'recta', ve: { ...TODO, marcas: false } },
  },
  grande: {
    nombre: 'En grande',
    para: 'Pocos platillos, con su foto',
    traza: { carta: 'uno-a-uno', secciones: 'arriba', precio: 'grande', muelle: 'botones' },
    estilo: { color: { de: 'secciones' }, letra: 'revista', fondo: 'noche', forma: 'redonda', ve: { ...TODO, fotos: true, buscar: false } },
  },
  barra: {
    nombre: 'De barra',
    para: 'Taquería, barra o carta larga',
    traza: { carta: 'riel', secciones: 'costado', precio: 'derecha', muelle: 'barra' },
    estilo: { color: { de: 'suyo', hex: '#ffc21a' }, letra: 'rotulo', fondo: 'liso', forma: 'suave', ve: { ...TODO, descripciones: false, masPedido: false } },
  },
}
export const ORDEN_DISENOS: readonly DisenoId[] = ['color', 'impresa', 'grande', 'barra']
export const DISENO_DE_FABRICA: DisenoId = 'color'
export const LARGO_SALUDO = 120
export const GUARDADO_DE_FABRICA: Guardado = { diseno: DISENO_DE_FABRICA, cambios: {} }

// ─── Armar, cambiar y leer ──────────────────────────────────────────────────

/** El portal completo: el diseño con lo que se le cambió encima. */
export function estiloDe({ diseno, cambios }: Guardado): Estilo {
  const base = DISENOS[diseno].estilo
  return { logo: true, portada: null, saludo: '', orden: [], fuera: [], ...base, ...cambios, diseno, ve: { ...base.ve, ...cambios.ve } }
}

const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
/** Cambia una cosa. Si vuelve a quedar como la trae el diseño, deja de contar como cambio. */
export function cambiarEstilo<K extends Exclude<keyof Cambios, 've'>>(g: Guardado, que: K, valor: Estilo[K]): Guardado {
  const { [que]: _, ...resto } = g.cambios
  return igual(valor, estiloDe({ diseno: g.diseno, cambios: {} })[que]) ? { ...g, cambios: resto } : { ...g, cambios: { ...resto, [que]: valor } }
}
export function cambiarVe(g: Guardado, que: keyof Ve, si: boolean): Guardado {
  const { ve = {}, ...resto } = g.cambios
  const { [que]: _, ...otros } = ve
  const quedan = DISENOS[g.diseno].estilo.ve[que] === si ? otros : { ...otros, [que]: si }
  return { ...g, cambios: Object.keys(quedan).length ? { ...resto, ve: quedan } : resto }
}
/** Lo que es del negocio y no del diseño: se queda al probar otro. Lo demás empieza como lo trae el nuevo. */
const DEL_NEGOCIO = ['logo', 'portada', 'saludo', 'orden', 'fuera'] as const
export function cambiarDiseno(g: Guardado, diseno: DisenoId): Guardado {
  const cambios: Cambios = Object.fromEntries(DEL_NEGOCIO.filter((k) => k in g.cambios).map((k) => [k, g.cambios[k]]))
  // Los precios tampoco son cosa del diseño.
  return { diseno, cambios: g.cambios.ve?.precios === undefined ? cambios : { ...cambios, ve: { precios: g.cambios.ve.precios } } }
}
/** Hay algo que «Volver al diseño» quitaría. */
export const estaCambiado = (g: Guardado) => Object.keys(g.cambios).length > 0

const texto = (x: unknown) => (typeof x === 'string' ? x : null)
const lista = (x: unknown) => (Array.isArray(x) && x.every((i) => typeof i === 'string') ? ([...new Set(x)] as string[]) : null)
const objeto = (x: unknown): Record<string, unknown> => (typeof x === 'object' && x !== null && !Array.isArray(x) ? (x as Record<string, unknown>) : {})
const una = <T extends string>(x: unknown, de: Record<T, unknown>): T | null => (typeof x === 'string' && Object.hasOwn(de, x) ? (x as T) : null)
function color(x: unknown): ColorDe | null {
  const { de, hex } = objeto(x)
  if (de === 'secciones' || de === 'negocio') return { de }
  return de === 'suyo' && esHex(hex) ? { de, hex } : null
}
/** Una portada es una imagen nuestra o del almacén: nunca un `javascript:` ni un `data:` que no sea imagen. */
const imagen = (x: unknown) => (typeof x === 'string' && /^(\/(?!\/)|https:\/\/|data:image\/(webp|jpeg|png);base64,)/.test(x) ? x : null)

/** De lo guardado o lo que llegó, a algo que siempre se puede dibujar. Lo que no se entienda, se ignora. */
export function leerEstilo(x: unknown): Guardado {
  const { diseno, cambios } = objeto(x)
  const c = objeto(cambios)
  const v = objeto(c.ve)
  const ve = Object.fromEntries((Object.keys(TODO) as (keyof Ve)[]).filter((k) => typeof v[k] === 'boolean').map((k) => [k, v[k]])) as Partial<Ve>
  const leido: { [K in keyof Cambios]: Cambios[K] | null } = {
    color: color(c.color),
    letra: una(c.letra, LETRAS),
    fondo: una(c.fondo, FONDOS),
    forma: una(c.forma, FORMAS),
    logo: typeof c.logo === 'boolean' ? c.logo : null,
    portada: imagen(c.portada),
    saludo: texto(c.saludo)?.slice(0, LARGO_SALUDO) ?? null,
    orden: lista(c.orden),
    fuera: lista(c.fuera),
    ve: Object.keys(ve).length ? ve : null,
  }
  return { diseno: una(diseno, DISENOS) ?? DISENO_DE_FABRICA, cambios: Object.fromEntries(Object.entries(leido).filter(([, y]) => y !== null)) as Cambios }
}

/** Las secciones que salen y en qué orden. Si todas quedaron fuera, salen todas: una carta vacía no es una opción. */
export function seccionesDe<T extends string>(e: Pick<Estilo, 'orden' | 'fuera'>, hay: readonly T[]): readonly T[] {
  const puestas = e.orden.filter((s): s is T => (hay as readonly string[]).includes(s))
  const todas = [...puestas, ...hay.filter((s) => !puestas.includes(s))]
  const salen = todas.filter((s) => !e.fuera.includes(s))
  return salen.length ? salen : todas
}

/** El tema con el que se pinta: «De noche» siempre va oscuro; lo demás sigue al teléfono. */
export const temaDe = (e: Pick<Estilo, 'fondo'>, delTelefono: Tema): Tema => (e.fondo === 'noche' ? 'dark' : delTelefono)

/** Las variables que lee `styles/partes/portal.css`. `negocio`: el color de la paleta del negocio. */
export function varsDeEstilo(e: Estilo, tema: Tema, negocio: Hex): Record<`--p-${string}`, string> {
  const l = LETRAS[e.letra]
  const f = FORMAS[e.forma]
  const con = temaDe(e, tema)
  const elegido = e.color.de === 'secciones' ? null : coloresDe(e.color.de === 'suyo' ? e.color.hex : negocio, con)
  const papel = e.fondo === 'noche' ? PAPEL_NOCHE : e.fondo === 'papel' ? PAPEL_CREMA[con] : elegido?.papel
  return {
    '--p-titulo': l.titulo.familia,
    '--p-titulo-peso': String(l.titulo.peso),
    '--p-titulo-aire': l.titulo.aire,
    '--p-titulo-renglon': String(l.titulo.renglon),
    '--p-titulo-escala': String(l.titulo.escala),
    '--p-titulo-caja': l.titulo.mayusculas ? 'uppercase' : 'none',
    '--p-texto': l.texto.familia,
    '--p-texto-ajuste': String(l.texto.ajuste ?? 'none'),
    '--p-r-tarjeta': `${f.tarjeta}px`,
    '--p-r-boton': `${f.boton}px`,
    '--p-r-campo': `${f.campo}px`,
    ...(elegido && {
      '--p-de': elegido.de,
      '--p-a': elegido.a,
      '--p-punto': elegido.punto,
      '--p-sobre-punto': elegido.sobrePunto,
      '--p-filo': elegido.filo,
      '--p-letra': elegido.letra,
    }),
    ...(papel && { '--p-papel': papel }),
  }
}
