// Un servidor de mentira con las reglas del de verdad que aquí importan (la clave de intento, una caja por aparato, el PIN
// de gerencia, la sesión) y una red que se puede cortar en cada punto. Lo usan las pruebas de la conexión con el motor.
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

export const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const REACT = createRequire(import.meta.url).resolve('react')

const GERENCIA = ['dueno', 'administrador', 'gerente']
const no = (codigo, mensaje, datos) => ({ ok: false, error: { codigo, mensaje, ...(datos && { datos }) }, correlationId: 'x' })
const si = (datos, reintento = false) => ({ ok: true, datos, correlationId: 'x', reintento })
const HTTP = { ENTRADA_INVALIDA: 400, IDEMPOTENCIA_REQUERIDA: 400, NO_AUTENTICADO: 401, SIN_PERMISO: 403, NO_ENCONTRADO: 404, IDEMPOTENCIA_CONFLICTO: 409, COMANDO_EN_CURSO: 409, REGLA_DE_NEGOCIO: 422, DEMASIADOS_INTENTOS: 429, ERROR_INTERNO: 500 }

/** `pines`: de quién es cada uno. Son de esta prueba y de nadie más. */
export function servidorDeMentira(pines) {
  const s = {
    pines,
    nombres: ['Barra', 'Salón'],
    fijos: [150_000, null],
    abiertas: [],
    /** Una acción sin freno de negocio: si llega dos veces, se hace dos veces. Es lo que orden y cobro no perdonan. */
    abonos: [],
    hechas: new Map(),
    /** Todo lo que llegó, en orden. */
    llego: [],
    malos: 0,
    ver(aparato, rol) {
      const deLaCaja = rol !== 'mesero'
      return {
        caja: null,
        abiertas: s.abiertas.map((a) => ({ id: a.id, lugar: a.lugar, nombre: s.nombres[a.lugar - 1], color: null, abrio: a.quien, abiertaEn: a.en, esDeOtroDia: !!a.ayer, esTuya: a.aparato === aparato, aparatoId: a.aparato, aparato: a.aparato, vieneDe: null, fondoCentavos: deLaCaja ? a.fondo : null })),
        orden: s.nombres.map((_, i) => i + 1),
        libres: s.nombres.flatMap((nombre, i) => (s.abiertas.some((a) => a.lugar === i + 1) ? [] : [{ lugar: i + 1, nombre, color: null, dejadoCentavos: null, delEquipoCentavos: null, abreConCentavos: s.fijos[i] }])),
        fondoFijoCentavos: null,
        reglas: null,
        ultimoCorte: null,
      }
    },
    abrir({ quien, rol, id }, aparato, { pinDeGerencia, ...cuerpo }, clave) {
      if (rol === 'cocina' || rol === 'almacen') return no('SIN_PERMISO', 'Tu puesto no tiene permiso para hacer esto.')
      if (!clave) return no('IDEMPOTENCIA_REQUERIDA', 'Falta la clave.')
      const huella = JSON.stringify(cuerpo)
      const previa = s.hechas.get(clave)
      if (previa) return previa.huella === huella ? si(previa.datos, true) : no('IDEMPOTENCIA_CONFLICTO', 'Los datos cambiaron a medio camino.')
      if (pinDeGerencia !== undefined && !GERENCIA.includes(s.pines[pinDeGerencia]?.rol)) {
        if (++s.malos > 3) return no('DEMASIADOS_INTENTOS', 'Demasiados intentos. Espera un momento.', { esperaSegundos: 300 })
        return no('REGLA_DE_NEGOCIO', 'Ese PIN no es de gerencia.', { regla: 'PIN_DE_GERENCIA_INVALIDO' })
      }
      if (rol === 'mesero' && pinDeGerencia === undefined) return no('REGLA_DE_NEGOCIO', 'Lo autoriza gerencia con su PIN.', { regla: 'PIN_DE_GERENCIA_REQUERIDO' })
      if (s.abiertas.some((a) => a.lugar === cuerpo.lugar || (a.aparato === aparato && !a.ayer))) return no('REGLA_DE_NEGOCIO', 'Esa caja no está libre: elige otra.', { regla: 'CAJA_YA_ABIERTA' })
      const datos = { cajaId: `u-${s.abiertas.length + 1}`, fondoCentavos: cuerpo.fondoCentavos }
      s.abiertas.push({ id: datos.cajaId, lugar: cuerpo.lugar, fondo: cuerpo.fondoCentavos, quien, aparato, en: new Date().toISOString() })
      s.hechas.set(clave, { huella, datos, de: id })
      return si(datos)
    },
  }
  return s
}

