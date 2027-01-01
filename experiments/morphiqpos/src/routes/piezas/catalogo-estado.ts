import { useEffect, useMemo, useRef, useState } from 'react'

import { comoSeDice, empaqueDe, enCorto, entiendeCantidad, entiendeCompra, loQueMarca } from '~/data/medidas'
import { colorDe, type EnLaBascula } from '~/maqueta/bascula-pintada'
import { momento, type MomentoId } from '~/momentos'
import * as c from '~/site/catalogo'
import type { CatalogoVivo, Compra, Hecho, ParaQue } from '~/site/catalogo'
import { esDeGesto } from '~/site/datos/gesto'
import { tomarLugar, useLlegar, type LugarDeCatalogo } from '~/site/lugar'

// LO QUE SE ESTÁ HACIENDO EN CATÁLOGO E INSUMOS (P09): qué parte se ve, qué está en la báscula y qué se dijo. Todo se guarda solo.

export type Parte = 'medidas' | 'motivos' | 'avisos'
/** Junto a qué se dice: la respuesta, lo que se añade o un renglón. */
export type Nota = Readonly<{ tipo: 'guardado' } | { tipo: 'no'; en: string; porque: string; vez: number }>
export const NUEVA = 'nueva'
const CIFRA = 'cifra'

/** Lo que pide el buscador de la configuración: en qué parte vive y dónde queda el foco. */
export const LUGARES: Readonly<Record<LugarDeCatalogo, { parte: Parte; para?: ParaQue; foco: string }>> = {
  compra: { parte: 'medidas', foco: '.ct-nueva input' },
  merma: { parte: 'motivos', para: 'merma', foco: '.ct-nueva input' },
  cancelar: { parte: 'motivos', para: 'cancelar', foco: '.ct-nueva input' },
  rebaja: { parte: 'motivos', para: 'descuento', foco: '.ct-nueva input' },
  aviso: { parte: 'avisos', foco: '.ac-pie [aria-checked=true]' },
  agotado: { parte: 'avisos', foco: '[data-regla=agotado] button' },
}

/** El ejemplo de cada motivo: qué papel sale con él. */
const PAPELES: Readonly<Record<Exclude<ParaQue, 'merma'>, { arriba: string; abajo: string; color: string }>> = {
  cancelar: { arriba: 'Cancelado', abajo: 'Enchiladas suizas', color: '#ec5f2a' },
  descuento: { arriba: 'Descuento', abajo: 'Menos 10 %', color: '#2f9f94' },
  cortesia: { arriba: 'Cortesía', abajo: 'Flan de la casa', color: '#8a2f5a' },
}
const deCompra = ({ id, insumo, empaque, trae, unidad }: Compra): EnLaBascula => {
  const { numero, medida } = loQueMarca(trae, unidad)
  return { id, cosa: empaqueDe(empaque), color: colorDe(insumo), dentro: unidad === 'pieza' ? 'botellas' : 'bolas', lleno: 1, etiqueta: { arriba: empaque, grande: insumo, abajo: enCorto(trae, unidad) }, marca: { valor: Number(numero.replaceAll(',', '')), medida } }
}
export const diasDichos = (n: number) => `${n} ${n === 1 ? 'día' : 'días'}`
/** Una semana se ve llena. */
const LLENO = 7

function enLaBascula(k: CatalogoVivo, parte: Parte, compra: Compra | undefined, para: ParaQue, motivo: string): EnLaBascula {
  if (parte === 'motivos' && para !== 'merma') {
    const { arriba, abajo, color } = PAPELES[para]
    return { id: `papel-${para}`, cosa: 'nota', color, dentro: 'bolas', lleno: 0, etiqueta: { arriba, grande: motivo, abajo }, marca: { valor: 2, medida: 'g' } }
  }
  if (parte === 'motivos') return { id: 'merma', cosa: 'caja', color: colorDe('Jitomate'), dentro: 'bolas', lleno: 0.35, etiqueta: { arriba: 'Merma', grande: motivo, abajo: 'Jitomate' }, marca: { valor: 1000, medida: 'g' } }
  if (!compra) return { id: 'vacia', cosa: 'nota', color: '#4f63d8', dentro: 'bolas', lleno: 0, etiqueta: { arriba: 'Catálogo', grande: 'Sin insumos' }, marca: { valor: 0, medida: 'g' } }
  const suya = deCompra(compra)
  const { dias } = k.avisos
  if (parte !== 'avisos' || !dias || !compra.gastoDiario) return suya
  const queda = Number(compra.gastoDiario) * dias
  return { ...suya, lleno: Math.min(1, dias / LLENO), etiqueta: { arriba: compra.empaque, grande: compra.insumo, abajo: `Queda para ${diasDichos(dias)}` }, marca: { ...suya.marca, valor: queda }, poco: true }
}

