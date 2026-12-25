import { useEffect, useMemo, useRef, useState } from 'react'

import { conEstacion, DE_FABRICA, generalDe, REGLA, repetida, sinEstacion, type Cocina, type Parte } from '~/data/estaciones'
import { momento, type MomentoId } from '~/momentos'
import { dibujosDe, paraElPase } from '~/pase/del-negocio'
import { frase } from '~/pase/muestra'
import type { Vestido } from '~/pase/pase-viva'
import type { Categoria } from '~/data/menu'
import { MOTOR } from '~/site/datos/encendido'
import { esDeGesto } from '~/site/datos/gesto'
import { guardarEstaciones, soltarEstaciones, traerEstaciones, useEstaciones } from '~/site/estaciones'
import { useLlegar } from '~/site/lugar'
import { decir } from '~/sonido/voz'

import { inicio } from './estaciones-inicio'

// Lo que se está haciendo. Todo se guarda solo, con «Deshacer» junto a lo que se tocó.

export type Nota = { tipo: 'guardado' } | { tipo: 'guardando' } | { tipo: 'quitada'; nombre: string; a: string } | { tipo: 'red' } | { tipo: 'fallo' } | { tipo: 'no'; porque: string }
const LETRAS = 32
/** Entre el ámbar y el rojo siempre queda por lo menos un minuto. */
const acota = (v: number, de: number, a: number) => Math.min(a, Math.max(de, Math.round(v)))

