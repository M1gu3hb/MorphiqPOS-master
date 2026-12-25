import { CATEGORIAS, type Categoria } from './menu'

// DATOS QUE ENTRAN Y SALEN (P12): una tabla en texto, la que Excel abre, guarda y copia. Al traer una carta, primero se dice qué es
// nuevo, qué cambia y qué se queda igual; lo que no se entiende no entra y dice por qué.

const sinAcentos = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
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
const SECCIONES = new Map(CATEGORIAS.flatMap((c) => [[sinAcentos(c.nombre), c.id], [c.id, c.id]] as const))

export function leeCarta(texto: string, carta: readonly { id: string; nombre: string; precio: number; categoria: Categoria }[]): Traida | Readonly<{ ok: false; porque: string }> {
  const filas = leeTabla(texto)
  const cabeza = filas[0]?.map(sinAcentos) ?? []
  const en = (cual: keyof typeof COLUMNAS) => cabeza.findIndex((c) => COLUMNAS[cual].test(c))
  const [nombre, precio, seccion] = [en('nombre'), en('precio'), en('categoria')]
  if (nombre < 0 || precio < 0) return { ok: false, porque: 'Falta el primer renglón con Nombre y Precio.' }
  if (filas.length < 2) return { ok: false, porque: 'No trae ningún platillo.' }
  if (filas.length > TOPE) return { ok: false, porque: `Son más de ${TOPE.toLocaleString('es-MX')} renglones. Pártelo en dos.` }
  const hay = new Map(carta.map((p) => [sinAcentos(p.nombre), p]))
  const vistos = new Set<string>()
  const sale = { nuevos: [] as DeCarta[], cambian: [] as QueCambia[], iguales: [] as DeCarta[], noEntran: [] as NoEntra[] }
  filas.slice(1).forEach((f, i) => {
    const suyo = (f[nombre] ?? '').slice(0, 80)
    const no = (porque: string) => void sale.noEntran.push({ renglon: i + 2, nombre: suyo || `Renglón ${i + 2}`, porque })
    if (!suyo) return no('sin nombre')
    if (vistos.has(sinAcentos(suyo))) return no('está dos veces')
    vistos.add(sinAcentos(suyo))
    const cuesta = precioDe(f[precio] ?? '')
    if (cuesta === null) return no('sin precio')
    const ya = hay.get(sinAcentos(suyo))
    if (ya) return void (ya.precio === cuesta ? sale.iguales.push(ya) : sale.cambian.push({ id: ya.id, nombre: ya.nombre, categoria: ya.categoria, precio: cuesta, antes: ya.precio }))
    const dicha = f[seccion] ?? ''
    const categoria = SECCIONES.get(sinAcentos(dicha))
    if (!categoria) return no(dicha ? `no hay sección ${dicha}` : 'sin sección')
    sale.nuevos.push({ nombre: suyo, precio: cuesta, categoria })
  })
  return { ok: true, ...sale }
}
