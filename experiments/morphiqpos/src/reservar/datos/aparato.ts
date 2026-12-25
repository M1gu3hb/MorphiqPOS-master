import type { Entorno } from '~/portal/datos/almacen'

import { cobradorDeEjemplo, proveedorDeEjemplo, type Cobrador, type ProveedorDeEjemplo } from './cobrador'
import { caraDelPortal, CLAVE_RESERVAS, configDe, negocioDe, ZONA_DE_MUESTRA, type Config } from './config'
import { leerJson } from './disco'
import { entreDias, paredDe } from './fechas'
import { CLAVE_DEL_PISO, mapaDe, pisoDe, planoDe } from './plano'
import * as S from './servidor'
import type { Base, ConDinero, Ctx, Quien } from './servidor'
import type { Casa, Envio, Mia, Puerta, R } from './tipos'

// LA DEMOSTRACIÓN: contesta este mismo aparato. La página y el libro del restaurante escriben en el mismo lugar, con candado, y se
// enteran entre sí. Lo que en el servidor sería una cookie, aquí vive en este navegador.

export const CLAVE_LIBRO = 'morphiqpos-reservas-libro'
const CLAVE_APARATO = 'morphiqpos-reservas-aparato'
/** Lo menos que tarda una persona en llegar a escribir su teléfono. */
const DE_PERSONA = 1200

export type Accion<D, T> = (b: Base, c: Ctx, q: Quien, d: D) => { base: Base; sale: T }
export type Libro = Readonly<{
  lee: <D, T>(f: (b: Base, c: Ctx, d: D) => T, d: D) => T
  haz: <D, T>(f: Accion<D, T>, d: D, quien?: Quien) => Promise<T>
  ctx: () => Ctx
  alCambiar: (f: () => void) => () => void
}>

const esBase = (x: unknown): x is Base => !!x && typeof x === 'object' && Array.isArray((x as Base).reservas) && Array.isArray((x as Base).golpes)
export type Opciones = Readonly<{ entorno: Entorno; siembra?: (c: Ctx) => Base; /** La vista previa: lo que se está eligiendo, y siempre abierta. */ config?: () => Config }>

/** El libro de este aparato: lo leen y lo escriben la página, la vista previa y el punto de venta. */
export function abreLibro({ entorno: t, siembra, config }: Opciones): Libro {
  const oyen = new Set<() => void>()
  const avisa = () => oyen.forEach((f) => f())
  const ctx = (): Ctx => {
    const ahora = t.ahora()
    const pared = paredDe(ahora, ZONA_DE_MUESTRA)
    const mapa = mapaDe(t.disco)
    const c = config?.() ?? configDe(t.disco)
    return {
      ahora, pared, zona: ZONA_DE_MUESTRA, ajustes: c.ajustes, publicacion: c.publicacion, plano: planoDe(mapa), piso: pisoDe(t.disco, mapa, pared),
      azar: (n) => crypto.getRandomValues(new Uint8Array(n)),
      // El de verdad se comprueba con su proveedor. Éste sólo nota a quien llenó el campo escondido o llegó demasiado rápido.
      reto: (r) => {
        const x = /^ejemplo\.(\d{1,12})\.(.*)$/s.exec(r)
        return !!x && Number(x[1]) >= DE_PERSONA && x[2] === ''
      },
    }
  }
  const base = (c: Ctx): Base => {
    const g = leerJson(t.disco, CLAVE_LIBRO)
    return esBase(g) ? { ...S.BASE_VACIA, ...g } : (siembra?.(c) ?? S.BASE_VACIA)
  }
  t.oye((clave) => (clave === null || [CLAVE_LIBRO, CLAVE_RESERVAS, CLAVE_DEL_PISO, 'morphiqpos-mapa', 'morphiqpos-negocio', 'morphiqpos-portal'].includes(clave)) && avisa())
  return {
    ctx,
    lee(f, d) {
      const c = ctx()
      return f(base(c), c, d)
    },
    haz: (f, d, quien = { red: 'este-aparato', aparato: null }) =>
      t.candado(CLAVE_LIBRO, () => {
        const c = ctx()
        const antes = base(c)
        const { base: queda, sale } = f(antes, c, quien, d)
        if (queda !== antes) {
          t.disco.setItem(CLAVE_LIBRO, JSON.stringify(queda))
          avisa()
        }
        return sale
      }),
    alCambiar(f) {
      oyen.add(f)
      return () => void oyen.delete(f)
    },
  }
}

export async function mueveDinero(libro: Libro, cobrador: Cobrador, { mueve = [] }: ConDinero) {
  for (const m of mueve) await libro.haz(S.anotaDinero, { referencia: m.referencia, salio: await cobrador.mueve(m).catch(() => false) })
}

