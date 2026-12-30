import { useEffect, useMemo, useRef, useState } from 'react'

import { cuentaDe, enPorciento, renglonesDe, type Parte, type Puesto } from '~/data/cuenta-de-cien'
import type { Escena } from '~/maqueta/cuenta-lugares'
import { momento, type MomentoId } from '~/momentos'
import { esDeGesto } from '~/site/datos/gesto'
import { tomarLugar, useLlegar, type LugarDeVentas } from '~/site/lugar'
import * as v from '~/site/ventas'
import type { AjustesDeVenta, ConPin, FormaDePago, Hecho, Iva, VentasVivas } from '~/site/ventas'
import { pedirAutorizacion } from '~/ui/autorizar'

// LO QUE SE ESTÁ HACIENDO EN VENTAS Y COBRO (P03): qué parte se ve, qué puesto está tocado y qué se dijo. Todo se guarda solo,
// como en Cajas. El IVA se ve primero en el papel y se confirma; él y quién cobra piden el PIN de administración.

/** Junto a qué se dice: la respuesta grande, «Reintentar», las que se ofrecen o una forma de pago. */
type Donde = 'cifra' | 'guardar' | 'ofrecidas' | FormaDePago
/** `vez` cambia con cada intento: vuelve a temblar. */
export type NoSePudo = { tipo: 'no'; en: Donde; porque: string; vez: number }
export type Nota = { tipo: 'guardado'; dice?: string } | NoSePudo
type Bien = { suena?: MomentoId; en?: Donde; /** Lo que oye el lector de pantalla. Vacío: nada. */ dicho?: string }
/** Lo que se ve en el papel y todavía no se guarda. */
type Pendiente = Partial<Pick<AjustesDeVenta, 'iva' | 'cobran'>>

/** Lo que está puesto; con muchas propinas, su menú. */
const ELEGIDO = '.ac-pie :is([aria-checked=true], [type=range], .a-boton, .a-selector), .cj-reglas [data-regla=iva] button'
/** Apagada, lo único que hay es encenderla. */
const ENCENDER = '.ac-pie > .a-boton'
/** Lo que pide el buscador de la configuración: en qué parte vive y dónde queda el foco. */
export const LUGARES: Readonly<Record<LugarDeVentas, { parte: Parte; foco: string }>> = {
  propina: { parte: 'propina', foco: `.ac-pie [aria-checked=true], .ac-pie > .a-selector, ${ENCENDER}` },
  ofrecidas: { parte: 'propina', foco: `[data-regla=ofrecidas] input, ${ENCENDER}` },
  elige: { parte: 'propina', foco: `[data-regla=elige] button, ${ENCENDER}` },
  descuento: { parte: 'descuento', foco: `.ac-pie [type=range], ${ENCENDER}` },
  cobran: { parte: 'cobro', foco: '.ac-pie [aria-checked=true]' },
  formas: { parte: 'cobro', foco: '[data-regla=efectivo] button' },
  billetes: { parte: 'cobro', foco: '[data-regla=billetes] button' },
  terminal: { parte: 'cobro', foco: '[data-regla=terminal] button' },
  dividir: { parte: 'cobro', foco: '[data-regla=dividir] button' },
  iva: { parte: 'iva', foco: '[data-regla=iva] button' },
}

const mismoIva = (a: Iva, b: Iva) => a.puntosBase === b.puntosBase && (a.incluido === b.incluido || a.puntosBase === 0)
/** El número es el de verdad. Si no se sabe, va sin él; si no hay ninguna, no hay nada que decir. */
export const lasAbiertas = (n: number | null) => (n === null ? 'Las cuentas abiertas no cambian.' : n === 0 ? undefined : n === 1 ? 'La cuenta abierta no cambia.' : `Las ${n} cuentas abiertas no cambian.`)
/** Cómo se llama ese cambio de IVA: en su botón y en la hoja del PIN. */
export function cambioDeIva(de: Iva, a: Iva): { boton: string; que: string } {
  if (a.puntosBase === 0) return { boton: 'Quitar el IVA', que: 'Quitar el IVA' }
  const cuanto = `${enPorciento(a.puntosBase)} %`
  if (de.puntosBase === 0) return { boton: 'Encender el IVA', que: `Encender el IVA de ${cuanto}` }
  if (de.puntosBase !== a.puntosBase) return { boton: `Cambiar a ${cuanto}`, que: `Cambiar el IVA a ${cuanto}` }
  return a.incluido ? { boton: 'Ya lo trae', que: 'El precio ya trae el IVA' } : { boton: 'Sumar el IVA', que: 'Sumar el IVA al precio' }
}

