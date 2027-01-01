import { leerCara, type Guardado } from '../cara/estilos'

import type { Almacen } from './almacen'
import { DE_FABRICA_NEGOCIO, type Negocio } from './casa'
import { loQueSuma } from './libro'
import { leerPrograma } from './programa'
import * as S from './servidor'
import { alta, buscar, leer, type Encontrada, type TarjetaLeida } from './tarjetas'
import type { Contexto, Cuenta, Estado, Hecho, LoQueVio, No, Programa, Quien, R } from './tipos'
import { comoVa, loMio, publico, registro, type ComoVa, type LoMio, type PremioPublico, type Registro } from './vista'

// LA PUERTA. Las pantallas sólo hablan con ella, con los nombres de la firma (firmas/FI.ts). Hoy contesta este aparato; el día del
// servidor se cambia este archivo y ninguna pantalla se entera.

const FALLO: No = { ok: false, porque: 'fallo' }
const SIN_RED: No = { ok: false, porque: 'sin-red' }

/** Un cambio: con internet, con el candado puesto, y si no se pudo guardar no pasó nada. */
async function manda<T>(a: Almacen, f: (e: Estado, sesion: string | null) => { estado: Estado; r: T } | Promise<{ estado: Estado; r: T }>): Promise<T | No> {
  if (!a.entorno.hayRed()) return SIN_RED
  try {
    return await a.cambia(async (t) => {
      const { estado, r } = await f(t.estado, t.sesion)
      return [estado === t.estado ? t : { ...t, estado }, r] as const
    })
  } catch {
    return FALLO
  }
}

/** Lo que manda el cobro ya pasó en esta caja: no espera a que haya internet, y si no se pudo guardar lo dice (site/frecuentes-cobro.ts). */
const delCobro = (a: Almacen, f: (e: Estado) => Estado) =>
  a.cambia<void>((t) => {
    const estado = f(t.estado)
    return [estado === t.estado ? t : { ...t, estado }, undefined]
  })

export type DelNegocio = Readonly<{
  leer: (texto: string) => Promise<TarjetaLeida | No>
  buscar: (texto: string) => readonly Encontrada[]
  ver: (tarjeta: string) => LoMio | null
  cuentas: () => readonly Cuenta[]
  /** Lo que sumaría esa cuenta y, si no se puede, por qué: se dice antes de tocar. */
  previo: (p: { tarjeta: string; cuenta: string }) => Readonly<{ cuanto: number; no: No | null }>
  sumar: (p: { tarjeta: string; cuenta: string; lectura?: string; intento: string }) => Promise<R<Hecho>>
  aMano: (p: { tarjeta: string; cuanto: number; motivo: string; intento: string }, autoriza?: Quien | null) => Promise<R<Hecho>>
  canjear: (p: { tarjeta: string; premio: string; lectura?: string; vio: LoQueVio; intento: string }, autoriza?: Quien | null) => Promise<R<Hecho>>
  deshacer: (p: { movimiento: string; intento: string }, autoriza?: Quien | null) => Promise<R<Hecho>>
  anota: (c: Cuenta) => Promise<void>
  devolver: (p: { cuenta: string; queda: number }) => Promise<void>
  registro: () => readonly Registro[]
  comoVa: () => ComoVa | null
  guardar: (p: Programa) => Promise<R<{ ok: true }>>
  guardarCara: (g: Guardado) => Promise<R<{ ok: true }>>
}>

