import { CATEGORIAS, type Categoria } from './menu'

// DATOS QUE ENTRAN Y SALEN (P12): una tabla en texto, la que Excel abre, guarda y copia. Al traer una carta, primero se dice qué es
// nuevo, qué cambia y qué se queda igual; lo que no se entiende no entra y dice por qué.

/** Dos nombres son el mismo aunque cambien los acentos, las mayúsculas o los espacios. */
export const llano = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim().toLowerCase()
/** Lo que separa: lo que más sale en el primer renglón. Lo copiado de Excel viene con tabuladores. */
function separa(texto: string) {
  const primero = texto.split(/\r?\n/, 1)[0] ?? ''
  return ['\t', ';', ','].map((s) => ({ s, n: primero.split(s).length })).reduce((a, b) => (b.n > a.n ? b : a)).s
}
export function leeTabla(texto: string): string[][] {
  const limpio = texto.replace(/^\ufeff/, '')
  const entre = separa(limpio)
  const filas: string[][] = []
  let fila: string[] = []
  let celda = ''
  let comillas = false
  const cierra = () => {
    fila.push(celda.trim())
    celda = ''
  }
  for (let i = 0; i < limpio.length; i++) {
    const l = limpio[i]!
    if (comillas) {
      if (l !== '"') celda += l
      else if (limpio[i + 1] === '"') celda += limpio[++i]
      else comillas = false
    } else if (l === '"' && !celda.trim()) comillas = true
    else if (l === entre) cierra()
    else if (l === '\n') {
      cierra()
      filas.push(fila)
      fila = []
    } else if (l !== '\r') celda += l
  }
  cierra()
  filas.push(fila)
  return filas.filter((f) => f.some(Boolean))
}
/** Lo que empieza como fórmula, Excel lo correría: va con apóstrofo. */
const enCelda = (v: string | number) => {
  const t = typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v)
  return /[",\n\r;]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t
}
/** Con su marca al inicio, para que Excel lea bien los acentos. */
export const escribeTabla = (filas: readonly (readonly (string | number)[])[]) => `\ufeff${filas.map((f) => f.map(enCelda).join(',')).join('\r\n')}\r\n`

export type DeCarta = Readonly<{ nombre: string; precio: number; categoria: Categoria }>
export type QueCambia = DeCarta & Readonly<{ id: string; antes: number }>
export type NoEntra = Readonly<{ renglon: number; nombre: string; porque: string }>
export type Traida = Readonly<{ ok: true; nuevos: readonly DeCarta[]; cambian: readonly QueCambia[]; iguales: readonly DeCarta[]; noEntran: readonly NoEntra[] }>
const COLUMNAS = { nombre: /^(nombre|platillo|producto|articulo|descripcion)$/, precio: /^(precio|precio venta|costo al publico|importe|\$)$/, categoria: /^(categoria|seccion|tipo|grupo|familia)$/ } as const
/** Lo más que se lee de una vez. */
const TOPE = 2000

/** «$1,250.50» en pesos, exacto al centavo. Nulo si no es un precio. */
function precioDe(t: string): number | null {
  const limpio = t.replace(/[$\s]|mxn/gi, '').replace(/,(?=\d{3}(\D|$))/g, '').replace(',', '.')
  if (!/^\d+(\.\d+)?$/.test(limpio)) return null
  const centavos = Math.round(Number(limpio) * 100)
  return centavos > 0 && centavos < 100_000_000 ? centavos / 100 : null
}
/** Cómo se llama cada sección, y cuál es. */
export type Secciones = ReadonlyMap<string, Categoria>
const SECCIONES: Secciones = new Map(CATEGORIAS.flatMap((c) => [[llano(c.nombre), c.id], [c.id, c.id]] as const))