export function useEstado(k: CatalogoVivo) {
  const [pedido] = useState(() => tomarLugar(LUGARES))
  const [parte, setParte] = useState<Parte>(() => (k.sinAlmacen ? 'motivos' : pedido ? LUGARES[pedido].parte : 'medidas'))
  const [cual, setCual] = useState<string | null>(null)
  const [para, setPara] = useState<ParaQue>(() => {
    const suyo = (pedido && LUGARES[pedido].para) || 'merma'
    return k.sinAlmacen && suyo === 'merma' ? 'cancelar' : suyo
  })
  const [motivo, setMotivo] = useState<string | null>(null)
  /** Lo que se va escribiendo ya se ve en la báscula. */
  const [viendo, setViendo] = useState<{ id: string; trae: string } | { motivo: string } | null>(null)
  const [nota, setNota] = useState<Nota | null>(null)
  const [dicho, setDicho] = useState('')
  const vez = useRef(0)
  useLlegar(pedido ? LUGARES[pedido].foco : undefined)

  // Si lo que tenía el foco se quitó, sigue en lo de arriba.
  const regresa = useRef(false)
  useEffect(() => {
    if (!regresa.current) return
    regresa.current = false
    requestAnimationFrame(() => {
      if (!document.activeElement || document.activeElement === document.body) document.querySelector<HTMLElement>('.ct-nueva input, .ac-pie [aria-checked=true]')?.focus({ preventScroll: true })
    })
  })

  // Lo mismo dos veces también se anuncia.
  const decir = (texto: string) => setDicho((ya) => (ya === texto ? `${texto}\u00a0` : texto))
  const no = (porque: string, en: string) => {
    momento('atencion')
    setNota({ tipo: 'no', en, porque, vez: ++vez.current })
  }
  // Con el motor tarda: «Guardado» sólo cuando de verdad quedó, y sólo lo del último cambio.
  const envio = useRef(0)
  const enPantalla = useRef(true)
  useEffect(() => {
    enPantalla.current = true
    return () => void (enPantalla.current = false)
  }, [])
  const cuando = (va: Promise<boolean> | undefined, ya: () => void, en: string) => {
    if (!va) return ya()
    const mio = ++envio.current
    setNota(null)
    va.then(
      (este) => este && mio === envio.current && ya(),
      (e: unknown) => {
        // Ya se fueron de aquí: lo dice un aviso (datos/vigia.ts).
        if (!enPantalla.current || !esDeGesto(e)) throw e
        // Sin red ya sale «No se guardó», con «Reintentar».
        if (en === CIFRA || c.catalogoVivo()?.guardado !== false) no(e.detalle || e.titulo, en)
      },
    )
  }
  const hacer = <Mas,>(cambia: () => Hecho<Mas>, en: string, suena: MomentoId = 'opcion', dice = 'Guardado', ya = () => setNota({ tipo: 'guardado' })) => {
    const antes = c.catalogoVivo()
    const h = cambia()
    if (!h.ok) {
      no(h.porque, en)
      return null
    }
    const luego = c.catalogoVivo()
    if (luego === antes) {
      setNota((n) => (n?.tipo === 'no' ? null : n))
      return h
    }
    momento(luego?.guardado === false ? 'error' : suena)
    cuando(h.va, () => (ya(), decir(dice)), en)
    return h
  }

  const al = {
    ir(p: Parte) {
      if (p === parte) return
      momento('opcion')
      setParte(p)
      setNota(null)
      setViendo(null)
    },
    deshacer() {
      if (!hacer(c.deshacerCatalogo, CIFRA, 'deshacer', 'Deshecho', () => setNota(null))) return
      regresa.current = true
    },
    reintentar: () => void hacer(c.reintentarCatalogo, CIFRA),
    callar: () => setNota((n) => (n?.tipo === 'no' ? null : n)),

    // ── Medidas ──
    elegir(id: string) {
      if (id !== compra?.id) momento('opcion')
      setCual(id)
    },
    /** Mientras se escribe. Lo que no se entiende todavía no se ve. */
    ver(de: Compra, escrita: string) {
      const h = entiendeCantidad(escrita, comoSeDice(de.trae, de.unidad).medida)
      setViendo(h.ok && h.base === de.unidad ? { id: de.id, trae: h.cantidad } : null)
    },
    dejarDeVer: () => setViendo(null),
    traer(de: Compra, escrita: string) {
      setViendo(null)
      const h = entiendeCantidad(escrita, comoSeDice(de.trae, de.unidad).medida)
      if (h.ok) hacer(() => c.ponerTrae(de.id, h.cantidad, h.base), de.id)
      else no(h.porque, de.id)
    },
    /** Dice si quedó: entonces el campo se vacía para el siguiente. */
    comprar(dicha: string): boolean {
      const que = entiendeCompra(dicha)
      if (!que.ok) {
        no(que.porque, NUEVA)
        return false
      }
      const h = hacer(() => c.anadirCompra({ insumo: que.insumo, empaque: que.empaque, trae: que.cantidad, unidad: que.base }), NUEVA, 'agregar', `${que.empaque} de ${que.insumo} añadida`)
      if (h) setCual(h.id)
      return h !== null
    },
    quitarCompra(de: Compra) {
      if (hacer(() => c.quitarCompra(de.id), de.id, 'apagar', `${de.empaque} de ${de.insumo} se quitó`)) regresa.current = true
    },

    // ── Motivos ──
    paraQue(p: ParaQue) {
      momento('opcion')
      setPara(p)
      setMotivo(null)
      setNota(null)
      setViendo(null)
    },
    elegirMotivo: setMotivo,
    verMotivo: (escrito: string) => setViendo(escrito.trim() ? { motivo: escrito.trim() } : null),
    nombrar(id: string, escrito: string) {
      setViendo(null)
      hacer(() => c.ponerMotivo(para, id, escrito), id)
    },
    anadirMotivo(escrito: string): boolean {
      const h = hacer(() => c.anadirMotivo(para, escrito), NUEVA, 'agregar', `${escrito.trim()} se añadió`)
      if (h) setMotivo(h.id)
      setViendo(null)
      return h !== null
    },
    quitarMotivo(id: string) {
      if (hacer(() => c.quitarMotivo(para, id), id, 'apagar', 'Se quitó')) regresa.current = true
    },

    // ── Avisos ──
    dias: (n: number) => void hacer(() => c.ponerDiasDeAviso(n), CIFRA),
    agotado: (si: boolean) => void hacer(() => c.ponerApagaLaCarta(si), 'agotado', si ? 'encender' : 'apagar'),
  }

  const guardada = k.compras.find((x) => x.id === cual) ?? k.compras[0]
  const compra = useMemo(() => (guardada && viendo && 'id' in viendo && viendo.id === guardada.id ? { ...guardada, trae: viendo.trae } : guardada), [guardada, viendo])
  const elMotivo = k.motivos[para].find((m) => m.id === motivo) ?? k.motivos[para][0]
  const nombre = viendo && 'motivo' in viendo ? viendo.motivo : (elMotivo?.nombre ?? '')
  const es = useMemo(() => enLaBascula(k, parte, compra, para, nombre), [k, parte, compra, para, nombre])
  return { k, parte, compra, para, motivo: elMotivo?.id, fija: k.fijos?.includes(para) === true, nota, dicho, es, al }
}
export type Estado = ReturnType<typeof useEstado>
