import { ArrowLeft01Icon, Copy01Icon } from '@hugeicons/core-free-icons'
import { useEffect, useState } from 'react'

import { alcanzaPara, costoDe, costoDePreparacion, costoDeRenglon, enPalabras, insumoDe, margenPb, precioParaMargen, sinCosto, type Almacen, type Renglon } from '~/data/almacen'
import type { Platillo } from '~/data/menu'
import { enDinero, mxn } from '~/data/restaurante'
import { momento } from '~/momentos'
import { copiarReceta, guardarPreparacion, idReal, mirarAlmacen, ponerReceta, useAlmacen, yaLlego } from '~/site/almacen'
import { editar, enCarta, useCarta } from '~/site/carta'

import { Ico, vars } from '../base'
import { Continuo } from '../continuo'
import { Boton } from '../controles'
import { NumeroEnSuLugar, type Deshacer } from '../en-su-lugar'
import { Deslizador } from '../entradas'
import { AgregarRenglon } from './agregar-renglon'
import { conReceta } from './cuentas'
import { RenglonDeReceta } from './renglon-receta'

// EL REVERSO DE LA FICHA: con qué se hace, cuánto cuesta y cuánto deja. Se escribe como se dice («200 g arrachera») y todo lo
// demás sale solo del almacén: el costo de lo que hay comprado y para cuántos alcanza.

const pesos = (c: bigint | null) => (c === null ? null : Number(c) / 100)
const DE_FABRICA = 70

/** El precio partido en lo que cuesta cada cosa y lo que queda. El color de cada parte es el del insumo. */
function EnQueSeVa({ a, renglones, precio }: { a: Almacen; renglones: readonly Renglon[]; precio: number }) {
  const partes = renglones
    .filter((r) => r.cuando !== 'llevar')
    .map((r) => ({ r, cuesta: pesos(costoDeRenglon(a, r)) ?? 0, color: r.de === 'insumo' ? insumoDe(a, r.id)?.color : insumoDe(a, a.preparaciones.find((p) => p.id === r.id)?.renglones[0]?.id ?? '')?.color }))
    .filter((x) => x.cuesta > 0)
    .sort((x, y) => y.cuesta - x.cuesta)
  const costo = partes.reduce((s, x) => s + x.cuesta, 0)
  return (
    <div aria-hidden className="a-en-que-se-va">
      {partes.map(({ r, cuesta, color }) => (
        <span key={r.id} style={vars({ '--parte': cuesta / Math.max(precio, costo), '--de': color })} />
      ))}
    </div>
  )
}

/** Cuánto quieres que deje y a cómo saldría. Sólo propone: el precio cambia al tocar el botón. */
function PrecioQueDeja({ p, costo, d }: { p: Platillo; costo: bigint; d: Deshacer }) {
  const hoy = Math.round((margenPb(BigInt(Math.round(p.precio * 100)), costo) ?? 0) / 100)
  const [quiero, setQuiero] = useState<number | null>(null)
  const deja = quiero ?? (hoy < DE_FABRICA ? DE_FABRICA : hoy)
  const saldria = quiero === null && hoy >= DE_FABRICA ? p.precio : Number(precioParaMargen(costo, deja * 100)) / 100
  return (
    <div className="border-t border-raya pt-4">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[0.9375rem] font-medium">Que deje {deja} %</p>
        <p className="text-[1.125rem] font-light tabular-nums">{enDinero(saldria)}</p>
      </div>
      <Deslizador className="mt-3" etiqueta="Cuánto quieres que deje" texto={`${deja} por ciento`} min={40} max={95} paso={1} valor={Math.max(40, Math.min(95, deja))} alCambiar={setQuiero} />
      <Continuo>
        {saldria !== p.precio && (
          <Boton key="ponerle"
            tono="secundario"
            talla="chico"
            className="a-asoma mt-3"
            onClick={() => {
              d.anota(editar(p.id, { precio: saldria }))
              setQuiero(null)
              momento('opcion')
            }}
            data-sonido="ninguno"
          >
            Ponerle {enDinero(saldria)}
          </Boton>
        )}
      </Continuo>
    </div>
  )
}

/** Sin receta se empieza con la de uno parecido, o escribiendo el primer insumo. */
function EmpezarCon({ p, d }: { p: Platillo; d: Deshacer }) {
  const a = useAlmacen()
  const parecidos = enCarta(useCarta()).filter((x) => x.categoria === p.categoria && x.id !== p.id && conReceta(a, x)).slice(0, 3)
  if (!parecidos.length) return null
  return (
    <div className="flex flex-wrap gap-2">
      {parecidos.map((x) => (
        <Boton key={x.id} tono="secundario" talla="chico" antes={Copy01Icon} onClick={() => d.anota(copiarReceta(x.id, p.id))}>
          Como {x.nombre.split(' ').slice(0, 2).join(' ')}
        </Boton>
      ))}
    </div>
  )
}

