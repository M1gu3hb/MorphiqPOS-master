import { useEffect, useLayoutEffect, useRef, useState } from 'react'

import { enDinero } from '~/data/restaurante'
import { momento, type MomentoId } from '~/momentos'
import { tomarLugar, useLlegar, type LugarDeCajas } from '~/site/lugar'
import * as r from '~/site/reglas-caja'
import type { CajaViva, Hecho, Reglas } from '~/site/reglas-caja'
import { claveDe } from '~/site/router'
import { cajaDe, sesion } from '~/site/sesion'
import { teclear } from '~/ui/entradas'

// LO QUE SE ESTÁ HACIENDO EN CAJAS: qué parte se ve, cuál está tocada, qué se escribe y qué se dijo. Cada cambio pasa por
// `hacer`: se guarda, suena, se anuncia y, si no se pudo, queda dicho por qué junto a lo que se tocó.

export type Parte = 'abrir' | 'retiros' | 'corte'
/** Junto a qué se dice: la cantidad grande, «Reintentar», algo de una caja (`de`: su id) o una regla (`de`: cuál). */
type Donde = { en: 'cifra' | 'guardar' } | { en: 'nombre' | 'quitar'; de: string } | { en: 'regla'; de: keyof Reglas }
/** `vez` cambia con cada intento: vuelve a temblar. */
export type NoSePudo = Donde & { tipo: 'no'; porque: string; vez: number }
export type Nota = { tipo: 'guardado' } | { tipo: 'quitada'; nombre: string; /** Lo que su último corte dejó en el cajón. */ quedaron?: string } | NoSePudo
type Bien = { suena?: MomentoId; nota?: Nota | null; /** Lo que oye el lector de pantalla. Vacío: nada. */ dicho?: string }

/** La cantidad fija y las de los turnos van en centavos; aquí se lee y se teclea en pesos. */
export const enPesos = (centavos: number) => centavos / 100
/** Las que se leen en grande; las demás van en su renglón. */
const EN_GRANDE: readonly (keyof Reglas)[] = ['retiroCentavos', 'cocina']
const CIFRA: Donde = { en: 'cifra' }
const ELEGIDO = '.ac-pie [aria-checked=true], .ac-pie [type=range]'
/** Lo que pide el buscador de la configuración: en qué parte vive y dónde queda el foco. */
export const LUGARES: Readonly<Record<LugarDeCajas, { parte: Parte; foco: string }>> = {
  monto: { parte: 'abrir', foco: ELEGIDO },
  // «Añadir caja» o, si ya no caben, el renglón que lo dice.
  cajas: { parte: 'abrir', foco: '.cj-pies > :first-child' },
  colores: { parte: 'abrir', foco: '.cj-colores [tabindex="0"]' },
  retiros: { parte: 'retiros', foco: ELEGIDO },
  pagan: { parte: 'retiros', foco: '[data-regla=pagan] button' },
  cancela: { parte: 'retiros', foco: '[data-regla=cancela] button' },
  cocina: { parte: 'corte', foco: ELEGIDO },
  comision: { parte: 'corte', foco: '[data-regla=comision] input' },
  sale: { parte: 'corte', foco: '[data-regla=sale] button' },
  aCiegas: { parte: 'corte', foco: '[data-regla=aCiegas] button' },
}

/** «Retiros y corte» es de esta misma pantalla: la flecha de atrás regresa a las cajas. */
function parteDeAqui(): Parte {
  const cual = (history.state as { cajas?: unknown } | null)?.cajas
  return cual === 'retiros' || cual === 'corte' ? cual : 'abrir'
}