/** La puerta de la página, contestada por el libro de este aparato. */
export function creaPuerta(o: Opciones & { pagina: string }): Puerta & { proveedor: ProveedorDeEjemplo; libro: Libro } {
  const { entorno: t, pagina } = o
  const libro = abreLibro(o)
  const cobrador = cobradorDeEjemplo(t, pagina)
  /** Le pide al proveedor lo que haga falta y anota lo que contestó. */
  const dinero = (r: ConDinero) => mueveDinero(libro, cobrador, r)
  const proveedor = proveedorDeEjemplo(t, async (cuerpo, firma) => {
    const a = await cobrador.aviso(cuerpo, firma)
    if (a) await dinero(await libro.haz(S.avisaPago, a))
  })
  const quien = (): Quien => ({ red: 'este-aparato', aparato: t.disco.getItem(CLAVE_APARATO) })
  /** Sin internet no se manda nada: lo escrito se queda donde está. */
  const manda = async <T>(f: () => Promise<R<T>>): Promise<R<T>> => {
    if (!t.hayRed()) return { ok: false, porque: 'sin-red' }
    try {
      return await f()
    } catch {
      return { ok: false, porque: 'fallo' }
    }
  }
  let foto: { de: string; casa: Casa } | null = null
  const casa = (): Casa => {
    const c = libro.ctx()
    const cara = c.ajustes.cara ?? caraDelPortal(t.disco)
    const nueva = S.casa(c, { negocio: negocioDe(t.disco), cara })
    const de = JSON.stringify(nueva)
    if (foto?.de !== de) foto = { de, casa: nueva }
    return foto.casa
  }
  return {
    libro, proveedor, casa,
    alCambiar: libro.alCambiar,
    dias: async (p) => libro.lee(S.dias, p),
    horas: async (p) => libro.lee(S.horas, p),
    lugares: async (p) => libro.lee(S.lugares, p),
    conocido() {
      const q = quien()
      return libro.lee((b, c) => {
        const y = q.aparato && S.elAparato(b, c, q)
        return y ? { a: y.telefono.slice(-2), nombre: y.nombre } : null
      }, null)
    },
    olvidar: () => t.disco.removeItem(CLAVE_APARATO),
    codigo: (p) => manda<Envio>(() => libro.haz(S.mandaCodigo, p, quien())),
    comprobar: (p) =>
      manda<{ a: string }>(async () => {
        const r = await libro.haz(S.compruebaCodigo, p, quien())
        if (!r.ok) return r
        t.disco.setItem(CLAVE_APARATO, r.aparato)
        return { ok: true, a: r.a }
      }),
    apartar: (p) => manda<{ mia: Mia }>(() => libro.haz(S.aparta, p, quien())),
    mia: async (llave) => libro.lee(S.mia, { llave }),
    mias: async () => libro.haz(S.mias, null, quien()),
    cambiar: (p) => manda<{ mia: Mia }>(() => libro.haz(S.cambia, p, quien())),
    cancelar: (p) =>
      manda<{ mia: Mia }>(async () => {
        const r = await libro.haz(S.cancela, p, quien())
        if (!r.ok) return r
        await dinero(r)
        return { ok: true, mia: libro.lee(S.mia, { llave: p.llave }) ?? r.mia }
      }),
    pagar: (p) =>
      manda<{ url: string }>(async () => {
        const r = await libro.haz(S.preparaPago, p, quien())
        if (!r.ok) return r
        await Promise.all(r.cierra.map(cobrador.cierra))
        const { nombre } = casa().negocio
        const a = await cobrador.abre({ referencia: r.referencia, monto: r.monto, con: r.con, tipo: r.tipo, concepto: `Tu mesa en ${nombre}`, regresaA: `${pagina}#${p.llave}`, vence: r.vence })
        await dinero(await libro.haz(S.anotaSuyo, { referencia: r.referencia, suyo: a.suyo }))
        return { ok: true, url: a.url }
      }),
  }
}

/** Cuando el reloj de la muestra vuelve a empezar, lo que estaba a medias ya no cuenta. */
export function asienta(t: Entorno, antes: number) {
  const g = leerJson(t.disco, CLAVE_LIBRO)
  if (!esBase(g)) return
  const reservas = g.reservas.map((r) => (r.vence !== null && r.vence <= antes ? { ...r, vence: 0 } : r)).filter((r) => entreDias(r.dia, paredDe(antes, ZONA_DE_MUESTRA).dia) < 400)
  t.disco.setItem(CLAVE_LIBRO, JSON.stringify({ ...g, reservas, codigos: [], golpes: [] }))
}