export function leeCarta(texto: string, carta: readonly { id: string; nombre: string; precio: number; categoria: Categoria }[], secciones = SECCIONES): Traida | Readonly<{ ok: false; porque: string }> {
  const filas = leeTabla(texto)
  const cabeza = filas[0]?.map(llano) ?? []
  const en = (cual: keyof typeof COLUMNAS) => cabeza.findIndex((c) => COLUMNAS[cual].test(c))
  const [nombre, precio, seccion] = [en('nombre'), en('precio'), en('categoria')]
  if (nombre < 0 || precio < 0) return { ok: false, porque: 'Falta el primer renglón con Nombre y Precio.' }
  if (filas.length < 2) return { ok: false, porque: 'No trae ningún platillo.' }
  if (filas.length > TOPE) return { ok: false, porque: `Son más de ${TOPE.toLocaleString('es-MX')} renglones. Pártelo en dos.` }
  const hay = new Map(carta.map((p) => [llano(p.nombre), p]))
  const vistos = new Set<string>()
  const sale = { nuevos: [] as DeCarta[], cambian: [] as QueCambia[], iguales: [] as DeCarta[], noEntran: [] as NoEntra[] }
  filas.slice(1).forEach((f, i) => {
    const suyo = (f[nombre] ?? '').slice(0, 80)
    const no = (porque: string) => void sale.noEntran.push({ renglon: i + 2, nombre: suyo || `Renglón ${i + 2}`, porque })
    if (!suyo) return no('sin nombre')
    if (vistos.has(llano(suyo))) return no('está dos veces')
    vistos.add(llano(suyo))
    const cuesta = precioDe(f[precio] ?? '')
    if (cuesta === null) return no('sin precio')
    const ya = hay.get(llano(suyo))
    if (ya) return void (ya.precio === cuesta ? sale.iguales.push(ya) : sale.cambian.push({ id: ya.id, nombre: ya.nombre, categoria: ya.categoria, precio: cuesta, antes: ya.precio }))
    const dicha = f[seccion] ?? ''
    const categoria = secciones.get(llano(dicha))
    if (!categoria) return no(dicha ? `no hay sección ${dicha}` : 'sin sección')
    sale.nuevos.push({ nombre: suyo, precio: cuesta, categoria })
  })
  return { ok: true, ...sale }
}

// ─── El archivo ─────────────────────────────────────────────────────────────

export type Cosa = 'carta' | 'clientes' | 'ventas' | 'todo'
export type Archivo = Readonly<{ nombre: string; texto: string; tipo: string }>
type Tabla = readonly (readonly (string | number)[])[]
const hoy = () => new Date().toLocaleDateString('en-CA')
/** Lo que se descarga: una tabla para Excel, o el respaldo con todas. */
export function enArchivo(cosa: Cosa, tablas: Readonly<Partial<Record<Exclude<Cosa, 'todo'>, Tabla>>>): Archivo {
  if (cosa !== 'todo') return { nombre: `${cosa}-${hoy()}.csv`, texto: escribeTabla(tablas[cosa] ?? []), tipo: 'text/csv;charset=utf-8' }
  return { nombre: `respaldo-${hoy()}.json`, texto: JSON.stringify({ hecho: 'morphiqpos', version: 1, ...tablas }, null, 1), tipo: 'application/json' }
}
/** De un respaldo se trae su carta. */
function tablaDe(texto: string): string {
  if (!texto.trimStart().startsWith('{')) return texto
  try {
    const r = JSON.parse(texto) as { hecho?: unknown; carta?: unknown }
    if (r.hecho === 'morphiqpos' && Array.isArray(r.carta)) return escribeTabla(r.carta.filter(Array.isArray).map((f) => f.map(String)))
  } catch {
    // No es un respaldo: se lee como tabla y ahí se dice qué falta.
  }
  return texto
}
/** Lo más que pesa un archivo que se trae. */
const PESO = 2_000_000
/** Qué trae el archivo, comparado con la carta de ahora. */
export const revisa = (texto: string, ...con: Parameters<typeof leeCarta> extends [string, ...infer Demas] ? Demas : never): ReturnType<typeof leeCarta> =>
  texto.length > PESO ? { ok: false, porque: 'Pesa demasiado. Pártelo en dos.' } : leeCarta(tablaDe(texto), ...con)
