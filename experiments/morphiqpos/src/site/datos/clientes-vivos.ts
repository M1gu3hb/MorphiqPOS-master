import type { ClienteEnLista, ClientesEnPantalla, ClienteTocado, CuentaEnPantalla, FichaDeCliente } from '@morphiqpos/contracts'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'

import { comoTelefono, vinoHace, type Cliente } from '~/data/clientes'

import { alCambiarConexion, enLinea } from '../idavuelta'
import { personaActual, usePersona } from '../persona'
import type { DatosDeCliente, FichaEnPantalla, ListaDeClientes, SalioCliente } from './clientes'
import { comando } from './comandos/comando'
import { cuentaDe } from './comandos/mesas'
import { no, porQueNoLlega } from './contesta'
import { nombreDeMesa, useSesion, type Sesion } from './estado'
import { esDeGesto, NoSePudo } from './gesto'
import { FalloMotor, pedir } from './motor'
import { ponerCuenta, releer } from './ordenes-vivas'
import { enPesos } from './traducir'

// LOS CLIENTES, COMO LOS TIENE EL SERVIDOR. Aquí no se decide nada: quién ve el teléfono completo, si uno ya está y qué suma cada
// quien lo contesta él.
//
// · Se piden al abrir donde se ven, al volver a la pestaña o la conexión y después de cada cambio. Nunca por reloj.
// · Viven en memoria y mientras la misma persona siga dentro. Ni el nombre ni el teléfono se escriben en el aparato: por eso no van
//   en `sobre`, `si` ni `no` (datos/intentos.ts).

/** Se deja de teclear este rato antes de buscar (ms). */
const AL_TECLEAR = 250

/** Sube cada vez que algo cambió, o que se volvió a la pestaña: quien los esté enseñando los vuelve a pedir. */
let vez = 0
/** Los que ya se han visto, por su id: el de una cuenta casi siempre es uno de éstos. Son de quien los vio: a otra persona no le sirven. */
let vistos = new Map<string, Cliente>()
let losVio: string | undefined
function conocidos() {
  const yo = personaActual()?.id
  if (yo !== losVio) {
    losVio = yo
    vistos = new Map()
  }
  return vistos
}
const oyentes = new Set<() => void>()
function otraVez() {
  vez++
  oyentes.forEach((o) => o())
}
const alVolver = () => {
  if (!document.hidden) otraVez()
}
let habia = true
const alConectar = () => {
  const hay = enLinea()
  if (hay && !habia) alVolver()
  habia = hay
}
/** Mientras alguien los esté enseñando, y nada más. */
let dejar: (() => void) | undefined
function suscribir(o: () => void) {
  if (!dejar) {
    document.addEventListener('visibilitychange', alVolver)
    habia = enLinea()
    const sinConexion = alCambiarConexion(alConectar)
    dejar = () => {
      document.removeEventListener('visibilitychange', alVolver)
      sinConexion()
    }
  }
  oyentes.add(o)
  return () => {
    oyentes.delete(o)
    if (oyentes.size > 0) return
    dejar?.()
    dejar = undefined
  }
}
const useVez = () => useSyncExternalStore(suscribir, () => vez)
/** Lo que se guarda para enseñarlo, y de quién es. */
type De<T> = { de: string | undefined; que: T }

/** Alguien empieza, o se va: de lo que veía la persona de antes no queda nada. */
export function empezarClientes() {
  vistos = new Map()
  otraVez()
}

// ─── Leerlos ────────────────────────────────────────────────────────────────

function traducir({ telefono, termina, nota, gastadoCentavos, ultima, mesa, ...c }: ClienteEnLista): Cliente {
  const uno: Cliente = {
    ...c,
    telefono: telefono === null ? '' : comoTelefono(telefono),
    ...(telefono === null && termina !== null && { termina }),
    gasto: enPesos(gastadoCentavos ?? 0),
    ultima: ultima === null ? 'primera vez' : vinoHace(Date.parse(ultima)),
    ...(nota !== null && { nota }),
    ...(mesa !== null && { mesa }),
  }
  conocidos().set(uno.id, uno)
  return uno
}
/** Lo que contestó, si sigue la misma persona y sigue haciendo falta. */
async function leer<T, R>(ruta: 'clientes' | 'cliente', cuerpo: object, sirve: () => boolean, luego: (datos: T) => R): Promise<R | null> {
  const de = personaActual()?.id
  const { datos } = await pedir<T>(ruta, cuerpo)
  return sirve() && personaActual()?.id === de ? luego(datos) : null
}