/** Un platillo de una cuenta por cobrar, que se va a llevar con su premio. */
export type EnCuenta = Readonly<{ mesa: number; linea: string; platillo: string }>
type Tomada = Promise<Readonly<{ ok: true; tarjeta: string }> | No>
/** Lo que usa quien atiende. Lo opcional sólo lo trae el servidor (datos/viva.ts): ahí buscar y tomar una tarjeta se esperan. */
export type DeAtender = Pick<DelNegocio, 'leer' | 'buscar' | 'ver' | 'cuentas' | 'previo' | 'sumar' | 'aMano' | 'canjear' | 'deshacer'> &
  Readonly<{
    /** Pide lo que se tecleó; `buscar` contesta lo último que llegó. */
    busca?: (texto: string) => void
    buscando?: boolean
    noBusco?: No
    /** La trae a la mano. Si está en Clientes y no tenía, se le hace. */
    trae?: (x: Pick<Encontrada, 'id' | 'sinTarjeta'>) => Tomada
    /** Viene por primera vez: queda en Clientes y con su tarjeta en la mano. */
    alta?: (datos: Readonly<{ nombre: string; telefono: string }>) => Tomada
    suelta?: () => void
    /** Usa un premio en una cuenta por cobrar: una pieza de ese platillo ya no se cobra. */
    enCuenta?: (p: Parameters<DelNegocio['canjear']>[0] & EnCuenta) => Promise<R<Hecho>>
    /** Lo que se le da para que vea la suya. */
    enlace?: (tarjeta: string) => Promise<Readonly<{ ok: true; enlace: string }> | No>
    /** Le da otro: el de antes deja de abrir en ese momento. Lo que lleva no cambia. */
    cambiaEnlace?: (tarjeta: string) => Promise<Readonly<{ ok: true }> | No>
  }>

export function puertaDelNegocio(a: Almacen, quien: Quien, unica = false): DelNegocio {
  const con = (autoriza: Quien | null = null): Contexto => ({ ahora: a.entorno.ahora(), quien, autoriza, unica, id: a.entorno.id })
  const { ahora } = a.entorno
  const e = () => a.foto().estado
  const dirige = quien.rol === 'duena'
  /** Cómo se supo de quién era lo dice la lectura, no la pantalla. */
  const comoDe = (est: Estado, tarjeta: string, lectura?: string) => {
    const l = est.lecturas.find((x) => x.id === lectura && x.tarjeta === tarjeta && x.quien === quien.id && ahora() < x.hasta)
    return l ? (l.fijo ? 'fijo' : 'codigo') : 'telefono'
  }
  return {
    leer: (texto) => manda(a, (est) => leer(est, texto, con())),
    buscar: (texto) => buscar(e(), texto, quien, ahora()),
    ver: (tarjeta) => loMio(e(), tarjeta, ahora()),
    cuentas: () => S.cuentasLibres(e(), ahora()),
    previo(p) {
      const q = e().cuentas.find((x) => x.folio === p.cuenta)
      return { cuanto: q ? loQueSuma(e().programa, q).cuanto : 0, no: S.puedeSumar(e(), p, con()) }
    },
    sumar: ({ lectura, ...p }) => manda(a, (est) => S.sumar(est, { ...p, como: comoDe(est, p.tarjeta, lectura) }, con())),
    aMano: (p, autoriza) => manda(a, (est) => S.aMano(est, p, con(autoriza))),
    canjear: (p, autoriza) => manda(a, (est) => S.canjear(est, p, con(autoriza))),
    deshacer: (p, autoriza) => manda(a, (est) => S.deshacer(est, p, con(autoriza))),
    // Cobrar no espera a esto ni se detiene por esto.
    anota: (c) => delCobro(a, (est) => (est.programa.encendido ? S.anotaCuenta(est, c) : est)),
    devolver: (p) => delCobro(a, (est) => S.devolver(est, p, con()).estado),
    registro: () => (dirige ? registro(e()) : []),
    comoVa: () => (dirige ? comoVa(e(), ahora()) : null),
    guardar: (p) => (dirige ? manda(a, (est) => ({ estado: { ...est, programa: leerPrograma(p) }, r: { ok: true as const } })) : Promise.resolve({ ok: false, porque: 'sin-permiso' })),
    async guardarCara(g) {
      if (!dirige) return { ok: false, porque: 'sin-permiso' }
      try {
        return await a.cambia((t) => [{ ...t, cara: leerCara(g) }, { ok: true as const }] as const)
      } catch {
        return FALLO
      }
    },
  }
}

