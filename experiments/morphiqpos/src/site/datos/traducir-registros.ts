import type { FamiliaDeHecho, HechoDelDia } from '@morphiqpos/contracts'

import { deCorto, nombreLimpio } from '~/data/personal'
import { horaDe, type Clase, type Suceso } from '~/data/registros'

import { enPesos } from './traducir'

// De lo que el servidor anotó a lo que enseña Registros. Las frases ya vienen escritas; aquí se acomodan el día, la hora y de qué es.

const DIA_EN_MINUTOS = 24 * 60
/** Las siete cosas que anota el servidor, en las cuatro que se filtran. */
const CLASE: Readonly<Record<FamiliaDeHecho, Clase>> = { venta: 'venta', cancelacion: 'cancelado', caja: 'caja', propina: 'caja', compra: 'caja', persona: 'equipo', ajuste: 'equipo' }
/** Contar o tirar un insumo también es «compra», y no mueve dinero. */
const claseDe = ({ familia, centavos }: HechoDelDia) => (familia === 'compra' && centavos === null ? 'equipo' : CLASE[familia])
/** Los que dejan un ticket en Ventas. */
const CON_TICKET = ['cobro', 'devolucion', 'pago_corregido', 'terminal_regresada']

/** Minutos desde la medianoche con la que empezó ese día: la una de la mañana de una noche larga es la 25. */
export function minutoDelDia(cuando: string, dia: string) {
  const [a, m, d] = dia.split('-').map(Number)
  const f = new Date(cuando)
  const dias = Math.round((new Date(f.getFullYear(), f.getMonth(), f.getDate()).getTime() - new Date(a!, m! - 1, d!).getTime()) / (DIA_EN_MINUTOS * 60_000))
  return dias * DIA_EN_MINUTOS + f.getHours() * 60 + f.getMinutes()
}

/** Por su nombre de pila; si ese día hay dos iguales, completo. */
function comoSeLlaman(hechos: readonly HechoDelDia[]) {
  const deQuien = new Map<string, Set<string>>()
  const corto = (nombre: string) => deCorto(nombreLimpio(nombre) || 'Sin nombre').corto
  for (const p of hechos.flatMap((h) => [h.quien, h.autorizo])) if (p) deQuien.set(corto(p.nombre), (deQuien.get(corto(p.nombre)) ?? new Set()).add(p.id))
  return (p: HechoDelDia['quien']) => p && (deQuien.get(corto(p.nombre))!.size > 1 ? nombreLimpio(p.nombre) : corto(p.nombre))
}

/** `inicia`: cuándo empezó lo de ese día. Lo que se anotó sin red otro día y llegó en éste va al principio. Lo más nuevo primero. */
export function traducirHechos(hechos: readonly HechoDelDia[], { dia, cual, inicia }: { dia: string; cual: Suceso['dia']; inicia: string | null }): Suceso[] {
  const llamar = comoSeLlaman(hechos)
  const desde = inicia ? minutoDelDia(inicia, dia) : 0
  return hechos
    .map((h): Suceso => {
      const hilos = h.hilos.map(({ tipo, id }) => `${tipo}:${id}`)
      const cuenta = h.hilos.find(({ tipo }) => tipo === 'cuenta')
      const detalle = [h.detalle, h.motivo, h.llego && `Se anotó sin conexión y llegó a las ${horaDe(minutoDelDia(h.llego, dia))}`, h.deshechoPor && 'Después se deshizo'].filter(Boolean).join(' · ')
      const [quien, autorizo] = [llamar(h.quien), llamar(h.autorizo)]
      return {
        id: h.id,
        dia: cual,
        minuto: Math.max(desde, minutoDelDia(h.cuando, dia)),
        clase: claseDe(h),
        dice: h.dice,
        hilo: hilos[0] ?? `solo:${h.id}`,
        hilos,
        de: h.hilos[0]?.nombre ?? quien ?? 'Registro',
        ...(quien && { quien }),
        ...(autorizo && { autorizo }),
        ...(detalle && { detalle }),
        ...(h.centavos !== null && { pesos: enPesos(h.centavos) }),
        ...(cuenta && CON_TICKET.includes(h.que) && { venta: cuenta.id }),
        ...(h.ojo && { ojo: h.ojo }),
      }
    })
    .sort((a, b) => b.minuto - a.minuto)
}