const loDeTodos = ({ clientes, visitas, gastadoCentavos, mejores }: NonNullable<ClientesEnPantalla['suman']>) => ({ clientes, visitas, gasto: enPesos(gastadoCentavos), mejores: mejores.map(traducir) })
const NADIE: ListaDeClientes = { clientes: [], trayendo: true, faltanCifras: false }

/** `abierta`: sólo se piden mientras se ven. */
export function useClientes(texto: string, abierta = true): ListaDeClientes {
  const cual = useVez()
  const yo = usePersona()?.id
  const [{ de, que: lista }, ponLista] = useState<De<ListaDeClientes>>({ de: yo, que: NADIE })
  const turno = useRef(0)
  const busca = texto.trim()
  const buscado = useRef(busca)
  /** De cuándo son los totales que se ven. Buscando no vienen: si algo cambió, se piden aparte. */
  const sumado = useRef('')
  useEffect(() => {
    /** Sobre lo que ya se veía, si era de la misma persona. */
    const setLista = (cambia: (antes: ListaDeClientes) => ListaDeClientes) => ponLista((antes) => ({ de: yo, que: cambia(antes.de === yo ? antes.que : NADIE) }))
    if (!abierta) return setLista(() => NADIE)
    const esta = ++turno.current
    const ahora = `${yo} ${cual}`
    const pedirla = async (despuesDe?: string) => {
      const cuerpo = { ...(busca && { busca }), ...(despuesDe && { despuesDe }) }
      try {
        await leer('clientes', cuerpo, () => esta === turno.current, ({ clientes, siguiente, faltanCifras, suman }: ClientesEnPantalla) => {
          const son = clientes.map(traducir)
          if (suman) sumado.current = ahora
          setLista((antes) => ({
            clientes: despuesDe ? [...antes.clientes, ...son.filter((c) => !antes.clientes.some((x) => x.id === c.id))] : son,
            trayendo: false,
            faltanCifras,
            ...(suman ? { suman: loDeTodos(suman) } : antes.suman && { suman: antes.suman }),
            ...(siguiente !== null && { mas: () => pedirla(siguiente) }),
          }))
        })
        if (!busca || !sumado.current || sumado.current === ahora) return
        await leer('clientes', {}, () => esta === turno.current, ({ suman }: ClientesEnPantalla) => {
          sumado.current = ahora
          setLista((antes) => ({ ...antes, ...(suman && { suman: loDeTodos(suman) }) }))
        })
      } catch (e) {
        if (!(e instanceof FalloMotor)) throw e
        // Lo que ya se veía se sigue viendo; si no había nada, se dice por qué.
        if (esta === turno.current) setLista((antes) => ({ ...antes, trayendo: false, porque: porQueNoLlega(e) }))
      }
    }
    // Lo tecleado espera a que se deje de teclear; al abrir, o si algo cambió, de una vez.
    const espera = busca === buscado.current ? 0 : AL_TECLEAR
    buscado.current = busca
    const reloj = window.setTimeout(() => void pedirla(), espera)
    return () => {
      window.clearTimeout(reloj)
      turno.current++
    }
  }, [busca, abierta, cual, yo])
  return de === yo ? lista : NADIE
}

