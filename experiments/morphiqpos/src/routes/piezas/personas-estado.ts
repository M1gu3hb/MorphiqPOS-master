import type { Rol as Puesto } from '@morphiqpos/contracts'
import { useEffect, useMemo, useRef, useState } from 'react'

import { abreCon, DADOS, haceSolo, PANTALLAS, SE_LLAMA, seDa, type DeDonde, type PuestoDado } from '~/data/puestos-del-equipo'
import type { EnLaCredencial } from '~/maqueta/credencial-pintada'
import { momento, type MomentoId } from '~/momentos'
import { MOTOR } from '~/site/datos/encendido'
import * as d from '~/site/datos/personas'
import type { Persona, PersonasVivas } from '~/site/datos/personas'
import { tomarLugar, useLlegar, type LugarDePersonas } from '~/site/lugar'
import { useCajas } from '~/site/reglas-caja'
import { claveDe } from '~/site/router'
import { useVentas } from '~/site/ventas'
import { pedirAutorizacion } from '~/ui/autorizar'

import { dejaImagen } from './personas-relevo'

// LO QUE SE ESTÁ HACIENDO EN PERSONAS (P10): a quién se ve, si se está añadiendo a alguien, si su PIN está a la vista y qué se
// dijo. Todo se guarda solo. Un puesto que manda, su PIN y ver un PIN piden el de quien lo hace.

type Donde = 'cifra' | 'nombre' | 'pin' | 'guardar'
export type NoSePudo = { tipo: 'no'; en: Donde; porque: string; vez: number }
export type Nota = { tipo: 'guardado'; dice?: string } | NoSePudo
export type Nueva = Readonly<{ nombre: string; puesto: PuestoDado }>
/** El PIN que está a la vista. `nuevo`: se acaba de dar y se puede escribir otro. */
export type ALaVista = Readonly<{ id: string; pin: string; nuevo: boolean }>

/** Lo que dura un PIN a la vista. */
export const DURA_EL_PIN = 10_000
/** Si la respuesta tarda más que esto, se dice que se está guardando (ms). */
const YA_TARDA = 500
/** El puesto más común. */
const DE_ENTRADA: PuestoDado = 'mesero'
const CREDENCIAL_NUEVA = 'nueva'
const EL_PIN_ES = 'El PIN es'
export const LUGARES: Readonly<Record<LugarDePersonas, { foco: string }>> = {
  'persona-nueva': { foco: '.ps-como' },
  puesto: { foco: '.ps-lista [aria-current=true], .ps-lista button' },
  pin: { foco: '.ps-lista [aria-current=true], .ps-lista button' },
}
/** En el teléfono, la lista y la persona son dos vistas. */
const esTelefono = () => matchMedia('(max-width: 699px)').matches
/** En el teléfono, la vista que se deja se va mientras llega la otra. */
const seQuita = (que: string, corre = 0) => esTelefono() && document.querySelectorAll<HTMLElement>(que).forEach((x) => dejaImagen(x, corre))
const enHistoria = () => (history.state as { persona?: string } | null)?.persona ?? null

export const enLista = (x: readonly string[]) => (x.length < 2 ? (x[0] ?? '') : `${x.slice(0, -1).join(', ')} y ${x[x.length - 1]}`)
export const loQueAbre = (abre: readonly (typeof PANTALLAS)[number][]) => (abre.length === PANTALLAS.length ? 'Abre todas las pantallas.' : !abre.length ? 'Todavía no tiene pantalla.' : `Abre ${enLista(abre.map((p) => SE_LLAMA[p]))}.`)

