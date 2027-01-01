// Una pantalla que se puede tocar sin navegador: los ganchos de React van de mentira y sólo se abren las piezas que se piden.
// Lo demás queda como está escrito, con sus `props`, y así se toca. El reloj es el de `mock.timers`. La usan las pruebas.
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const REACT = JSON.stringify(createRequire(import.meta.url).resolve('react'))

const GANCHOS = `import R from ${REACT}; export * from ${REACT}; export default R
  let yo = null, cambios = 0
  const celda = (haz) => (yo.celdas[yo.i] ??= haz(), yo.celdas[yo.i++])
  const cambio = (k, de) => !k.de || !de || de.some((x, i) => !Object.is(x, k.de[i]))
  const efecto = (f, de) => { const k = celda(() => ({})); if (cambio(k, de)) yo.luego.push(() => { k.suelta?.(); k.suelta = f() }); k.de = de }
  const mudar = (k, v) => { if (!Object.is(k.v, v)) { k.v = v; cambios++ } }
  export const useId = () => (yo ? celda(() => ({ id: 'id' + yo.i })).id : R.useId())
  export const useContext = (c) => (yo ? c._currentValue : R.useContext(c))
  export const useRef = (v) => (yo ? celda(() => ({ current: v })) : R.useRef(v))
  export const useState = (v) => { if (!yo) return R.useState(v); const k = celda(() => ({ v: typeof v === 'function' ? v() : v })); k.pon ??= (n) => mudar(k, typeof n === 'function' ? n(k.v) : n); return [k.v, k.pon] }
  export const useMemo = (f, de) => { if (!yo) return R.useMemo(f, de); const k = celda(() => ({})); if (cambio(k, de)) k.v = f(); k.de = de; return k.v }
  export const useCallback = (f, de) => (yo ? useMemo(() => f, de) : R.useCallback(f, de))
  export const useSyncExternalStore = (s, f, g) => { if (!yo) return R.useSyncExternalStore(s, f, f); efecto(() => s(() => void cambios++), [s]); return f() }
  export const useEffect = (f, de) => (yo ? efecto(f, de) : R.useEffect(f, de))
  export const useLayoutEffect = (f, de) => (yo ? efecto(f, de) : R.useLayoutEffect(f, de))
  /** Pone una pieza y la mantiene al día. \`abre\`: cuáles de adentro también se dibujan. */
  export function vivir(pieza, abre = []) {
    const vivas = new Map()
    let arbol = null, visto = -1
    const soltar = (v) => v.celdas.forEach((k) => k.suelta?.())
    const dibuja = () => {
      for (let vueltas = 0; ; vueltas++) {
        if (vueltas > 50) throw new Error('la pantalla no se asienta')
        visto = cambios
        const vistas = new Set(), luego = []
        const baja = (e, ruta) => {
          if (Array.isArray(e)) return e.map((x, i) => baja(x, ruta + '.' + (x?.key ?? i)))
          if (!e?.props) return e
          if (e.type?.$$typeof === Symbol.for('react.context')) {
            const antes = e.type._currentValue
            e.type._currentValue = e.props.value
            const children = baja(e.props.children, ruta + '>')
            e.type._currentValue = antes
            return { type: e.type, key: e.key, props: { ...e.props, children } }
          }
          if (typeof e.type !== 'function' || !(e.type === pieza || abre.includes(e.type.name))) return { type: e.type, key: e.key, props: { ...e.props, children: baja(e.props.children, ruta + '>') } }
          const suya = ruta + '/' + e.type.name + ':' + e.key
          vistas.add(suya)
          const v = vivas.get(suya) ?? { celdas: [], luego: [], i: 0 }
          vivas.set(suya, v)
          yo = v
          v.i = 0
          const sale = e.type(e.props)
          yo = null
          luego.push(...v.luego.splice(0))
          return baja(sale, suya)
        }
        arbol = baja(R.createElement(pieza), '')
        for (const [k, v] of vivas) if (!vistas.has(k)) (vivas.delete(k), soltar(v))
        luego.forEach((f) => f())
        if (visto === cambios) return arbol
      }
    }
    dibuja()
    return { arbol: () => (visto === cambios ? arbol : dibuja()), salir: () => (vivas.forEach(soltar), vivas.clear()) }
  }`

/** Los ganchos de arriba, y encima lo que cada prueba cambie de un módulo: `{ '~/momentos': 'export const momento = …' }`. Lo que no se diga queda como es. */
export const conGanchos = (cambia = {}) => ({
  name: 'con-ganchos',
  setup(b) {
    b.onResolve({ filter: /^react$/ }, (a) => (a.importer.includes('node_modules') || a.namespace === 'react' ? undefined : { path: 'react', namespace: 'react' }))
    b.onLoad({ filter: /.*/, namespace: 'react' }, () => ({ contents: GANCHOS, resolveDir: SRC }))
    for (const [cual, pone] of Object.entries(cambia)) {
      const suyo = path.join(SRC, cual.slice(2)), sinTs = (x) => x.replace(/\.tsx?$/, '')
      b.onResolve({ filter: new RegExp(`/${path.basename(cual)}$`) }, async ({ path: que, pluginData, ...a }) => {
        if (pluginData === 'de-verdad') return undefined
        const r = await b.resolve(que, { importer: a.importer, resolveDir: a.resolveDir, kind: a.kind, pluginData: 'de-verdad' })
        return sinTs(r.path) === suyo ? { path: r.path, namespace: 'cambiado', pluginData: pone } : r
      })
    }
    b.onLoad({ filter: /.*/, namespace: 'cambiado' }, (a) => ({ contents: `export * from 'de-verdad'\n${a.pluginData}`, resolveDir: path.dirname(a.path) }))
    b.onResolve({ filter: /^de-verdad$/ }, (a) => ({ path: a.importer }))
  },
})

/** Todas las piezas del árbol, de afuera hacia adentro. */
export function piezas(e, sale = []) {
  if (Array.isArray(e)) e.forEach((x) => piezas(x, sale))
  else if (e?.props) {
    sale.push(e)
    piezas(e.props.children, sale)
  }
  return sale
}
/** La señal de que se guardó que lleva la pantalla (ui/senal.tsx), sin dibujarla: lo que dice ahora, `deshace()`, `reintenta()` y `quita()`. */
export const senalDe = (viva) => piezas(viva.arbol()).find((e) => e.type?.name === 'Senal').props.de

/** Lo que se lee. Una cifra se lee como la dice el lector de pantalla. */
export function texto(e) {
  if (Array.isArray(e)) return e.map(texto).join('')
  if (typeof e === 'string' || typeof e === 'number') return String(e)
  return e?.props ? (e.props.lectura ? ` ${e.props.lectura} ` : typeof e.type === 'string' && /^(p|div|h\d|li|dt|dd)$/.test(e.type) ? ` ${texto(e.props.children)} ` : texto(e.props.children)) : ''
}