function comoFicha({ pide, ultimasVisitas, mismoTelefono, alta: _alta, ...c }: FichaDeCliente): FichaEnPantalla {
  return {
    ...traducir(c),
    pide,
    ultimasVisitas: ultimasVisitas.map(({ cuentaId, cuando, folio, gastadoCentavos, dice }) => ({ id: cuentaId, cuando: Date.parse(cuando), folio, gasto: enPesos(gastadoCentavos), dice })),
    mismoTelefono: mismoTelefono.map(({ id, nombre, visitas }) => ({ id, nombre, visitas })),
  }
}
/** Lo completo de uno. Mientras llega, lo que dice la lista. */
export function useFicha(id: string | undefined): FichaEnPantalla | Cliente | undefined {
  const cual = useVez()
  const yo = usePersona()?.id
  const [ficha, setFicha] = useState<De<FichaEnPantalla>>()
  useEffect(() => {
    if (id === undefined) return
    let vivo = true
    leer('cliente', { cliente: id }, () => vivo, (datos: FichaDeCliente) => setFicha({ de: yo, que: comoFicha(datos) })).catch((e: unknown) => {
      if (!(e instanceof FalloMotor)) throw e
    })
    return () => void (vivo = false)
  }, [id, cual, yo])
  return id === undefined ? undefined : ficha?.de === yo && ficha?.que.id === id ? ficha.que : conocidos().get(id)
}

/** El de la cuenta de esa mesa. Si aquí no se ha visto, se pide sólo a él. `s`: la de cuando se tocó «Cobrar» (datos/clientes.ts). */
export function useClienteDeMesa(n: number, s?: Sesion): Cliente | null {
  const deAhora = useSesion()
  const id = (s ?? deAhora).cuentas?.[n]?.de.clienteId ?? null
  const cual = useVez()
  const yo = usePersona()?.id
  const [, setLlego] = useState(0)
  useEffect(() => {
    if (id === null || conocidos().has(id)) return
    let vivo = true
    leer('clientes', { cliente: id }, () => vivo, ({ clientes }: ClientesEnPantalla) => {
      clientes.forEach(traducir)
      setLlego((x) => x + 1)
    }).catch((e: unknown) => {
      if (!(e instanceof FalloMotor)) throw e
    })
    return () => void (vivo = false)
  }, [id, cual, yo])
  return (id !== null && conocidos().get(id)) || null
}

// ─── Lo que se le pide al servidor ──────────────────────────────────────────

const luego = () => {
  vistos = new Map()
  otraVez()
}
/** Lo mismo, y las cuentas que se están viendo: la suya pudo ser una. */
const conCuentas = async () => {
  luego()
  await releer()
}
type Oye = (datos: unknown) => void
const cuerpoDe = ({ nombre, telefono, nota }: Partial<DatosDeCliente>) => ({ ...(nombre !== undefined && { nombre }), ...(telefono !== undefined && { telefono: telefono || null }), ...(nota !== undefined && { nota }) })
const conPermiso = (aunqueYaEste: boolean) => (aunqueYaEste ? ({ aunqueYaEste: true } as const) : {})