export function useEstado(vivas: PersonasVivas) {
  const [pedido] = useState(() => tomarLugar(LUGARES))
  const [elegida, setElegida] = useState<string | null>(null)
  const [nueva, setNueva] = useState<Nueva | null>(() => (pedido === 'persona-nueva' ? { nombre: '', puesto: DE_ENTRADA } : null))
  /** Sólo cuenta en el teléfono: se está viendo a alguien y no la lista. */
  const [viendo, setViendo] = useState(pedido === 'persona-nueva')
  const [vista, setVista] = useState<ALaVista | null>(null)
  const [nota, setNota] = useState<Nota | null>(null)
  const [dicho, setDicho] = useState('')
  /** Se está guardando, y ya se nota. */
  const [tarda, setTarda] = useState(false)
  const vez = useRef(0)
  useLlegar(pedido ? LUGARES[pedido].foco : undefined)

  const { personas } = vivas
  const persona = personas.find((p) => p.id === elegida) ?? personas[0]
  const ventas = useVentas()
  const cajas = useCajas()
  const de = useMemo<DeDonde>(() => {
    const t = ventas?.descuentos
    return {
      cobraElPiso: ventas?.cobran !== 'caja',
      descuentos: { activos: t?.activos ?? false, mesero: t?.topes.mesero.puntosBase ?? 0, cajero: t?.topes.cajero.puntosBase ?? 0 },
      retiroCentavos: cajas.reglas.retiroCentavos,
      cancela: cajas.reglas.cancela,
    }
  }, [ventas, cajas])

  // ── El PIN a la vista se tapa solo ──
  useEffect(() => {
    if (!vista) return
    const reloj = window.setTimeout(() => setVista(null), DURA_EL_PIN)
    return () => window.clearTimeout(reloj)
  }, [vista])
  const tapa = () => setVista(null)
  // Al taparse tampoco se queda en lo que se lee en voz alta.
  const aLaVista = vista !== null
  useEffect(() => {
    if (aLaVista) return () => setDicho((ya) => (ya.startsWith(EL_PIN_ES) ? '' : ya))
  }, [aLaVista])
  // Al irse a otra ventana, también.
  useEffect(() => {
    const esconde = () => document.hidden && tapa()
    document.addEventListener('visibilitychange', esconde)
    return () => document.removeEventListener('visibilitychange', esconde)
  }, [])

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

  // ── En el teléfono, «atrás» regresa a la lista ──
  const cierra = () => {
    if (viendo) seQuita('.ps-persona')
    setViendo(false)
    setNueva(null)
    tapa()
    regresa.current = '.ps-lista [aria-current=true], .ps-lista button'
  }
  const alAtras = useRef(cierra)
  alAtras.current = cierra
  useEffect(() => {
    const atras = () => claveDe(location.pathname) === 'personas' && enHistoria() === null && alAtras.current()
    addEventListener('popstate', atras)
    return () => removeEventListener('popstate', atras)
  }, [])
  const abre = (id: string) => {
    if (!viendo) seQuita('.ps > :is(.ps-cabeza, .ps-hueco, .ps-nota-lista)', -scrollY)
    setViendo(true)
    if (esTelefono() && enHistoria() === null) history.pushState({ ...(history.state as object | null), persona: id }, '', location.href)
    if (esTelefono()) scrollTo(0, 0)
  }
  const vuelve = () => (enHistoria() === null ? cierra() : history.back())

  const sigue = (id: string) => (d.personasVivas()?.personas ?? []).some((p) => p.id === id)
  const decir = (texto: string) => texto && setDicho((ya) => (ya === texto ? `${texto}\u00a0` : texto))
  const no = (porque: string, en: Donde = 'cifra') => {
    momento('atencion')
    setNota({ tipo: 'no', en, porque, vez: ++vez.current })
    // Hay que pensar otro: el campo no se tapa a la mitad.
    if (en === 'pin') setVista((v) => v && { ...v })
  }
  const callar = () => setNota((n) => (n?.tipo === 'no' ? null : n))
  const quedo = (dice?: string, suena: MomentoId = 'opcion') => {
    momento(d.personasVivas()?.guardado === false ? 'error' : suena)
    setNota({ tipo: 'guardado', dice })
    decir(dice ?? 'Guardado')
  }
  const ensena = (id: string, pin: string, nuevo: boolean) => {
    setVista({ id, pin, nuevo })
    decir(`${EL_PIN_ES} ${[...pin].join(' ')}`)
  }
  /** Espera lo que conteste; si se tarda, se nota. El segundo toque en lo mismo recibe la misma respuesta y ya no la vuelve a decir. */
  const dichas = useRef(new WeakSet<object>())
  const haciendo = useRef(0)
  async function espera<T extends object>(contesta: Promise<T>): Promise<T | null> {
    haciendo.current++
    const reloj = window.setTimeout(() => setTarda(true), YA_TARDA)
    const yaDicha = dichas.current.has(contesta)
    dichas.current.add(contesta)
    try {
      const h = await contesta
      return yaDicha ? null : h
    } finally {
      window.clearTimeout(reloj)
      haciendo.current--
      if (!haciendo.current) setTarda(false)
    }
  }
  /** Con el PIN de quien lo hace. Contesta lo que salió, o nulo si se arrepintió. */
  async function conMiPin<Mas>(que: string, intenta: (pin: string) => d.Hecho<Mas & { autorizo: string }>) {
    const salio: { h: (d.Salio<Mas> & { autorizo: string }) | null } = { h: null }
    haciendo.current++
    const quien = await pedirAutorizacion({
      que,
      de: 'tuyo',
      siempre: true,
      intenta: async (pin) => {
        const h = await intenta(pin)
        if (h.ok) salio.h = h
        return h
      },
    })
    haciendo.current--
    return quien ? salio.h : null
  }
  /** `pide`: ya se sabe que lleva el PIN de quien lo hace. Si no se sabía y el servidor dice que sí, se pide entonces. */
  async function haz<Mas>(pide: boolean, que: string, intenta: (pin?: string) => d.Hecho<Mas & { autorizo: string }>) {
    const h = pide ? null : await espera(intenta())
    return pide || (h && !h.ok && h.faltaPin) ? conMiPin(que, intenta) : h
  }
  /** Dice un PIN recién dado. Si se guardó pero no llegó, que le den otro. */
  const estrena = (id: string, corto: string, pin: string | null, dice: string) => {
    if (pin === null) return quedo(`${corto} ya está en el equipo, pero su PIN no llegó. Dale otro.`, 'atencion')
    ensena(id, pin, true)
    quedo(dice, 'encender')
  }

  // ── A quien se veía la dieron de baja en otro aparato ──
  const seVeia = useRef('')
  const falta = elegida !== null && !sigue(elegida)
  useEffect(() => {
    if (!falta) return void (seVeia.current = persona.corto)
    // Se está haciendo aquí: lo dice quien lo hizo.
    if (haciendo.current) return
    setElegida(null)
    tapa()
    if (viendo && esTelefono()) vuelve()
    no(`${seVeia.current} ya no está en el equipo.`)
  })

  const al = {
    ver(p: Persona) {
      momento('opcion')
      setElegida(p.id)
      setNueva(null)
      setNota(null)
      tapa()
      abre(p.id)
    },
    vuelve,
    callar,
    tapa,

    // ── Alguien nuevo ──
    empezar() {
      momento('abrir')
      setNueva({ nombre: '', puesto: DE_ENTRADA })
      setNota(null)
      tapa()
      abre(CREDENCIAL_NUEVA)
      requestAnimationFrame(() => document.querySelector<HTMLElement>('.ps-como')?.focus({ preventScroll: true }))
    },
    escribir(nombre: string) {
      callar()
      setNueva((n) => n && { ...n, nombre })
    },
    dejar() {
      momento('cerrar')
      if (esTelefono()) return vuelve()
      setNueva(null)
      setNota(null)
      regresa.current = '.ps-mas'
    },
    async anadir() {
      if (!nueva) return
      const { nombre, puesto } = nueva
      if (nombre.trim().length < 2) return no('Escribe su nombre.')
      const corto = nombre.trim().split(' ')[0]
      const h = await haz(DADOS[puesto].manda === true, `${corto} en ${DADOS[puesto].lugar}`, (conMiPin) => d.anadirPersona({ nombre, puesto, conMiPin }))
      if (!h) return
      if (!h.ok) return no(h.porque)
      setElegida(h.id)
      setNueva(null)
      estrena(h.id, corto, h.pin, `${corto} ya puede entrar. Dile su PIN.`)
      regresa.current = '.ps-pin input'
    },

    // ── Quien se está viendo ──
    async puesto(puesto: Puesto) {
      // El que no se da aquí sólo está en el menú de quien ya lo tiene.
      if (!seDa(puesto)) return
      if (nueva) {
        momento('opcion')
        return setNueva({ ...nueva, puesto })
      }
      if (puesto === persona.puesto) return
      tapa()
      const pide = DADOS[puesto].manda === true || DADOS[persona.puesto].manda === true
      const h = await haz(pide, `${persona.corto} en ${DADOS[puesto].lugar}`, (conMiPin) => d.ponerPuesto(persona.id, puesto, conMiPin))
      if (h) h.ok ? quedo() : no(h.porque)
    },
    async nombre(nombre: string) {
      const h = await espera(d.ponerNombre(persona.id, nombre))
      if (!h) return
      if (h.ok) quedo()
      else no(h.porque, sigue(persona.id) ? 'nombre' : 'cifra')
    },
    async otroPin(pin?: string) {
      const h = await haz(DADOS[persona.puesto].manda === true, `Otro PIN para ${persona.corto}`, (conMiPin) => d.darPin(persona.id, { pin, conMiPin }))
      if (!h) return
      if (!h.ok) return no(h.porque, 'pin')
      if (h.pin === null) return no('Cambió, pero no llegó. Dale otro.', 'pin')
      ensena(persona.id, h.pin, true)
      quedo('Díselo: el de antes ya no entra.', 'encender')
    },
    async verPin() {
      const h = await conMiPin(`Ver el PIN de ${persona.corto}`, (pin) => d.verPin(persona.id, pin))
      if (!h) return
      if (h.pin === null) return no('No llegó. Vuelve a verlo.', 'pin')
      setNota(null)
      ensena(persona.id, h.pin, false)
      regresa.current = '.ps-pin button'
    },
    async baja() {
      const { corto } = persona
      const h = await haz(MOTOR && DADOS[persona.puesto].manda === true, `${corto} ya no entra`, (conMiPin) => d.bajaPersona(persona.id, conMiPin))
      if (!h) return
      if (!h.ok) return no(h.porque)
      tapa()
      setElegida(null)
      quedo(`${corto} ya no entra.${h.mesas ? ` ${h.mesas === 1 ? 'Su mesa queda' : `Sus ${h.mesas} mesas quedan`} para todos.` : ''}`, 'cerrar')
      if (esTelefono()) vuelve()
      regresa.current = '.ps-nota button, .ps-lista [aria-current=true]'
    },
    async regresar(id: string, corto: string, de: Puesto) {
      const h = await haz(DADOS[de].manda === true, `${corto} otra vez en ${DADOS[de].lugar}`, (conMiPin) => d.regresaPersona(id, conMiPin))
      if (!h) return
      if (!h.ok) return no(h.porque)
      setElegida(id)
      setNueva(null)
      abre(id)
      estrena(id, corto, h.pin, `${corto} ya puede entrar. Dile su PIN.`)
    },
    async deshacer() {
      const h = await espera(d.deshacerPersonas())
      if (!h) return
      if (!h.ok) return no(h.porque)
      tapa()
      // Si era alguien nuevo, ya no está.
      setElegida((id) => (id && sigue(id) ? id : null))
      momento('deshacer')
      setNota(null)
      decir('Deshecho')
      regresa.current = '.ps-lista [aria-current=true]'
    },
    async reintentar() {
      const h = await espera(d.reintentarPersonas())
      if (!h) return
      if (h.ok) quedo()
      else no(h.porque, 'guardar')
    },
  }

  const puesto = nueva?.puesto ?? persona.puesto
  const abreEstas = useMemo(() => abreCon(puesto, de), [puesto, de])
  // Con el motor, los topes llegan un momento después: mientras, no se dice que no descuenta.
  const hace = useMemo(() => (MOTOR && !ventas ? [] : haceSolo(puesto, de)), [puesto, de, ventas])
  const nombre = nueva ? nueva.nombre : persona.nombre
  const id = nueva ? CREDENCIAL_NUEVA : persona.id
  const pin = !nueva && vista?.id === persona.id ? vista.pin : null
  const credencial = useMemo<EnLaCredencial>(() => ({ id, nombre, puesto, abre: abreEstas, pin }), [id, nombre, puesto, abreEstas, pin])
  return { vivas, persona, nueva, viendo, vista: pin ? vista : null, nota, dicho, tarda, abre: abreEstas, hace, credencial, al }
}
export type Estado = ReturnType<typeof useEstado>