export function useEstado() {
  const negocio = r.useCajas()
  const { cajas, reglas } = negocio
  const [pedido] = useState(() => tomarLugar(LUGARES))
  const [parte, setParte] = useState(() => (pedido ? LUGARES[pedido].parte : parteDeAqui()))
  // Los colores son de una: se abre la primera.
  const [tocada, setTocada] = useState<string | null>(() => (pedido === 'colores' ? (cajas[0]?.id ?? null) : null))
  const [nota, setNota] = useState<Nota | null>(null)
  const [dicho, setDicho] = useState('')
  /** La cantidad que se teclea. `nueva`: la primera tecla empieza otra. Sin ella, no hay teclado. */
  const [escrita, setEscrita] = useState<{ texto: string; nueva: boolean } | null>(null)
  /** El nombre que se escribe. */
  const [nombre, setNombre] = useState<string | null>(null)
  const vez = useRef(0)

  const suya = cajas.find((c) => c.id === tocada)
  const sola = cajas.length === 1
  /** De quién es el monto que se ve: de la tocada, o de la única si tiene el suyo. Sin ella, de todas. */
  const deUna = sola ? cajas.find((c) => c.montoCentavos !== undefined) : suya
  const pesos = enPesos(parte === 'retiros' ? reglas.retiroCentavos : (deUna?.montoCentavos ?? negocio.montoCentavos))

  useLlegar(pedido ? LUGARES[pedido].foco : undefined)
  // Se llegó directo a «Retiros y corte»: la flecha de atrás también regresa a las cajas.
  useEffect(() => {
    if (pedido && LUGARES[pedido].parte !== 'abrir') history.pushState({ ...(history.state as object | null), cajas: LUGARES[pedido].parte }, '', location.href)
  }, [pedido])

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
  /** El nombre de la que se tocó con el teclado, o de la que se acaba de añadir: ésta, lista para escribirle encima. */
  const enfoca = useRef<{ encima: boolean } | null>(null)
  useLayoutEffect(() => {
    const como = enfoca.current
    enfoca.current = null
    const campo = tocada && document.querySelector<HTMLInputElement>(`[data-caja="${tocada}"] input`)
    if (!campo || !como) return
    campo.focus({ preventScroll: true })
    if (como.encima) campo.select()
    campo.closest('li')?.scrollIntoView({ block: 'nearest' })
  }, [tocada])

  // Lo mismo dos veces también se anuncia.
  const decir = (texto: string) => texto && setDicho((ya) => (ya === texto ? `${texto}\u00a0` : texto))
  const no = (porque: string, donde: Donde = CIFRA) => {
    momento('atencion')
    setNota({ ...donde, tipo: 'no', porque, vez: ++vez.current })
    return undefined
  }
  /** Se está corrigiendo: el motivo se quita. */
  const callar = () => setNota((n) => (n?.tipo === 'no' ? null : n))
  /** Hace un cambio. Contesta lo que se hizo, o nada si no se pudo. */
  const hacer = (cambia: () => Hecho, { suena, nota: queda = { tipo: 'guardado' }, dicho: dice = 'Guardado' }: Bien = {}, donde?: Donde) => {
    const antes = r.cajasVivas()
    const h = cambia()
    if (!h.ok) return no(h.tiene && donde?.en === 'quitar' ? `${h.porque} Primero, su corte.` : h.porque, donde)
    const luego = r.cajasVivas()
    if (!luego.guardado) momento('error')
    else if (suena) momento(suena)
    if (luego === antes) callar()
    else {
      setNota(queda)
      decir(luego.guardando && dice === 'Guardado' ? 'Guardando' : dice)
    }
    return h
  }

  // ── La cantidad: se escribe aquí y sólo «Listo» la guarda. Irse a otra cosa la olvida ──
  const poner = (n: number): Hecho => {
    const centavos = Math.round(n * 100)
    if (parte === 'retiros') return r.ponerRegla('retiroCentavos', centavos)
    return deUna ? r.ponerMontoDeCaja(deUna.id, centavos) : r.ponerMonto(centavos)
  }
  const tecleada = escrita && !escrita.nueva && escrita.texto !== '' ? Number(escrita.texto) : null
  const dejarNombre = () => {
    if (nombre === null || !suya) return
    setNombre(null)
    if (nombre.trim() !== suya.nombre) ponerNombre(suya, nombre)
  }
  const ponerNombre = (c: CajaViva, texto: string) => hacer(() => r.nombrarCaja(c.id, texto), { suena: 'opcion', dicho: `Ahora se llama ${texto.trim()}` }, { en: 'nombre', de: c.id })

  // El nombre no tiene «Listo»: el que se escribía al salir de la pantalla se queda.
  const alSalir = useRef(() => {})
  alSalir.current = () => {
    if (nombre !== null && suya) r.nombrarCaja(suya.id, nombre)
  }
  useEffect(() => () => alSalir.current(), [])

  const ver = useRef<(p: Parte) => void>(() => {})
  ver.current = (p) => {
    if (p === parte) return
    setEscrita(null)
    dejarNombre()
    setParte(p)
    setTocada(null)
    setNota(null)
    scrollTo(0, 0)
    requestAnimationFrame(() => document.querySelector<HTMLElement>('.cj-cabeza h1')?.focus({ preventScroll: true }))
  }
  useEffect(() => {
    const atras = () => claveDe(location.pathname) === 'cajas' && ver.current(parteDeAqui())
    addEventListener('popstate', atras)
    return () => removeEventListener('popstate', atras)
  }, [])

  const al = {
    ir(p: Parte) {
      if (p === parte) return
      if (p === 'abrir') return history.back()
      history[parte === 'abrir' ? 'pushState' : 'replaceState']({ ...(history.state as object | null), cajas: p }, '', location.href)
      ver.current(p)
    },

    // ── Las cajas ──
    /** `null`: todas. `conTeclas`: se eligió con el teclado, y el foco pasa a su nombre. */
    elegir(id: string | null, conTeclas = false) {
      if (id === tocada) return
      setEscrita(null)
      momento('opcion')
      enfoca.current = conTeclas ? { encima: false } : null
      setTocada(id)
      // Al irse a otra, el nombre que no sirvió sigue dicho en la suya.
      setNota((n) => (n?.tipo === 'no' && n.en === 'nombre' && n.de === tocada ? n : null))
    },
    anadir() {
      setEscrita(null)
      const h = hacer(r.anadirCaja, { suena: 'agregar', nota: null, dicho: '' })
      if (!h?.id) return
      decir(`${r.cajasVivas().cajas.find((c) => c.id === h.id)?.nombre} añadida`)
      enfoca.current = { encima: true }
      setTocada(h.id)
    },
    quitar(c: CajaViva) {
      const dejado = cajaDe(sesion(), c.id).fondoDejado
      const quedaron = dejado ? `Ahí quedaron ${enDinero(dejado)}` : undefined
      const dice = `Se quitó ${c.nombre}`
      if (!hacer(() => r.quitarCaja(c.id), { suena: 'quitar', nota: { tipo: 'quitada', nombre: c.nombre, quedaron }, dicho: quedaron ? `${dice}. ${quedaron}` : dice }, { en: 'quitar', de: c.id })) return
      setNombre(null)
      setTocada(null)
      regresa.current = '.cj-quitada button'
    },
    pintar: (c: CajaViva, color: string) => void hacer(() => r.pintarCaja(c.id, color), { suena: 'opcion' }),
    mover(c: CajaViva, a: number) {
      if (a < 0 || a >= cajas.length) return
      hacer(() => r.moverCaja(c.id, a), { suena: 'paso', dicho: `${c.nombre}, lugar ${a + 1} de ${cajas.length}` })
    },
    deshacer() {
      const antes = r.cajasVivas().cajas
      const h = r.deshacerCajas()
      if (!h.ok) return no(h.porque)
      momento('deshacer')
      setNota(null)
      setNombre(null)
      setEscrita(null)
      decir('Deshecho')
      const { cajas: quedan } = r.cajasVivas()
      const vuelve = quedan.find((c) => !antes.some((x) => x.id === c.id))
      if (!quedan.some((c) => c.id === tocada)) setTocada(null)
      regresa.current = vuelve ? `[data-caja="${vuelve.id}"] .cj-fila` : ELEGIDO
    },
    reintentar() {
      if (hacer(r.reintentarGuardarCajas, { suena: 'opcion' }, { en: 'guardar' })) regresa.current = ELEGIDO
    },

    // ── Su nombre ──
    escribirNombre(texto: string) {
      callar()
      setNombre(texto)
    },
    dejarNombre,
    /** Entrar. Si no sirve, el campo se queda con lo escrito. */
    guardarNombre(): boolean {
      if (nombre !== null && suya && nombre.trim() !== suya.nombre && !ponerNombre(suya, nombre)) return false
      setNombre(null)
      return true
    },
    olvidarNombre() {
      setNombre(null)
      callar()
    },

    // ── La cantidad ──
    /** Una de las que están a un toque. `null`: como todas. */
    cantidad(n: number | null) {
      setEscrita(null)
      hacer(() => (n === null && suya ? r.ponerMontoDeCaja(suya.id, null) : poner(n ?? 0)), { suena: 'opcion' })
    },
    teclear: () => setEscrita((e) => e ?? { texto: String(pesos), nueva: true }),
    pulsar(t: string) {
      setNota(null)
      setEscrita((e) => ({ texto: teclear(!e || (e.nueva && t !== 'borrar') ? '' : e.texto, t), nueva: false }))
    },
    listo() {
      if (escrita?.texto === '') return void no(parte === 'retiros' ? 'Escribe desde cuánto.' : 'Escribe con cuánto abre.')
      if (tecleada !== null && !hacer(() => poner(tecleada), { suena: 'opcion' })) return
      setEscrita(null)
      regresa.current = ELEGIDO
    },
    olvidarCantidad() {
      setEscrita(null)
      setNota(null)
      regresa.current = ELEGIDO
    },

    // ── Retiros y corte ──
    regla: <K extends keyof Reglas>(cual: K, valor: Reglas[K], { sigue, ...bien }: Bien & { sigue?: boolean } = {}) =>
      void hacer(() => r.ponerRegla(cual, valor, { sigue }), { suena: 'opcion', ...bien }, EN_GRANDE.includes(cual) ? CIFRA : { en: 'regla', de: cual }),
    callar,
  }
  return { ...negocio, parte, suya, sola, deUna, pesos, escrita, nombre, nota, dicho, al }
}
export type Estado = ReturnType<typeof useEstado>
