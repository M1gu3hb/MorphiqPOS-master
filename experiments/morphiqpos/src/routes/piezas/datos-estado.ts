import { useMemo, useRef, useState } from 'react'

import type { Traida } from '~/data/tablas'
import { COLORES, type Carpeta, type ConArchivo } from '~/maqueta/archivo-pintado'
import { momento } from '~/momentos'
import * as d from '~/site/datos/datos'
import type { Cosa, Cuantos, DatosVivos } from '~/site/datos/datos'
import { tomarLugar, useLlegar, type LugarDeDatos } from '~/site/lugar'
import { pedirAutorizacion } from '~/ui/autorizar'

// LO QUE SE ESTÁ HACIENDO EN DATOS (P12): qué se saca, qué trae el archivo que se eligió y el nombre que se escribe para dejar en ceros.

export type Parte = 'sacar' | 'traer' | 'ceros'
export type Grupo = 'nuevos' | 'cambian' | 'iguales' | 'noEntran'
export type Nota = Readonly<{ tipo: 'hecho'; dice: string; deshace?: true } | { tipo: 'no'; porque: string; vez: number }>
export const LAS_COSAS: readonly { id: Cosa; nombre: string; una: string; varias: string }[] = [
  { id: 'carta', nombre: 'La carta', una: 'platillo', varias: 'platillos' },
  { id: 'clientes', nombre: 'Los clientes', una: 'cliente', varias: 'clientes' },
  { id: 'ventas', nombre: 'Las ventas', una: 'venta', varias: 'ventas' },
  { id: 'todo', nombre: 'Todo', una: 'respaldo', varias: 'respaldo' },
]
export const LUGARES: Readonly<Record<LugarDeDatos, { parte: Parte; foco: string }>> = {
  exportar: { parte: 'sacar', foco: '.dt [data-cosa=carta]' },
  respaldo: { parte: 'sacar', foco: '.dt [data-cosa=todo]' },
  importar: { parte: 'traer', foco: '.dt-archivo input' },
  ceros: { parte: 'ceros', foco: '.dt-nombre input' },
}
const DENTRO = ['carta', 'mesas', 'equipo', 'clientes'] as const
const NOMBRES: Readonly<Record<keyof Cuantos, string>> = { ventas: 'Ventas', abiertas: 'Abiertas', cortes: 'Cortes', carta: 'Carta', mesas: 'Mesas', equipo: 'Equipo', clientes: 'Clientes' }