export function Receta({ p, d, alVoltear }: { p: Platillo; d: Deshacer; alVoltear: () => void }) {
  const a = useAlmacen()
  /** La preparación en la que se entró («Guacamole»), o el platillo. */
  const [dentro, setDentro] = useState<string | null>(null)
  const [abierto, setAbierto] = useState<string | null>(null)
  useEffect(() => mirarAlmacen({ receta: p.id }), [p.id])
  const lista = yaLlego(a, `receta ${p.id}`)
  // La que se dio de alta aquí mismo cambia de id en cuanto se guarda.
  const prep = a.preparaciones.find((x) => dentro !== null && x.id === idReal(dentro))
  const renglones = prep?.renglones ?? a.recetas[p.id] ?? []
  const costo = prep ? costoDePreparacion(a, prep.id) : costoDe(a, p.id)
  const faltan = prep ? [] : sinCosto(a, p.id)
  const alcanza = prep ? null : alcanzaPara(a, p.id)
  const margen = margenPb(BigInt(Math.round(p.precio * 100)), costo)
  const pon = (r: readonly Renglon[]) => {
    d.anota(prep ? guardarPreparacion({ ...prep, renglones: r }) : ponerReceta(p.id, r))
    momento('opcion')
  }
  const usan = prep ? losQueUsanLaPrep(a, prep.id) : 0
  return (
    <div className="grid grid-cols-1 gap-5">
      <div className="flex items-center gap-2">
        <button type="button" onClick={prep ? () => setDentro(null) : alVoltear} aria-label={prep ? `Volver a ${p.nombre}` : 'Volver a la ficha'} data-sonido="ninguno" className="a-redondo press shrink-0 cursor-pointer">
          <Ico icon={ArrowLeft01Icon} size={18} />
        </button>
        <div className="min-w-0">
          <h3 className="text-[1.0625rem] leading-snug font-medium text-balance">{prep?.nombre ?? p.nombre}</h3>
          {prep ? (
            <p className="a-etiqueta flex flex-wrap items-baseline gap-x-1">
              De una tanda salen
              <NumeroEnSuLugar valor={Number(prep.rinde)} etiqueta="Cuánto sale de una tanda" despues={prep.unidad} decimales={2} alGuardar={(n) => d.anota(guardarPreparacion({ ...prep, rinde: String(n) }))} />{!a.servidor && <>· {usan === 1 ? 'la usa 1 platillo' : `la usan ${usan} platillos`}</>}
            </p>
          ) : (
            <p className="a-etiqueta tabular-nums">Se vende en {enDinero(p.precio)}</p>
          )}
        </div>
      </div>

      {renglones.length > 0 && (
        <div>
          <div className="flex items-end justify-between gap-3">
            <p>
              <span className="a-etiqueta block">Cuesta</span>
              <span className="text-[2rem] leading-none font-light tracking-[-0.03em] tabular-nums">{costo === null ? '—' : mxn(Number(costo) / 100)}</span>
            </p>
            {!prep && margen !== null && costo !== null && (
              <p className="text-right">
                <span className="a-etiqueta block tabular-nums">Te quedan {mxn((Math.round(p.precio * 100) - Number(costo)) / 100)}</span>
                <span className="text-[2rem] leading-none font-light tracking-[-0.03em] tabular-nums">{Math.round(margen / 100)} %</span>
              </p>
            )}
          </div>
          {!prep && costo !== null && <EnQueSeVa a={a} renglones={renglones} precio={p.precio} />}
          {faltan.length > 0 && <p className="mt-2 text-[0.875rem] text-alerta">Falta lo que cuesta: {faltan.map((id) => insumoDe(a, id)?.nombre.toLowerCase()).join(', ')}. Se pone solo al comprarlo.</p>}
        </div>
      )}

      {!lista && <p role="status" className="text-[0.9375rem] text-suave">{a.servidor?.porque ?? 'Buscando la receta'}</p>}
      {lista && <AgregarRenglon a={a} en={prep?.id ?? null} ya={renglones} alAgregar={(r) => pon([...renglones, r])} d={d} />}
      {lista && renglones.length === 0 && !prep && <EmpezarCon p={p} d={d} />}

      {renglones.length > 0 && (
        <Continuo como="ul" className="-mt-2 divide-y divide-raya">
          {renglones.map((r) => (
            <RenglonDeReceta
              key={`${r.de}-${r.id}`}
              a={a}
              r={r}
              primero={alcanza?.primero === r.id}
              abierto={abierto === r.id}
              alAbrir={(x) => setAbierto(x ? r.id : null)}
              alEntrar={() => {
                setAbierto(null)
                setDentro(r.id)
              }}
              alCambiar={(c) => pon(renglones.map((x) => (x === r ? { ...r, ...c } : x)))}
              alQuitar={() => pon(renglones.filter((x) => x !== r))}
            />
          ))}
        </Continuo>
      )}

      {alcanza && (
        <p className="text-[0.9375rem] text-pretty">
          {alcanza.platillos === 0 ? 'Hoy no alcanza para ninguno: ' : `Hay para ${alcanza.platillos}. Primero se acaba `}
          <span className="font-medium">{insumoDe(a, alcanza.primero)?.nombre.toLowerCase()}</span>
          {alcanza.platillos === 0 ? ` queda en ${enPalabras(insumoDe(a, alcanza.primero)?.existencia ?? '0', insumoDe(a, alcanza.primero)?.unidad ?? 'g')}.` : '.'}
        </p>
      )}
      {!prep && costo !== null && <PrecioQueDeja p={p} costo={costo} d={d} />}
    </div>
  )
}

/** Cuántos platillos la llevan, directo o dentro de otra. */
function losQueUsanLaPrep(a: Almacen, id: string) {
  const lleva = (r: readonly Renglon[], hondo = 0): boolean => hondo < 6 && r.some((x) => x.de === 'preparacion' && (x.id === id || lleva(a.preparaciones.find((p) => p.id === x.id)?.renglones ?? [], hondo + 1)))
  return Object.values(a.recetas).filter((r) => lleva(r)).length
}