export function useEstado() {
  const [como] = useState(inicio)
  useLlegar(como.foco)
  const cocina = useEstaciones()
  const [parte, setParte] = useState<Parte>(como.parte)
  const [cual, setCual] = useState(como.elegida ?? cocina.estaciones[0]!.id)
  const [nota, setNota] = useState<Nota | null>(como.nota ?? null)
  const [nombre, setNombre] = useState<string | null>(como.nombre ?? null)
  const antes = useRef<{ cocina: Cocina; cual: string } | null>(como.antes ? { cocina: como.antes, cual: como.antes.estaciones[0]!.id } : null)
  const suya = cocina.estaciones.find((e) => e.id === cual) ?? cocina.estaciones[0]!
  /** Lo que se arrastra de un jalón se deshace de un jalón. */
  const racha = useRef({ que: '', hasta: 0 })
  // Con el motor, la carta y las estaciones del negocio llegan al abrir; lo que no se alcanzó a guardar no se queda pintado al salir.
  const [noLlega, setNoLlega] = useState<string | null>(null)
  useEffect(() => {
    if (!MOTOR) return
    traerEstaciones()?.catch((e: unknown) => setNoLlega((e instanceof Error && e.message) || 'Sin conexión.'))
    return () => soltarEstaciones()
  }, [])
  /** Con el motor tarda: mientras, se dice, y «Guardado» sólo cuando de verdad quedó. */
  const envio = useRef(0)
  const anotar = (bien: boolean | Promise<boolean>, dice: Nota | null) => {
    if (typeof bien === 'boolean') return setNota(bien ? dice : { tipo: 'fallo' })
    const mio = ++envio.current
    setNota({ tipo: 'guardando' })
    bien.then(
      (este) => este && mio === envio.current && setNota(dice),
      (e: unknown) => {
        if (mio !== envio.current) return
        const sinRed = !esDeGesto(e) || e.codigo === 'SIN_RESPUESTA'
        setNota(sinRed ? { tipo: 'fallo' } : { tipo: 'no', porque: e.detalle || e.titulo })
        antes.current = null
      },
    )
  }

  const guardar = (nueva: Cocina, suena: MomentoId = 'opcion', dice: Nota = { tipo: 'guardado' }, que = '') => {
    const ahora = performance.now()
    if (!que || racha.current.que !== que || ahora > racha.current.hasta) antes.current = { cocina, cual }
    racha.current = { que, hasta: ahora + 1500 }
    momento(suena)
    anotar(guardarEstaciones(nueva), dice)
  }
  const al = {
    ir(p: Parte) {
      momento('opcion')
      setParte(p)
      setNota(null)
      setNombre(null)
    },
    elegir(id: string) {
      if (id === cual) return
      momento('opcion')
      setCual(id)
      setNota(null)
      setNombre(null)
    },
    deshacer() {
      if (!antes.current) return
      momento('deshacer')
      const bien = guardarEstaciones(antes.current.cocina)
      setCual(antes.current.cual)
      antes.current = null
      anotar(bien, null)
    },
    /** Lo toma esta estación. Si ya era suyo, lo deja y se va a la general. */
    preparar(c: string, id = suya.id) {
      const general = generalDe(cocina)
      const ya = cocina.de[c] === id
      if (ya && id === general.id) {
        momento('atencion')
        return setNota({ tipo: 'no', porque: 'Tócalo desde la estación que lo va a preparar.' })
      }
      guardar({ ...cocina, de: { ...cocina.de, [c]: ya ? general.id : id } }, 'opcion')
    },
    /** Desde el pase se mueve un dibujo: es de una parte de la carta. */
    moverDibujo(k: Categoria, id: string) {
      const c = dibujosDe(cocina)[k]
      if (c) al.preparar(c, id)
    },
    anadir(c: string | null) {
      const { queda, id } = conEstacion(cocina, c)
      guardar(queda, 'encender')
      setCual(id)
      setNombre(null)
    },
    quitar() {
      guardar(sinEstacion(cocina, suya.id), 'apagar', { tipo: 'quitada', nombre: suya.nombre, a: generalDe(cocina).nombre })
      setCual(generalDe(cocina).id)
    },
    pintar: (color: string) => guardar({ ...cocina, estaciones: cocina.estaciones.map((e) => (e.id === suya.id ? { ...e, color } : e)) }),
    escribir: (texto: string) => setNombre(texto.slice(0, LETRAS)),
    dejarNombre() {
      const limpio = nombre?.trim()
      if (limpio && limpio !== suya.nombre && !repetida(cocina, suya.id, limpio)) guardar({ ...cocina, estaciones: cocina.estaciones.map((e) => (e.id === suya.id ? { ...e, nombre: limpio } : e)) })
      setNombre(null)
    },
    olvidarNombre: () => setNombre(null),
    minuto(que: 'ambar' | 'roja', v: number) {
      const nuevo = que === 'ambar' ? acota(v, 1, cocina.roja - 1) : acota(v, cocina.ambar + 1, REGLA)
      if (nuevo !== cocina[que]) guardar({ ...cocina, [que]: nuevo }, 'paso', undefined, que)
    },
    recomendados: () => guardar({ ...cocina, ambar: DE_FABRICA.ambar, roja: DE_FABRICA.roja }),
    reintentar: () => anotar(guardarEstaciones(cocina), { tipo: 'guardado' }),
    leer: (lee: boolean) => guardar({ ...cocina, lee }, lee ? 'encender' : 'apagar'),
    verPorEstacion: (porEstacion: boolean) => guardar({ ...cocina, porEstacion }, porEstacion ? 'encender' : 'apagar'),
    avisar: (avisa: boolean) => guardar({ ...cocina, avisa }, avisa ? 'encender' : 'apagar'),
    /** Se oye de verdad, con la voz del aparato. */
    oir() {
      if (!decir(frase(paraElPase(cocina), suya.id), { ya: true })) setNota({ tipo: 'no', porque: 'Este aparato no tiene voz.' })
    },
  }
  const mal = nombre?.trim() ? (repetida(cocina, suya.id, nombre) ? `Ya hay otra que se llama ${nombre.trim()}.` : null) : null
  // El nombre que se escribe se ve en el carril letra por letra.
  const vestido = useMemo<Vestido>(() => {
    const visto = nombre?.trim() && !mal ? { ...cocina, estaciones: cocina.estaciones.map((e) => (e.id === suya.id ? { ...e, nombre } : e)) } : cocina
    // La vista se elige con el pase delante, como en las estaciones.
    return { cocina: paraElPase(visto), parte: parte === 'vista' ? 'estaciones' : parte, elegida: suya.id }
  }, [cocina, parte, suya.id, nombre, mal])
  return { cocina, parte, suya, nota, nombre, mal, vestido, puedeDeshacer: antes.current !== null, carga: (como.carga ?? false) || (MOTOR && !cocina.partes), noLlega: cocina.partes ? null : noLlega, al }
}
export type Estado = ReturnType<typeof useEstado>
