import { useEffect, useRef, useState } from 'react'

import { momento, type MomentoId } from '~/momentos'
import { MOTOR } from '~/site/datos/encendido'
import { tomarLugar, useLlegar, type LugarDelMapa } from '~/site/lugar'
import * as m from '~/site/mapa'
import type { Hecho, MapaVivo, Queda } from '~/site/mapa'
import { laMesa } from '~/site/nombres'
import { despues } from '~/site/sesion'
import { avisar } from '~/ui/aviso'
import type { Mesa } from '~/data/acomodo'
import type { Forma } from '~/data/salon'

import type { DeCharola } from './salon-charola'
import { toqueCallado } from './salon-dedo'
import { ponerPiso, usePiso } from './salon-pisos'
import { LA_SUYA } from './salon-secciones'

// LO QUE SE ESTÁ HACIENDO EN EL EDITOR: qué está tocado, qué se escribe, qué no se pudo y qué se le dice al lector de
// pantalla. Cada cambio pasa por `tras`: suena, se anuncia y, si no se pudo, queda dicho por qué.

export type Foco = { tipo: 'mesa'; n: number } | { tipo: 'seccion'; id: string } | { tipo: 'quitada'; dicho: string; n?: number }
export type Escribe = { que: 'mesa' | 'piso' | 'seccion'; texto: string }
/** `vez` cambia con cada intento: la que estorba vuelve a temblar. */
export type NoSePudo = { porque: string; mesa?: number; vez: number }

/** Lo que pide el buscador de la configuración: dónde queda el foco. En el teléfono no hay lista de secciones: se abre una. */
export const LUGARES: Readonly<Record<LugarDelMapa, string>> = {
  mesas: '.sl-charola .a-boton',
  pisos: '.sl-piso-tel, .sl-pestanas > button',
  secciones: '.sl-lista-boton, .sl-nombre',
}

const nombreDe = (n: number) => {
  const mesa = m.mapa().mesas.find((x) => x.n === n)
  return mesa?.nombre ?? `Mesa ${n}`
}
const seccionDe = (id?: string) => m.mapa().secciones.find((s) => s.id === id)
/** «Sigue con gente: la mesa 5 y la mesa 7. Con reserva: la mesa 6 (20:30).» */
function lasQueSiguen(quedan: readonly Queda[]) {
  const lista = (porque: Queda['porque']) => new Intl.ListFormat('es-MX').format(quedan.filter((q) => q.porque === porque).map((q) => `${laMesa(q.n)}${q.hora ? ` (${q.hora})` : ''}`))
  const [gente, reserva] = [lista('gente'), lista('reserva')]
  return [gente && `Sigue con gente: ${gente}.`, reserva && `Con reserva: ${reserva}.`].filter(Boolean).join(' ')
}
const HACIA = (dx: number, dy: number) => (dx > 0 ? 'a la derecha' : dx < 0 ? 'a la izquierda' : dy > 0 ? 'hacia abajo' : 'hacia arriba')
const gente = (n: number) => `${n} ${n === 1 ? 'persona' : 'personas'}`

/** En qué piso se ve lo que cambió al deshacer. */
function dondeCambio(antes: MapaVivo, luego: MapaVivo) {
  const clave = (x: Mesa) => [x.n, x.nombre, x.zona, x.forma, x.sillas, x.x, x.y, x.w, x.h, x.mesero, x.lados].join()
  const [eran, son] = [antes, luego].map((s) => new Set(s.mesas.map(clave)))
  const zona = (luego.mesas.find((x) => !eran.has(clave(x))) ?? antes.mesas.find((x) => !son.has(clave(x))))?.zona
  const otra = luego.secciones.find((s) => !antes.secciones.some((a) => a.id === s.id && a.pestana === s.pestana && a.nombre === s.nombre && a.apagada === s.apagada))
  return (luego.secciones.find((s) => s.id === zona) ?? otra)?.pestana
}