export type ProgramaPublico = Pick<Programa, 'como' | 'conDescuento' | 'paraLlevar' | 'caduca' | 'fuera' | 'guardaDias'> & { visitas: Omit<Programa['visitas'], 'premios'>; puntos: Omit<Programa['puntos'], 'premios'>; premios: readonly { id: string; nombre: string; en: number }[] }
/** `falta`: todavía no se sabe si está abierta. */
export type Casa = Readonly<{ abierta: false; falta?: 'espera' | 'no-llega' } | { abierta: true; negocio: Negocio; cara: Guardado; programa: ProgramaPublico }>
/** Lo que ganó, sin lo que le cuesta al negocio. */
type Suyo = Omit<Hecho, 'gano'> & Readonly<{ gano: readonly PremioPublico[] }>
const suyo = (r: R<Hecho>): R<Suyo> => (r.ok ? { ...r, gano: r.gano.map(publico) } : r)
type Alta = Readonly<{ ok: true; nueva: boolean; sumo: R<Suyo> | null }>
export type DelCliente = Readonly<{
  casa: () => Casa
  /** El teléfono que ya comprobó (publico/). El servidor lo toma de su cookie: nunca de lo que mande la página. */
  comprobado: (telefono: string) => void
  mia: () => LoMio | null
  alta: (p: { nombre: string; intento: string; pase?: string }) => Promise<R<Alta>>
  ticket: (p: { pase: string; intento: string }) => Promise<R<Suyo>>
  borrar: () => Promise<R<{ ok: true }>>
  oye: (f: () => void) => () => void
}>
/** La misma tarjeta, abierta con el enlace que le dio el negocio (cliente/por-enlace.ts): sólo se ve. `mira`: la vuelve a pedir. */
export type PorEnlace = Pick<DelCliente, 'casa' | 'mia' | 'oye'> & Readonly<{ mira: () => void }>

export function puertaDelCliente(a: Almacen, negocio: Negocio = DE_FABRICA_NEGOCIO): DelCliente {
  const { ahora, id } = a.entorno
  let telefono: string | null = null
  const suya = (e: Estado, tel: string | null) => (tel ? e.tarjetas.find((t) => t.telefono === tel && !t.borrada) : undefined)
  const quien = () => telefono ?? a.foto().sesion
  return {
    casa() {
      const { estado: { programa: p }, cara } = a.foto()
      if (!p.encendido) return { abierta: false }
      const sin = <T extends { premios: unknown }>({ premios: _, ...resto }: T) => resto
      const { como, conDescuento, paraLlevar, caduca, fuera, guardaDias } = p
      return { abierta: true, negocio, cara, programa: { como, conDescuento, paraLlevar, caduca, fuera, guardaDias, visitas: sin(p.visitas), puntos: sin(p.puntos), premios: p[como].premios.map((x) => ({ id: x.id, nombre: x.nombre, en: x.en })) } }
    },
    comprobado: (t) => void (telefono = t),
    mia() {
      const { estado } = a.foto()
      const t = suya(estado, quien())
      return t ? loMio(estado, t.id, ahora()) : null
    },
    async alta({ nombre, intento, pase }) {
      const tel = quien()
      if (!tel) return { ok: false, porque: 'sin-comprobar' }
      if (!a.entorno.hayRed()) return SIN_RED
      try {
        return await a.cambia<R<Alta>>((t) => {
          const c = { ahora: ahora(), id }
          const { estado, r } = alta(t.estado, { nombre, telefono: tel }, c)
          if (!r.ok) return [t, r] as const
          const s = pase ? S.sumarConTicket(estado, { tarjeta: r.tarjeta, pase, intento: `${intento}-ticket` }, c) : null
          return [{ ...t, estado: s?.estado ?? estado, sesion: tel }, { ok: true as const, nueva: r.nueva, sumo: s && suyo(s.r) }] as const
        })
      } catch {
        return FALLO
      }
    },
    ticket: (p) =>
      manda(a, (e) => {
        const t = suya(e, quien())
        if (!t) return { estado: e, r: { ok: false as const, porque: 'sin-comprobar' as const } }
        const { estado, r } = S.sumarConTicket(e, { ...p, tarjeta: t.id }, { ahora: ahora(), id })
        return { estado, r: suyo(r) }
      }),
    async borrar() {
      const tel = quien()
      telefono = null
      try {
        return await a.cambia((t) => {
          const mia = suya(t.estado, tel)
          return [{ ...t, sesion: null, estado: mia ? S.borrar(t.estado, { tarjeta: mia.id }, { ahora: ahora() }).estado : t.estado }, { ok: true as const }] as const
        })
      } catch {
        return FALLO
      }
    },
    oye: a.oye,
  }
}