function escenaDe(a: AjustesDeVenta, parte: Parte, puesto: Puesto): Escena {
  if (parte === 'propina') return { propina: cuentaDe(a, parte).propina }
  if (parte === 'iva') return { precio: true }
  if (parte === 'descuento') return { gafete: puesto === 'mesero' ? 'Mesero' : 'Caja' }
  return { formas: a.formasDePago }
}

export function useEstado(ventas: VentasVivas) {
  const [pedido] = useState(() => tomarLugar(LUGARES))
  const [parte, setParte] = useState<Parte>(() => (pedido ? LUGARES[pedido].parte : 'propina'))
  const [puesto, setPuesto] = useState<Puesto>('mesero')
  const [nota, setNota] = useState<Nota | null>(null)
  const [dicho, setDicho] = useState('')
  const [pendiente, setPendiente] = useState<Pendiente | null>(null)
  const vez = useRef(0)
  useLlegar(pedido ? LUGARES[pedido].foco : undefined)

  // ── A dónde va el foco cuando desaparece lo que lo tenía ──
  const regresa = useRef<string | null>(null)
  useEffect(() => {
    if (!regresa.current) return
    const a = regresa.current
    regresa.current = null
    requestAnimationFrame(() => {
      if (!document.activeElement || document.activeElement === document.body) document.querySelector<HTMLElement>(a)?.focus({ preventScroll: true })
    })
  })

  // Lo mismo dos veces también se anuncia.
  const decir = (texto: string) => texto && setDicho((ya) => (ya === texto ? `${texto}\u00a0` : texto))
  const no = (porque: string, en: Donde = 'cifra') => {
    momento('atencion')
    setNota({ tipo: 'no', en, porque, vez: ++vez.current })
  }
  /** Se está corrigiendo: el motivo se quita. */
  const callar = () => setNota((n) => (n?.tipo === 'no' ? null : n))
  const quedo = (dice?: string, dicho = 'Guardado') => {
    setNota({ tipo: 'guardado', dice })
    decir(dice ? `${dicho}. ${dice}` : dicho)
  }
  // Con el motor tarda: «Guardado» sólo cuando de verdad quedó, y sólo lo del último cambio.
  const envio = useRef(0)
  const enPantalla = useRef(true)
  useEffect(() => {
    enPantalla.current = true
    return () => void (enPantalla.current = false)
  }, [])
  const cuando = (va: Promise<boolean> | undefined, ya: () => void, en?: Donde) => {
    if (!va) return ya()
    const mio = ++envio.current
    setNota(null)
    va.then(
      (este) => este && mio === envio.current && ya(),
      (e: unknown) => {
        // Ya se fueron de aquí: lo dice un aviso (datos/vigia.ts).
        if (!enPantalla.current || !esDeGesto(e)) throw e
        // Sin red ya sale «No se guardó», con «Reintentar».
        if (mio === envio.current && (en === 'guardar' || v.ventasVivas()?.guardado !== false)) no(e.detalle || e.titulo, en)
      },
    )
  }
  /** Hace un cambio. Dice si se pudo. */
  const hacer = (cambia: () => Hecho, { suena = 'opcion', en, dicho: dice }: Bien = {}): boolean => {
    const antes = v.ventasVivas()
    const h = cambia()
    if (!h.ok) {
      no(h.porque, en)
      return false
    }
    const luego = v.ventasVivas()
    momento(luego?.guardado === false ? 'error' : suena)
    if (luego === antes) callar()
    else cuando(h.va, () => (dice === '' ? setNota({ tipo: 'guardado' }) : quedo(undefined, dice)), en)
    return true
  }
  /** Con el PIN de administración. Si se arrepiente en la hoja, el papel regresa a como estaba. */
  const conPin = async (que: string, se: Pendiente | null, intenta: (pin: string) => ConPin): Promise<boolean> => {
    if (se) setPendiente(se)
    const quien = await pedirAutorizacion({ que, de: 'administracion', siempre: true, intenta })
    setPendiente(null)
    regresa.current = ELEGIDO
    return quien !== null
  }

  const deshecho = () => {
    setNota(null)
    decir('Deshecho')
  }
  const al = {
    ir(p: Parte) {
      if (p === parte) return
      momento('opcion')
      setParte(p)
      setNota(null)
      setPendiente(null)
    },
    async deshacer() {
      let va: Promise<boolean> | undefined
      if (v.ventasVivas()?.deshacerPidePin) {
        if (!(await conPin('Deshacer el último cambio', null, v.deshacerVentasConPin))) return
      } else {
        const h = v.deshacerVentas()
        if (!h.ok) return no(h.porque)
        va = h.va
      }
      momento('deshacer')
      cuando(va, deshecho)
      regresa.current = ELEGIDO
    },
    reintentar() {
      if (hacer(v.reintentarGuardarVentas, { en: 'guardar' })) regresa.current = ELEGIDO
    },
    callar,

    // ── Propina ──
    propina: (porciento: number | null) => void hacer(() => v.ponerPropina(porciento)),
    ofrecer: (cual: number, porciento: number) => void hacer(() => v.ponerSugerida(cual, porciento), { en: 'ofrecidas' }),
    eligen: (quien: AjustesDeVenta['propina']['elige']) => void hacer(() => v.ponerQuienElige(quien)),
    encenderPropina() {
      if (hacer(v.encenderPropina, { suena: 'encender' })) regresa.current = ELEGIDO
    },

    // ── Descuento ──
    elegir(p: Puesto) {
      momento('opcion')
      setPuesto(p)
      setNota(null)
    },
    /** La barra ya dice cuánto al moverse. */
    tope: (porciento: number, sigue: boolean) => void hacer(() => v.ponerTope(puesto, porciento * 100, { sigue }), { suena: 'paso', dicho: '' }),
    encenderDescuentos() {
      if (hacer(v.encenderDescuentos, { suena: 'encender' })) regresa.current = ELEGIDO
    },

    // ── Cobro ──
    async cobran(quienes: AjustesDeVenta['cobran']) {
      if (quienes === ventas.cobran) return
      momento('opcion')
      setNota(null)
      if (await conPin(quienes === 'caja' ? 'Que sólo cobre la caja' : 'Que el mesero también cobre', { cobran: quienes }, (pin) => v.ponerQuienCobra(quienes, pin))) quedo()
    },
    forma: (f: FormaDePago, si: boolean) => void hacer(() => v.ponerForma(f, si), { suena: si ? 'encender' : 'apagar', en: f }),
    billetes: (anota: boolean) => void hacer(() => v.ponerBilletes(anota), { suena: anota ? 'encender' : 'apagar' }),
    terminal: (aparte: boolean) => void hacer(() => v.ponerTerminalAparte(aparte), { suena: aparte ? 'encender' : 'apagar' }),
    dividir: (como: AjustesDeVenta['alDividir']) => void hacer(() => v.ponerAlDividir(como)),

    // ── El IVA: se ve antes de guardarse ──
    verIva(que: Partial<Iva>) {
      const iva = { ...(pendiente?.iva ?? ventas.iva), ...que }
      momento(que.puntosBase === undefined ? 'opcion' : iva.puntosBase ? 'encender' : 'apagar')
      setNota(null)
      setPendiente(mismoIva(iva, ventas.iva) ? null : { iva })
    },
    async confirmarIva() {
      const iva = pendiente?.iva
      if (!iva) return
      // El número de antes de pedirlo: es el que se acaba de leer.
      const abiertas = lasAbiertas(ventas.cuentasAbiertas)
      if (await conPin(cambioDeIva(ventas.iva, iva).que, { iva }, (pin) => v.ponerIva(iva, pin))) quedo(abiertas)
    },
    dejarIva() {
      momento('cerrar')
      setPendiente(null)
      regresa.current = ELEGIDO
    },
  }

  const vistos = useMemo<VentasVivas>(() => ({ ...ventas, ...pendiente }), [ventas, pendiente])
  const renglones = useMemo(() => renglonesDe(vistos, parte, puesto), [vistos, parte, puesto])
  const escena = useMemo(() => escenaDe(vistos, parte, puesto), [vistos, parte, puesto])
  return { ventas, vistos, parte, puesto, nota, pendiente, dicho, renglones, escena, al }
}
export type Estado = ReturnType<typeof useEstado>