const anadir = /* @__PURE__ */ comando('altaCliente', {
  ruta: 'anadir-cliente',
  nombre: 'cliente.anadir',
  arma: (datos: DatosDeCliente, aunqueYaEste: boolean, oye: Oye) => ({ sobre: 'nuevo', cuerpo: { ...cuerpoDe(datos), ...conPermiso(aunqueYaEste) }, si: 'El cliente nuevo ya está en la lista', no: 'El cliente no se guardó', contesta: oye }),
  luego,
})
const cambiar = /* @__PURE__ */ comando('corregirCliente', {
  ruta: 'corregir-cliente',
  nombre: 'cliente.corregir',
  arma: (id: string, cambio: Partial<DatosDeCliente>, aunqueYaEste: boolean) => ({ sobre: id, cuerpo: { cliente: id, ...cuerpoDe(cambio), ...conPermiso(aunqueYaEste) }, si: 'El cliente se corrigió', no: 'El cliente no se corrigió' }),
  luego,
})
const unir = /* @__PURE__ */ comando('unirClientes', {
  ruta: 'unir-clientes',
  nombre: 'cliente.unir',
  arma: (queda: string, seVa: string) => ({ sobre: seVa, cuerpo: { queda, seVa }, si: 'Las dos fichas se unieron', no: 'Las fichas no se unieron' }),
  luego: conCuentas,
})
const borrar = /* @__PURE__ */ comando('borrarCliente', {
  ruta: 'borrar-cliente',
  nombre: 'cliente.borrar',
  arma: (id: string) => ({ sobre: id, cuerpo: { cliente: id }, si: 'El cliente se borró', no: 'El cliente no se borró' }),
  luego: conCuentas,
})
/** La cuenta viene en la respuesta: se ve ya, sin volver a pedirla. Si sólo se supo después que sí pasó, se vuelve a leer. */
let seVe = false
const enSuCuenta = (datos: unknown) => {
  ponerCuenta(datos as CuentaEnPantalla)
  seVe = true
}
const alDia = () => {
  const ya = seVe
  seVe = false
  return ya ? undefined : releer()
}
const EN_LA_CUENTA = (n: number) => ({ sobre: String(n), si: `El cliente de la cuenta de ${nombreDeMesa(n)} se guardó`, no: `El cliente de la cuenta de ${nombreDeMesa(n)} no se guardó` })
export const ponerCliente = /* @__PURE__ */ comando('ponerCliente', {
  ruta: 'cliente-de-la-cuenta',
  nombre: 'cuenta.poner_cliente',
  arma: (n: number, id: string | null) => {
    const dice = EN_LA_CUENTA(n)
    return { ...dice, cuerpo: { cuentaId: cuentaDe(n, dice.no), clienteId: id }, contesta: enSuCuenta }
  },
  luego: alDia,
})
const nuevo = /* @__PURE__ */ comando('clienteNuevoEnLaCuenta', {
  ruta: 'cliente-nuevo-en-la-cuenta',
  nombre: 'cuenta.cliente_nuevo',
  arma: (n: number, datos: DatosDeCliente, aunqueYaEste: boolean) => {
    const dice = EN_LA_CUENTA(n)
    return { ...dice, cuerpo: { cuentaId: cuentaDe(n, dice.no), ...cuerpoDe(datos), ...conPermiso(aunqueYaEste) }, contesta: enSuCuenta }
  },
  luego: alDia,
})

// ─── Hacerlo ────────────────────────────────────────────────────────────────

/** De quién es ese teléfono. Nulo si no se alcanzó a saber. */
async function deQuien(telefono: string, menos?: string): Promise<Cliente | null> {
  try {
    return (await leer('clientes', { busca: telefono }, () => true, ({ clientes }: ClientesEnPantalla) => clientes.filter((c) => c.id !== menos).map(traducir)[0])) ?? null
  } catch (e) {
    if (e instanceof FalloMotor) return null
    throw e
  }
}
/** Lo hace y contesta cómo salió. Si ese teléfono ya es de alguien, dice de quién. */
async function salio(hacer: () => Promise<string>, telefono?: string, menos?: string): Promise<SalioCliente> {
  const de = personaActual()?.id
  try {
    const id = await hacer()
    return personaActual()?.id === de ? { ok: true, id } : no('Cambió la persona.')
  } catch (e) {
    if (!esDeGesto(e)) throw e
    const yaEs = e instanceof NoSePudo && e.regla === 'CLIENTE_YA_ESTA' && telefono ? await deQuien(telefono, menos) : null
    return { ...no(e.detalle), ...(yaEs && { yaEs }) }
  }
}

export const altaCliente = (datos: DatosDeCliente, aunqueYaEste = false) =>
  salio(async () => {
    let id = ''
    await anadir(datos, aunqueYaEste, (dicho) => (id = (dicho as ClienteTocado).cliente))
    return id
  }, datos.telefono)
export const nuevoEnLaCuenta = (n: number, datos: DatosDeCliente, aunqueYaEste = false) => salio(() => nuevo(n, datos, aunqueYaEste).then(() => ''), datos.telefono)
export const corregirCliente = (id: string, cambio: Partial<DatosDeCliente>, aunqueYaEste = false) => salio(() => cambiar(id, cambio, aunqueYaEste).then(() => id), cambio.telefono, id)
export const unirClientes = (queda: string, seVa: string) => salio(() => unir(queda, seVa).then(() => queda))
export const borrarCliente = (id: string) => salio(() => borrar(id).then(() => id))