/** Un aparato: su cookie, lo que guarda y su red. `red`: `bien`; `noLlega`; `pierde` (llega y se pierde la respuesta); `cae` (500);
 * `{ espera }`: llega cuando se cumpla (`enElCamino`); `{ tarde }`: igual, pero aquí ya se dejó de esperar. */
export function aparato(nombre, servidor) {
  const local = new Map()
  const deLaPestana = new Map()
  const almacen = (m) => ({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k) })
  const a = {
    nombre,
    local,
    deLaPestana,
    sesion: null,
    hayRed: true,
    /** Cómo le va a cada ruta: `a.red['abrir-caja'] = 'pierde'`. Lo que no se diga, bien. */
    red: {},
    localStorage: almacen(local),
    sessionStorage: almacen(deLaPestana),
    mandadas: (ruta) => servidor.llego.filter((x) => x.aparato === nombre && x.ruta === ruta),
    async fetch(url, { headers, body }) {
      const ruta = url.replace('/api/motor/', '')
      // Si a algo de lo que va junto le va mal, no hay pulso: así cada cosa se pide sola y le pasa lo que diga su ruta.
      const juntas = ruta === 'pulso' && JSON.parse(body).pide.some((x) => a.red[x.accion]) ? 'noHay' : undefined
      const modo = a.red[ruta] ?? a.red.todo ?? juntas ?? 'bien'
      await new Promise((listo) => setImmediate(listo))
      if (modo === 'noLlega') throw new TypeError('sin red')
      if (modo?.espera) await modo.espera
      const cuerpo = JSON.parse(body)
      if (modo?.tarde) {
        const suya = a.sesion
        void modo.tarde.then(() => atender(ruta, cuerpo, headers, suya))
        throw new TypeError('se dejó de esperar')
      }
      servidor.llego.push({ aparato: nombre, ruta, cuerpo, clave: headers['idempotency-key'], cabeceras: headers })
      // `yaSalio`: contesta cuando quien lo mandó ya cerró su sesión.
      const r = modo === 'cae' ? no('ERROR_INTERNO', 'Algo falló de nuestro lado.') : modo === 'noHay' ? no('NO_ENCONTRADO', 'No existe.') : modo?.yaSalio ? no('NO_AUTENTICADO', 'Tu acceso cambió.') : atender(ruta, cuerpo, headers)
      if (modo === 'pierde') throw new TypeError('se perdió')
      return { status: r.ok ? 200 : (HTTP[r.error.codigo] ?? 422), headers: new Map([['date', new Date().toUTCString()]]), text: async () => JSON.stringify(r) }
    },
  }
  /** Lo de un tema (`conexion-mesas.mjs`): `{ nombre, roles, hace }`. Con `nombre` es un comando, y su clave se hace una vez. `seGuarda`: lo que contesta un reintento. */
  function deTema({ nombre, roles, hace, seGuarda = (datos) => datos }, quien, cuerpo, clave) {
    if (roles && !roles.includes(quien.rol)) return no('SIN_PERMISO', 'Tu puesto no tiene permiso para hacer esto.')
    if (nombre && !clave) return no('IDEMPOTENCIA_REQUERIDA', 'Falta la clave.')
    const huella = JSON.stringify(cuerpo)
    const previa = nombre && servidor.hechas.get(clave)
    if (previa) return previa.huella === huella ? si(previa.datos, true) : no('IDEMPOTENCIA_CONFLICTO', 'Los datos cambiaron a medio camino.')
    try {
      const datos = hace(cuerpo, quien, a.nombre)
      if (nombre) servidor.hechas.set(clave, { huella, datos: seGuarda(datos), de: quien.id })
      return si(datos)
    } catch (e) {
      if (e.codigo) return no(e.codigo, e.message, e.datos)
      if (!e.regla) throw e
      return no('REGLA_DE_NEGOCIO', e.message, { ...e.datos, regla: e.regla })
    }
  }
  function atender(ruta, cuerpo, headers, sesion) {
    if (ruta === 'entrar') {
      const quien = servidor.pines[cuerpo.pin]
      if (!quien) return ++servidor.malos > 3 ? no('DEMASIADOS_INTENTOS', 'Demasiados intentos.', { esperaSegundos: 300 }) : no('NO_AUTENTICADO', 'Ese PIN no es de nadie.')
      a.sesion = quien
    }
    if (ruta === 'salir') return ((a.sesion = null), si({}))
    if (!(sesion ?? a.sesion)) return no('NO_AUTENTICADO', 'La sesión terminó. Vuelve a entrar.')
    const { quien, rol, id } = sesion ?? a.sesion
    // Lo que la pantalla pregunta junto (datos/pulso.ts): cada cosa se anota también con su nombre, con `enPulso`.
    if (ruta === 'pulso') {
      const van = cuerpo.pide.map(({ accion, cuerpo: suyo, version }) => {
        servidor.llego.push({ aparato: nombre, ruta: accion, cuerpo: suyo, cabeceras: headers, enPulso: true })
        const r = atender(accion, suyo, {}, sesion)
        if (!r.ok) return { error: r.error }
        const nueva = JSON.stringify({ ...r.datos, ahora: undefined })
        return nueva === version ? { igual: true } : { version: nueva, datos: r.datos }
      })
      return si({ ahora: new Date().toISOString(), de: id, negocio: servidor.versionDelNegocio?.() ?? null, van })
    }
    const tema = servidor.temas?.[ruta]
    if (tema) return deTema(tema, sesion ?? a.sesion, cuerpo, headers['idempotency-key'])
    // Lo que cada tema le suma al servidor (conexion-orden-motor.mjs).
    const suyo = servidor.mas?.(ruta, cuerpo, { clave: headers['idempotency-key'], quien, rol, id, aparato: nombre })
    if (suyo) return suyo
    if (ruta === 'entrar' || ruta === 'sesion') return si({ id, nombre: quien, rol, negocio: servidor.mesas?.negocio?.nombre ?? 'Prueba', sucursal: 'Centro' })
    if (ruta === 'mesas') return si({ zonas: [], mesas: [{ id: 'm1', numero: 1, nombre: null, zonaId: null, capacidad: 4, forma: 'cuadrada', tamano: 'mediana', x: 0, y: 0, estado: 'libre', personas: 0, ocupadaDesde: null, atiende: null, unidaA: null, cuentaId: null, consumoCentavos: 0, cuentaEnMesa: false, reserva: null, fuera: null }] })
    if (ruta === 'caja') return rol === 'cocina' ? no('SIN_PERMISO', 'Tu puesto no tiene permiso para hacer esto.') : si(servidor.ver(nombre, rol))
    if (ruta === 'intento') {
      if (!['caja.abrir', 'pago.abonar', ...Object.values(servidor.temas ?? {}).map((t) => t.nombre)].includes(cuerpo.comando)) return no('ENTRADA_INVALIDA', '')
      const hecha = servidor.hechas.get(cuerpo.clave)
      return hecha && hecha.de !== id ? no('NO_ENCONTRADO', 'No se encontró.') : si({ paso: hecha?.de === id })
    }
    if (ruta === 'abonar') {
      const clave = headers['idempotency-key']
      const huella = JSON.stringify(cuerpo)
      const previa = servidor.hechas.get(clave)
      if (previa) return previa.huella === huella ? si({}, true) : no('IDEMPOTENCIA_CONFLICTO', 'Los datos cambiaron a medio camino.')
      if (servidor.pierdeLaCuenta) return no('REGLA_DE_NEGOCIO', 'La cuenta cambió.', { regla: 'TOTAL_DESACTUALIZADO' })
      servidor.abonos.push({ ...cuerpo, quien, clave })
      servidor.hechas.set(clave, { huella, datos: {}, de: id })
      return si({})
    }
    if (ruta === 'abrir-caja') return servidor.abrir(a.sesion, nombre, cuerpo, headers['idempotency-key'])
    return no('NO_ENCONTRADO', 'No existe.')
  }
  return a
}