export function useEditor(angosto: boolean) {
  const mapa = m.useMapa()
  const piso = usePiso(mapa.pestanas)
  useEffect(m.empezarAEditar, [])
  const [pedido] = useState(() => tomarLugar(LUGARES))
  useLlegar(pedido ? LUGARES[pedido] : undefined)
  const [foco, setFoco] = useState<Foco | null>(() => {
    const primera = pedido === 'secciones' && angosto && piso ? m.deLaPestana(mapa, piso.id).secciones[0] : undefined
    return primera ? { tipo: 'seccion', id: primera.id } : null
  })
  const [escribe, setEscribe] = useState<Escribe>()
  const [no, setNo] = useState<NoSePudo>()
  const [dicho, setDicho] = useState('')
  /** En el teléfono se ve una sección a la vez. */
  const [aLaVista, setALaVista] = useState<string>()
  /** A dónde va el foco del teclado cuando desaparece lo que lo tenía. */
  const regresa = useRef<string | null>(null)
  useEffect(() => {
    if (!regresa.current) return
    const a = regresa.current
    regresa.current = null
    requestAnimationFrame(() => {
      if (!document.activeElement || document.activeElement === document.body) document.querySelector<HTMLElement>(a)?.focus({ preventScroll: true })
    })
  })

  const deAqui = m.deLaPestana(mapa, piso?.id ?? '')
  const mesa = foco?.tipo === 'mesa' ? mapa.mesas.find((x) => x.n === foco.n) : undefined
  const seccion = foco?.tipo === 'seccion' ? deAqui.secciones.find((s) => s.id === foco.id) : undefined
  const enTelefono = angosto ? (deAqui.secciones.find((s) => s.id === (mesa?.zona ?? seccion?.id ?? aLaVista)) ?? deAqui.secciones[0]) : undefined
  /** La sección donde se está; sin nada tocado, la primera que esté abierta. */
  const aqui = (mesa?.zona ?? seccion?.id ?? enTelefono?.id ?? (deAqui.secciones.find((s) => !s.apagada) ?? deAqui.secciones[0])?.id) as string

  const decir = (texto: string) => setDicho((ya) => (ya === texto ? `${texto}\u00a0` : texto))
  const tocar = (f: Foco | null) => {
    setFoco(f)
    setEscribe(undefined)
    setNo(undefined)
  }
  /** Después de cada cambio. Contesta lo que se hizo, o nada si no se pudo. */
  const tras = (h: Hecho, bien: { suena?: MomentoId; dicho?: string } = {}) => {
    if (!h.ok) {
      momento('atencion')
      setNo((ya) => ({ porque: h.porque, mesa: h.mesa, vez: (ya?.vez ?? 0) + 1 }))
      return undefined
    }
    const guardado = m.mapa().guardado
    if (!guardado) momento('error')
    else if (bien.suena) momento(bien.suena)
    setNo(undefined)
    if (bien.dicho) decir(bien.dicho)
    ponerPiso(h.pestana)
    return h
  }
  const verMesa = (n: number) => {
    setALaVista(m.mapa().mesas.find((x) => x.n === n)?.zona)
    tocar({ tipo: 'mesa', n })
  }
  const verSeccion = (id?: string) => {
    setALaVista(id)
    tocar(id ? { tipo: 'seccion', id } : null)
  }

  const al = {
    // ── Mesas ──
    elegir(n: number) {
      if (foco?.tipo === 'mesa' && foco.n === n) return al.nombrar()
      verMesa(n)
    },
    anadir(cual?: DeCharola) {
      const h = tras(m.anadirMesa(aqui, cual), { suena: 'agregar' })
      if (h?.n === undefined) return
      decir(`${nombreDe(h.n)} agregada en ${seccionDe(aqui)?.nombre}`)
      verMesa(h.n)
    },
    soltar(que: m.EnMano, x: number, y: number) {
      const h = tras(m.soltarMesa(que, piso!.id, x, y), { suena: typeof que === 'number' ? 'paso' : 'agregar' })
      if (h?.n === undefined) return undefined
      decir(`${nombreDe(h.n)} ${typeof que === 'number' ? 'movida' : 'agregada'}, ${seccionDe(h.seccion)?.nombre}`)
      verMesa(h.n)
      return h.n
    },
    /** Se va a otra sección, al hueco que haya, y se abre donde quedó. */
    pasar(que: m.EnMano, id: string) {
      const h = tras(typeof que === 'number' ? m.pasarASeccion(que, id) : m.anadirMesa(id, que), { suena: typeof que === 'number' ? 'paso' : 'agregar' })
      if (h?.n === undefined) return undefined
      decir(`${nombreDe(h.n)}, ahora en ${seccionDe(id)?.nombre}`)
      verMesa(h.n)
      return h.n
    },
    correr(dx: number, dy: number) {
      if (mesa) tras(m.correrMesa(mesa.n, dx, dy), { suena: 'paso', dicho: `${nombreDe(mesa.n)}, ${HACIA(dx, dy)}` })
    },
    jalar(n: number, w: number, h: number) {
      if (tras(m.jalarMesa(n, w, h), { suena: 'paso' })) decir(`${nombreDe(n)}, ${gente(m.mapa().mesas.find((x) => x.n === n)?.sillas ?? 0)}`)
    },
    silla: (n: number, de: number, a: number) => void tras(m.moverSillaDe(n, de, a), { suena: 'paso', dicho: `Silla de ${nombreDe(n)} movida` }),
    sillas(cuantas: number) {
      if (mesa) tras(m.ponerSillas(mesa.n, cuantas), { suena: 'cantidad', dicho: `${nombreDe(mesa.n)}, ${gente(cuantas)}` })
    },
    forma(forma: Forma) {
      if (mesa) tras(m.ponerForma(mesa.n, forma), { suena: 'opcion', dicho: `${nombreDe(mesa.n)}, ${forma}` })
    },
    girar() {
      if (mesa) tras(m.girarMesa(mesa.n), { suena: 'opcion', dicho: `${nombreDe(mesa.n)} girada` })
    },
    seccion(id: string) {
      if (mesa && id !== mesa.zona) al.pasar(mesa.n, id)
    },
    atiende(mesero: number) {
      if (mesa) tras(m.ponerQuienAtiende(mesa.n, mesero))
    },
    duplicar() {
      const h = mesa && tras(m.duplicarMesa(mesa.n), { suena: 'agregar' })
      if (h?.n === undefined) return
      decir(`${nombreDe(h.n)} agregada`)
      verMesa(h.n)
      regresa.current = `.sl-plano [data-mesa="${h.n}"]`
    },
    quitar() {
      if (!mesa) return
      // La ficha ya dice por qué no: con las mismas palabras, para no decirlo dos veces.
      const porque = m.porQueNoSeQuita(mesa.n)
      if (porque) return void tras({ ok: false, porque, mesa: mesa.n })
      const queda = `${nombreDe(mesa.n)} quitada`
      if (tras(m.quitarMesa(mesa.n), { suena: 'quitar', dicho: queda })) tocar({ tipo: 'quitada', dicho: queda, n: mesa.n })
    },

    // ── Secciones y pisos ──
    elegirSeccion: (id: string) => verSeccion(foco?.tipo === 'seccion' && foco.id === id ? undefined : id),
    /** En el teléfono: tocar la que ya se ve abre su ficha. */
    mostrarSeccion(id: string) {
      if (enTelefono?.id === id && !mesa) return al.elegirSeccion(id)
      setALaVista(id)
      tocar(null)
    },
    seccionNueva() {
      const h = tras(m.seccionNueva(piso!.id), { suena: 'agregar' })
      if (!h?.seccion) return
      decir(`${seccionDe(h.seccion)?.nombre} agregada`)
      verSeccion(h.seccion)
      setEscribe({ que: 'seccion', texto: '' })
    },
    atiendeSeccion(mesero: number) {
      if (seccion) tras(m.ponerQuienAtiendeSeccion(seccion.id, mesero))
    },
    pisoDeSeccion(id: string) {
      if (!seccion || id === seccion.pestana) return
      if (id === LA_SUYA) al.sacar(seccion.id)
      else al.juntar(seccion.id, id)
    },
    sacar(id: string) {
      if (tras(m.sacarSeccion(id), { suena: 'paso', dicho: `${seccionDe(id)?.nombre}, en su propia pestaña` })) tocar(null)
    },
    juntar(id: string, pestana: string) {
      if (tras(m.juntarSeccion(id, pestana), { suena: 'paso', dicho: `${seccionDe(id)?.nombre}, ahora en ${mapa.pestanas.find((p) => p.id === pestana)?.nombre}` })) verSeccion(id)
    },
    abrir(id: string, si: boolean) {
      const nombre = seccionDe(id)?.nombre
      despues(m.abrirSeccion(id, si), (h) => {
        const hecho = tras(h, { dicho: `${nombre} ${si ? 'abierta' : 'cerrada'}` })
        if (hecho?.quedan?.length) avisar({ titulo: `${nombre} quedó cerrada`, detalle: lasQueSiguen(hecho.quedan) })
      })
    },
    quitarSeccion() {
      if (!seccion) return
      const queda = `Sección ${seccion.nombre} quitada`
      if (tras(m.quitarSeccion(seccion.id), { suena: 'quitar', dicho: queda })) tocar({ tipo: 'quitada', dicho: queda })
    },
    cambiarPiso(id: string) {
      if (toqueCallado()) return
      ponerPiso(id)
      setALaVista(undefined)
      tocar(null)
    },
    pisoNuevo() {
      const h = tras(m.pisoNuevo(), { suena: 'agregar' })
      if (!h?.pestana) return
      const nombre = m.mapa().pestanas.find((p) => p.id === h.pestana)?.nombre ?? ''
      decir(`${nombre} agregado`)
      setALaVista(undefined)
      tocar(null)
      setEscribe({ que: 'piso', texto: nombre })
    },

    // ── Escribir un nombre ──
    nombrar() {
      setNo(undefined)
      setEscribe({ que: seccion ? 'seccion' : 'mesa', texto: seccion?.nombre ?? (mesa ? m.comoSeLlama(mesa) : '') })
    },
    nombrarPiso() {
      setNo(undefined)
      setEscribe({ que: 'piso', texto: piso?.nombre ?? '' })
    },
    escribir(texto: string) {
      setNo(undefined)
      setEscribe((e) => e && { ...e, texto })
    },
    dejarDeEscribir() {
      setNo(undefined)
      setEscribe(undefined)
      regresa.current = mesa ? `.sl-plano [data-mesa="${mesa.n}"]` : seccion ? '.sl-nombre' : '.sl-pestanas-riel [aria-checked=true]'
    },
    guardarNombre(texto: string) {
      const que = escribe?.que
      const h = tras(que === 'piso' ? m.nombrarPiso(piso!.id, texto) : que === 'seccion' && seccion ? m.nombrarSeccion(seccion.id, texto) : mesa ? m.nombrarMesa(mesa.n, texto) : { ok: true }, { suena: 'opcion' })
      if (!h) return false
      if (que === 'mesa' && h.n !== undefined) {
        setFoco({ tipo: 'mesa', n: h.n })
        decir(`Ahora es ${nombreDe(h.n)}`)
        regresa.current = `.sl-plano [data-mesa="${h.n}"]`
      } else {
        decir(`Ahora se llama ${texto.trim()}`)
        regresa.current = que === 'piso' ? '.sl-pestanas-riel [aria-checked=true]' : '.sl-nombre'
      }
      setEscribe(undefined)
      return true
    },

    // ── Todo el mapa ──
    acomodar() {
      const cuales = mesa || seccion || enTelefono ? [aqui] : deAqui.secciones.map((s) => s.id)
      tras(m.acomodar(cuales), { suena: 'opcion', dicho: cuales.length === 1 ? `${seccionDe(aqui)?.nombre}, en orden` : 'Mesas en orden' })
    },
    paso(cual: 'deshacer' | 'rehacer') {
      const antes = m.mapa()
      const h = tras(m[cual](), { suena: 'deshacer', dicho: cual === 'deshacer' ? 'Deshecho' : 'Rehecho' })
      if (!h) return
      const luego = m.mapa()
      ponerPiso(dondeCambio(antes, luego))
      const n = foco?.tipo === 'quitada' ? foco.n : foco?.tipo === 'mesa' ? foco.n : undefined
      if (n !== undefined && luego.mesas.some((x) => x.n === n)) {
        verMesa(n)
        if (foco?.tipo === 'quitada') regresa.current = `.sl-plano [data-mesa="${n}"]`
      } else if (foco?.tipo !== 'seccion' || !luego.secciones.some((s) => s.id === foco.id)) tocar(null)
    },
    /** Los dos, sólo con el motor. */
    marcarDeSiempre: () =>
      despues(m.marcarDeSiempre(), () => {
        momento('opcion')
        avisar({ titulo: 'Éste es el mapa de siempre', detalle: 'Puedes volver a él cuando quieras.', tono: 'bien' })
      }),
    volverAlDeSiempre() {
      const antes = m.mapa()
      despues(m.volverAlDeSiempre(), (cambio) => {
        if (!cambio) return avisar({ titulo: 'El mapa ya estaba como siempre' })
        momento('deshacer')
        tocar(null)
        ponerPiso(dondeCambio(antes, m.mapa()))
        // Quien lo toca puede estar ya en otra pantalla: si no se pudo, se dice en otro aviso.
        const alHacer = () => {
          const h = m.deshacerElRegreso()
          if (h.ok) momento('deshacer')
          else avisar({ titulo: 'El mapa se quedó como estaba', detalle: h.porque, tono: 'alerta' })
        }
        avisar({ titulo: 'El mapa volvió al de siempre', accion: { texto: 'Deshacer', alHacer } })
      })
    },
    reintentar: () => void tras(m.reintentarGuardar(), { suena: 'opcion', dicho: MOTOR ? 'Guardando' : 'Guardado' }),
    cerrar() {
      tocar(null)
      regresa.current = mesa ? `.sl-plano [data-mesa="${mesa.n}"]` : seccion ? `[data-seccion="${seccion.id}"]` : '.sl-plano [data-mesa]'
    },
  }
  return { mapa, piso, ...deAqui, foco, mesa, seccion, enTelefono, escribe, no, dicho, al }
}
export type Editor = ReturnType<typeof useEditor>
