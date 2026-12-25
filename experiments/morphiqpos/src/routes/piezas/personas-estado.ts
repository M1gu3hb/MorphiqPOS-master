import { useEffect, useMemo, useRef, useState } from 'react'

import { abreCon, DADOS, haceSolo, PANTALLAS, SE_LLAMA, type DeDonde, type PuestoDado } from '~/data/puestos-del-equipo'
import type { EnLaCredencial } from '~/maqueta/credencial-pintada'
import { momento, type MomentoId } from '~/momentos'
import { tomarLugar, useLlegar, type LugarDePersonas } from '~/site/lugar'
import * as d from '~/site/personas'
import type { Persona, PersonasVivas } from '~/site/personas'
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
/** El puesto más común. */
const DE_ENTRADA: PuestoDado = 'mesero'
const CREDENCIAL_NUEVA = 'nueva'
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
export const loQueAbre = (abre: readonly (typeof PANTALLAS)[number][]) => (abre.length === PANTALLAS.length ? 'Abre todas las pantallas.' : `Abre ${enLista(abre.map((p) => SE_LLAMA[p]))}.`)

export function useEstado(vivas: PersonasVivas) {
  const [pedido] = useState(() => tomarLugar(LUGARES))
  const [elegida, setElegida] = useState<string | null>(null)
  const [nueva, setNueva] = useState<Nueva | null>(() => (pedido === 'persona-nueva' ? { nombre: '', puesto: DE_ENTRADA } : null))
  /** Sólo cuenta en el teléfono: se está viendo a alguien y no la lista. */
  const [viendo, setViendo] = useState(pedido === 'persona-nueva')
  const [vista, setVista] = useState<ALaVista | null>(null)
  const [nota, setNota] = useState<Nota | null>(null)
  const [dicho, setDicho] = useState('')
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

  const decir = (texto: string) => texto && setDicho((ya) => (ya === texto ? `${texto}\u00a0` : texto))
  const no = (porque: string, en: Donde = 'cifra') => {
    momento('atencion')
    setNota({ tipo: 'no', en, porque, vez: ++vez.current })
  }
  const callar = () => setNota((n) => (n?.tipo === 'no' ? null : n))
  const quedo = (dice?: string, suena: MomentoId = 'opcion') => {
    momento(d.personasVivas()?.guardado === false ? 'error' : suena)
    setNota({ tipo: 'guardado', dice })
    decir(dice ?? 'Guardado')
  }
  const ensena = (id: string, pin: string, nuevo: boolean) => {
    setVista({ id, pin, nuevo })
    decir(`El PIN es ${[...pin].join(' ')}`)
  }
  /** Con el PIN de quien lo hace. Contesta lo que salió, o nulo si se arrepintió. */
  async function conMiPin<Mas>(que: string, intenta: (pin: string) => d.Hecho<Mas & { autorizo: string }>) {
    const salio: { h: (d.Salio<Mas> & { autorizo: string }) | null } = { h: null }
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
    return quien ? salio.h : null
  }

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
      const h = DADOS[puesto].manda ? await conMiPin(`${corto} en ${DADOS[puesto].lugar}`, (pin) => d.anadirPersona({ nombre, puesto, conMiPin: pin })) : await d.anadirPersona({ nombre, puesto })
      if (!h) return
      if (!h.ok) return no(h.porque)
      setElegida(h.id)
      setNueva(null)
      ensena(h.id, h.pin, true)
      quedo(`${corto} ya puede entrar. Dile su PIN.`, 'encender')
      regresa.current = '.ps-pin input'
    },

    // ── Quien se está viendo ──
    async puesto(puesto: PuestoDado) {
      if (nueva) {
        momento('opcion')
        return setNueva({ ...nueva, puesto })
      }
      if (puesto === persona.puesto) return
      tapa()
      const pide = DADOS[puesto].manda || DADOS[persona.puesto].manda
      const h = pide ? await conMiPin(`${persona.corto} en ${DADOS[puesto].lugar}`, (pin) => d.ponerPuesto(persona.id, puesto, pin)) : await d.ponerPuesto(persona.id, puesto)
      if (h) h.ok ? quedo() : no(h.porque)
    },
    async nombre(nombre: string) {
      const h = await d.ponerNombre(persona.id, nombre)
      if (h.ok) quedo()
      else no(h.porque, 'nombre')
    },
    async otroPin(pin?: string) {
      const pide = DADOS[persona.puesto].manda
      const h = pide ? await conMiPin(`Otro PIN para ${persona.corto}`, (mio) => d.darPin(persona.id, { pin, conMiPin: mio })) : await d.darPin(persona.id, { pin })
      if (!h) return
      if (!h.ok) return no(h.porque, 'pin')
      ensena(persona.id, h.pin, true)
      quedo('Díselo: el de antes ya no entra.', 'encender')
    },
    async verPin() {
      const h = await conMiPin(`Ver el PIN de ${persona.corto}`, (pin) => d.verPin(persona.id, pin))
      if (!h) return
      setNota(null)
      ensena(persona.id, h.pin, false)
      regresa.current = '.ps-pin button'
    },
    async baja() {
      const { corto } = persona
      const h = await d.bajaPersona(persona.id)
      if (!h.ok) return no(h.porque)
      tapa()
      setElegida(null)
      quedo(`${corto} ya no entra.${h.mesas ? ` ${h.mesas === 1 ? 'Su mesa queda' : `Sus ${h.mesas} mesas quedan`} para todos.` : ''}`, 'cerrar')
      if (esTelefono()) vuelve()
      regresa.current = '.ps-nota button, .ps-lista [aria-current=true]'
    },
    async regresar(id: string, corto: string, de: PuestoDado) {
      const h = DADOS[de].manda ? await conMiPin(`${corto} otra vez en ${DADOS[de].lugar}`, (pin) => d.regresaPersona(id, pin)) : await d.regresaPersona(id)
      if (!h) return
      if (!h.ok) return no(h.porque)
      setElegida(id)
      setNueva(null)
      abre(id)
      ensena(id, h.pin, true)
      quedo(`${corto} ya puede entrar. Dile su PIN.`, 'encender')
    },
    async deshacer() {
      const h = await d.deshacerPersonas()
      if (!h.ok) return no(h.porque)
      tapa()
      momento('deshacer')
      setNota(null)
      decir('Deshecho')
      regresa.current = '.ps-lista [aria-current=true]'
    },
    async reintentar() {
      const h = await d.reintentarPersonas()
      if (h.ok) quedo()
      else no(h.porque, 'guardar')
    },
  }

  const puesto = nueva?.puesto ?? persona.puesto
  const abreEstas = useMemo(() => abreCon(puesto, de), [puesto, de])
  const hace = useMemo(() => haceSolo(puesto, de), [puesto, de])
  const nombre = nueva ? nueva.nombre : persona.nombre
  const id = nueva ? CREDENCIAL_NUEVA : persona.id
  const pin = !nueva && vista?.id === persona.id ? vista.pin : null
  const credencial = useMemo<EnLaCredencial>(() => ({ id, nombre, puesto, abre: abreEstas, pin }), [id, nombre, puesto, abreEstas, pin])
  return { vivas, persona, nueva, viendo, vista: pin ? vista : null, nota, dicho, abre: abreEstas, hace, credencial, al }
}
export type Estado = ReturnType<typeof useEstado>