/** Para `a.red[ruta]`: se queda en el camino. `await x.salio` es cuando ya iba, y `x.suelta()` la deja llegar. */
export function enElCamino(mas = {}) {
  let llega, iba
  const [espera, salio] = [new Promise((si) => (llega = si)), new Promise((si) => (iba = si))]
  const va = { ...mas, salio, detenida: true, suelta: () => ((va.detenida = false), llega()), get espera() { return iba(), espera } }
  return va
}

/** Espera a que pase, no un tiempo fijo: con la máquina cargada todo tarda más. Si no pasa, la comprobación que sigue dice qué había. */
export async function cuando(ya) {
  for (const tope = Date.now() + 20_000; !ya() && Date.now() < tope; ) await new Promise((r) => setTimeout(r, 5))
}

/** Lo que se junta antes de mandarse espera menos que esto (ms); lo que se quita solo y las vueltas del vigía, más. */
const SE_JUNTA = 1000
const VUELTAS_QUIETA = 40

/** Lo que el navegador tiene y Node no: lo justo para que la pantalla corra. Lo que no se nombra contesta sin hacer nada. */
const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'getAttribute' || k === 'getElementById' || k === 'querySelector' ? () => null : k === 'querySelectorAll' ? () => [] : nada), apply: () => nada, set: () => true, deleteProperty: () => true })
const conLoSuyo = (suyo) => new Proxy(function () {}, { get: (_, k) => (k in suyo ? suyo[k] : nada[k]), set: (_, k, v) => ((suyo[k] = v), true), apply: () => nada })