function descargar({ nombre, texto, tipo }: d.Archivo) {
  const url = URL.createObjectURL(new Blob([texto], { type: tipo }))
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = nombre
  enlace.click()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

export function useEstado(vivos: DatosVivos) {
  const [pedido] = useState(() => tomarLugar(LUGARES))
  const [parte, setParte] = useState<Parte>(() => (pedido ? LUGARES[pedido].parte : 'sacar'))
  const [cosa, setCosa] = useState<Cosa>(pedido === 'respaldo' ? 'todo' : 'carta')
  const [traida, setTraida] = useState<Traida | null>(null)
  const [grupo, setGrupo] = useState<Grupo>('nuevos')
  const [nombre, setNombre] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [toque, setToque] = useState(0)
  const [nota, setNota] = useState<Nota | null>(null)
  const vez = useRef(0)
  useLlegar(pedido ? LUGARES[pedido].foco : undefined)

  const { hay } = vivos
  const no = (porque: string) => {
    momento('atencion')
    setNota({ tipo: 'no', porque, vez: ++vez.current })
  }
  /** Uno a la vez; si algo truena, se dice. */
  async function hacer(que: () => Promise<void>) {
    if (ocupado) return
    setOcupado(true)
    try {
      await que()
    } catch {
      no('No se pudo. Inténtalo otra vez.')
    } finally {
      setOcupado(false)
    }
  }
  const revisar = async (texto: string) => {
    const r = await d.revisarCarta(texto)
    if (!r.ok) return no(r.porque)
    momento('abrir')
    setNota(null)
    setTraida(r)
    setGrupo((['nuevos', 'cambian', 'noEntran', 'iguales'] as const).find((g) => r[g].length) ?? 'iguales')
  }
  const al = {
    ir(p: Parte) {
      if (p === parte) return
      momento('opcion')
      setParte(p)
      setNota(null)
      setNombre('')
    },
    elegir(c: Cosa) {
      momento('opcion')
      setCosa(c)
      setNota(null)
    },
    sacar: () =>
      hacer(async () => {
        const a = await d.archivoDe(cosa)
        if (!a.ok) return no(a.porque)
        descargar(a)
        momento('enviado')
        setToque((n) => n + 1)
        setNota({ tipo: 'hecho', dice: 'Descargado' })
      }),
    leer: (archivo: File | undefined) => (archivo ? hacer(async () => revisar(await archivo.text())) : undefined),
    pegar: (texto: string) => void hacer(() => revisar(texto)),
    ver(g: Grupo) {
      momento('opcion')
      setGrupo(g)
    },
    dejar() {
      momento('cerrar')
      setTraida(null)
      setNota(null)
    },
    traer: () =>
      hacer(async () => {
        if (!traida) return
        const n = traida.nuevos.length + traida.cambian.length
        const h = await d.traerCarta(traida)
        if (!h.ok) return no(h.porque)
        momento('llego')
        setTraida(null)
        setNota({ tipo: 'hecho', dice: n === 1 ? 'Entró 1' : `Entraron ${n}`, deshace: true })
      }),
    deshacer: () =>
      hacer(async () => {
        const h = await d.deshacerTraida()
        if (!h.ok) return no(h.porque)
        momento('deshacer')
        setNota(null)
      }),
    escribir(p: string) {
      setNombre(p)
      setNota(null)
    },
    dejarEnCeros: () =>
      hacer(async () => {
        if (!d.esElNombre(nombre)) return no(`Escribe «${d.elNombre()}».`)
        const quien = await pedirAutorizacion({ que: 'Dejar en ceros', detalle: `Se van ${hay.ventas} ventas`, de: 'administracion', siempre: true, intenta: (pin) => d.dejarEnCeros({ nombre, pin }) })
        if (!quien) return
        momento('turnoCerrado')
        setNombre('')
        setNota(null)
      }),
  }

  const es = useMemo<ConArchivo>(() => {
    const una = (id: keyof Cuantos, donde: Carpeta['donde']): Carpeta => ({ id, nombre: NOMBRES[id], cuantos: String(hay[id]), color: COLORES[id], donde })
    if (parte === 'ceros') return { carpetas: [...DENTRO.map((c) => una(c, 'dentro')), ...(vivos.enCeros || vivos.desde ? [] : (['ventas', 'abiertas', 'cortes'] as const).map((c) => una(c, 'fuera')))], toque }
    if (parte === 'traer' && traida) {
      const de = (id: 'nuevos' | 'cambian' | 'iguales', nombre: string): Carpeta => ({ id, nombre, cuantos: String(traida[id].length), color: COLORES[id], donde: id === grupo ? 'sube' : 'dentro' })
      return { carpetas: [de('iguales', 'Iguales'), de('cambian', 'Cambian'), de('nuevos', 'Nuevos')], toque }
    }
    const suben = parte === 'traer' ? [] : cosa === 'todo' ? ['carta', 'clientes', 'ventas'] : [cosa]
    return { carpetas: (['ventas', 'clientes', 'carta'] as const).map((c) => una(c, suben.includes(c) ? 'sube' : 'dentro')), toque }
  }, [parte, cosa, traida, grupo, vivos, hay, toque])
  return { vivos, parte, cosa, traida, grupo, nombre, ocupado, nota, es, al }
}
export type Estado = ReturnType<typeof useEstado>
