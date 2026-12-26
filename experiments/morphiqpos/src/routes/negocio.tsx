import { useState } from 'react'

import { NEGOCIO } from '~/data/restaurante'
import { MOTOR } from '~/site/datos/encendido'
import { Segmentado } from '~/ui/controles'
import { Carta } from '~/ui/negocio/carta'
import { Clientes } from '~/ui/negocio/clientes'
import { Equipo } from '~/ui/negocio/equipo'
import { Reportes } from '~/ui/negocio/reportes'
import { Suelta } from '~/ui/tarjeta'

// Negocio: lo que la dueña administra y no cabe en «El día». Cuatro vistas en una parada: los reportes (semana y
// mes, y lo que se dejó de cobrar), la carta (precios, agotados, altas y bajas), el equipo (turno, puestos y PIN) y
// los clientes frecuentes. Todo lo que se cambia aquí vale en el POS al momento: es el mismo turno en memoria.

type Vista = 'reportes' | 'carta' | 'equipo' | 'clientes'
const TODAS = [
  { value: 'reportes', label: 'Reportes' },
  { value: 'carta', label: 'Carta' },
  { value: 'equipo', label: 'Equipo' },
  { value: 'clientes', label: 'Clientes' },
] as const
/** Con el motor, por ahora, los reportes y la carta: lo demás todavía no trabaja con el servidor. */
const VISTAS = MOTOR ? TODAS.filter((x) => x.value === 'reportes' || x.value === 'carta') : TODAS

const CLAVE = 'morphiqpos-negocio'
const QUE: Record<Vista, string> = {
  reportes: 'Cómo va la semana y el mes, y lo que no se cobró',
  carta: 'Precios, agotados, altas y bajas',
  equipo: 'Quién está en turno, su puesto y su PIN',
  clientes: 'Quién viene seguido y qué conviene saber',
}

/** La vista en la que se quedó (mientras dure la pestaña), para volver a ella al regresar de otra pantalla. */
function recordada(): Vista {
  try {
    const v = sessionStorage.getItem(CLAVE)
    return VISTAS.some((x) => x.value === v) ? (v as Vista) : VISTAS[0].value
  } catch {
    return VISTAS[0].value
  }
}

export default function Negocio() {
  const [vista, setVista] = useState<Vista>(recordada)
  const cambiar = (v: Vista) => {
    setVista(v)
    try {
      sessionStorage.setItem(CLAVE, v)
    } catch {
      // Sin almacenamiento, la vista vive mientras dure la pantalla.
    }
  }
  return (
    <>
      <Suelta i={0} className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 pt-4 pb-6 sm:pt-8 sm:pb-8">
        <div>
          <p className="a-etiqueta">
            <span className="max-sm:hidden">{NEGOCIO.sucursal} · </span>
            <span key={vista} className="a-cambia">{QUE[vista]}</span>
          </p>
          <h1 className="mt-1.5 text-[clamp(2rem,4.6vw,3.25rem)] leading-[1.02] font-light tracking-[-0.035em]">Negocio</h1>
        </div>
        {VISTAS.length > 1 && <Segmentado etiqueta="Qué se administra" opciones={VISTAS} valor={vista} alCambiar={cambiar} talla="md" className="g-vistas max-sm:w-full max-sm:[&_[role=radio]]:flex-1 max-sm:[&_[role=radio]]:px-2" />}
      </Suelta>
      {/* Cada vista entra con su propio orden de llegada: al cambiar de pestaña se vuelve a armar. */}
      <div key={vista} className="g-contenido">{vista === 'reportes' ? <Reportes /> : vista === 'carta' ? <Carta /> : vista === 'equipo' ? <Equipo /> : <Clientes />}</div>
    </>
  )
}