const enTexto = {
  name: 'en-texto',
  setup(b) {
    b.onResolve({ filter: /^react$/ }, (a) => (a.importer.includes('node_modules') || a.namespace === 'react' ? undefined : { path: 'react', namespace: 'react' }))
    b.onLoad({ filter: /.*/, namespace: 'react' }, () => ({ contents: `import R from ${JSON.stringify(REACT)}; export * from ${JSON.stringify(REACT)}; export default R; export const useSyncExternalStore = (s, f) => R.useSyncExternalStore(s, f, f)`, resolveDir: SRC }))
  },
}

/** La pantalla con el motor encendido. `abrir(aparato)` es abrir la página en él; otra vez, recargarla. `mas`: lo que además se saca. `react`: con
 *  `conGanchos()` (pantalla-viva.mjs) además se puede tocar. */
export async function pantallaConMotor(mas = '', { react = enTexto } = {}) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'conexion-'))
  const contents = `
    export * from '~/site/sesion'
    export * as sesionEntera from '~/site/sesion'
    export { prepararMotor, arrancarMotor } from '~/site/datos/vigia'
    export { servidor as puerta } from '~/site/datos/acceso-servidor'
    export { traerCajas } from '~/site/datos/cajas-vivas'
    export { gestoDe, conPin, NoSePudo, NoSeSabe } from '~/site/datos/gesto'
    export { hayDudas, hayQuePreguntar, revisar } from '~/site/datos/intentos'
    export { comando, estaConectada } from '~/site/datos/comandos/comando'
    export { Todavia } from '~/site/datos/todavia'
    export * as comandos from '~/site/datos/comandos/todos-para-pruebas'
    export { nombrarCaja } from '~/site/reglas-caja'
    export { asentar, cerrar, entrar, personaActual, salir, puerta as dondeVa } from '~/site/persona'
    import { createElement } from 'react'
    import { renderToStaticMarkup } from 'react-dom/server'
    import { AbrirCaja } from '~/routes/piezas/abrir-caja'
    export const abrirCaja = () => renderToStaticMarkup(createElement(AbrirCaja, { donde: 'cobrar', alSeguir() {} }))
    ${mas}`
  const archivo = path.join(dir, 'm.mjs')
  const TEMAS = ['mesas', 'orden', 'cocina', 'cobro', 'caja']
  const temas = { name: 'temas', setup: (b) => (b.onResolve({ filter: /todos-para-pruebas$/ }, () => ({ path: 'temas', namespace: 'temas' })), b.onLoad({ filter: /.*/, namespace: 'temas' }, () => ({ contents: TEMAS.map((t) => `export { ${t} } from '~/site/datos/comandos/${t}'`).join('\n'), resolveDir: SRC }))) }
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', keepNames: react !== enTexto, outfile: archivo, alias: { '~': SRC }, define: { __MOTOR__: 'true' }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, plugins: [react, temas], jsx: 'automatic', logLevel: 'error', banner: { js: "import { createRequire as traer } from 'node:module'; const require = traer(import.meta.url); const { ponReloj: setTimeout, quitaReloj: clearTimeout } = globalThis.RELOJ;" } })
  let serie = 0
  let ahora = null
  const usar = (a) => {
    ahora = a
  }
  /** Lo que está por pasar: lo que se está juntando y lo que va en camino. Lo que una prueba dejó en el camino (`enElCamino`) no, hasta que lo suelta. */
  const falta = new Map()
  const algoFalta = () => [...falta.values()].some((va) => !va?.detenida)
  const ponReloj = (f, ms, ...x) => {
    const t = globalThis.setTimeout(() => (falta.delete(t), f(...x)), ms)
    if (ms <= SE_JUNTA) falta.set(t)
    return t
  }
  const quitaReloj = (t) => (falta.delete(t), globalThis.clearTimeout(t))
  globalThis.RELOJ = { ponReloj, quitaReloj }
  const reloj = { setTimeout: (f, ms) => ponReloj(f, ms).unref(), clearTimeout: quitaReloj, setInterval: (f, ms) => setInterval(f, ms).unref(), clearInterval }
  globalThis.window = conLoSuyo({ ...reloj })
  globalThis.document = conLoSuyo({ hidden: false, visibilityState: 'visible' })
  globalThis.history = conLoSuyo({})
  for (const k of ['localStorage', 'sessionStorage']) Object.defineProperty(globalThis, k, { configurable: true, get: () => ahora[k] })
  Object.defineProperty(globalThis, 'navigator', { configurable: true, get: () => ({ get onLine() { return ahora.hayRed }, userAgent: '' }) })
  globalThis.fetch = (...x) => {
    const modo = ahora.red[String(x[0]).split('/').at(-1)] ?? ahora.red.todo
    const va = ahora.fetch(...x)
    falta.set(va, modo)
    void va.catch(() => undefined).then(() => falta.delete(va))
    return va
  }
  globalThis.BroadcastChannel = undefined
  return {
    /** Carga la página en ese aparato, con lo que tenga guardado. Las pruebas usan un aparato a la vez: `usar` lo cambia. */
    async abrir(a) {
      usar(a)
      const m = await import(`${pathToFileURL(archivo).href}?v=${++serie}`)
      m.prepararMotor()
      return m
    },
    usar,
    /** Hasta que no falta nada: se mandó lo que se juntaba, contestaron y se acomodó. Sirve también para ver que algo no se manda. */
    async quieta() {
      const tope = Date.now() + 20_000
      for (let van = 0; van < VUELTAS_QUIETA && Date.now() < tope; van = algoFalta() ? 0 : van + 1) await new Promise((r) => (algoFalta() ? setTimeout(r, 5) : setImmediate(r)))
    },
    cerrar: () => rm(dir, { recursive: true, force: true }),
  }
}

export const texto = (html) => html.replace(/<[^>]*role="img"[^>]*aria-label="([^"]*)"[^>]*>/g, ' $1 ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|\u00a0/g, ' ').replace(/\s+/g, ' ')
