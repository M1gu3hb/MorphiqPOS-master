import { Search01Icon, ShoppingBasket01Icon } from '@hugeicons/core-free-icons'
import { useState } from 'react'

import { buscar, dondeSeGuarda, insumoDe, nivelEn, porComprar, proveedorDe, valorDelAlmacen } from '~/data/almacen'
import { comoViene } from '~/data/nota-compra'
import { mxn0 } from '~/data/restaurante'
import { ahora, useAlmacen } from '~/site/almacen'

import { cx, Ico } from '../base'
import { Continuo } from '../continuo'
import { Boton } from '../controles'
import { CAMPO } from '../entradas'
import { Tarjeta } from '../tarjeta'
import { Anaquel } from './anaquel'
import { queDia } from './dicho'
import { FichaDeInsumo } from './insumo'

const DIA = 86_400_000

/** Lo que falta, ya hecho nota: quién lo trae, cuándo pasa y cuánto va a ser. De aquí sale la compra. */
function FaltaComprar({ alComprar, alTocar }: { alComprar: (proveedor: string | null) => void; alTocar: (id: string) => void }) {
  const a = useAlmacen()
  const hoy = ahora()
  const notas = porComprar(a, hoy)
  const [abierta, setAbierta] = useState<string | null | undefined>(undefined)
  const cual = abierta === undefined ? (notas[0]?.proveedor ?? null) : abierta
  if (!notas.length) return <p className="text-[0.9375rem] text-suave">No falta nada hasta que vuelvan a pasar.</p>
  return (
    <ul className="divide-y divide-raya">
      {notas.map((n) => {
        const p = proveedorDe(a, n.proveedor)
        const es = n.proveedor === cual
        return (
          <li key={n.proveedor ?? 'sin'} className="py-1">
            <button type="button" aria-expanded={es} onClick={() => setAbierta(es ? '-' : n.proveedor)} className="press flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 text-left">
              <span className="min-w-0">
                <span className="block truncate text-[0.9375rem] font-medium">{p?.nombre ?? 'Sin proveedor'}</span>
                <span className={cx('a-etiqueta block', n.viene === 0 && 'text-alerta')}>{p ? `Pasa ${queDia(hoy + n.viene * DIA, hoy)}` : 'Cuando alguien vaya'}</span>
              </span>
              <span className="shrink-0 text-[1.0625rem] font-light tabular-nums">{mxn0(n.total / 100)}</span>
            </button>
            <Continuo>
              {es && (
                <div key="nota" className="pb-3">
                  <ul>
                    {n.renglones.map((r) => {
                      const i = insumoDe(a, r.insumo)
                      if (!i) return null
                      return (
                        <li key={r.insumo}>
                          <button type="button" onClick={() => alTocar(r.insumo)} className="press flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 text-left text-[0.9375rem]">
                            <span className="min-w-0 truncate">{i.nombre}</span>
                            <span className="shrink-0 text-suave tabular-nums">
                              {r.cuantas} {comoViene(i, r.cuantas)}
                            </span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                  <Boton tono={n === notas[0] ? 'primario' : 'secundario'} antes={ShoppingBasket01Icon} onClick={() => alComprar(n.proveedor)} className="mt-2 w-full">
                    Ya lo trajo
                  </Boton>
                </div>
              )}
            </Continuo>
          </li>
        )
      })}
    </ul>
  )
}

export function QueHay({ alComprar }: { alComprar: (proveedor: string | null) => void }) {
  const a = useAlmacen()
  const hoy = ahora()
  const [busca, setBusca] = useState('')
  const [soloPoco, setSoloPoco] = useState(false)
  const [elegido, setElegido] = useState<string | null>(null)
  const seAcaba = a.insumos.filter((i) => ['poco', 'nada'].includes(nivelEn(a, i, hoy)))
  const vistos = busca ? buscar(a.insumos, busca) : soloPoco ? seAcaba : a.insumos
  const vale = valorDelAlmacen(a)
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
      <Tarjeta i={1} hueco="lg:col-span-8" className="p-5 sm:p-7">
        <div className="flex flex-wrap items-center gap-3">
          <label className="relative min-w-0 flex-1 basis-56">
            <Ico icon={Search01Icon} size={18} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-suave" />
            <input type="search" aria-label="Buscar en el almacén" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder={a.insumos[0]?.nombre ?? 'Arrachera'} className={cx(CAMPO, 'pl-11')} />
          </label>
          <div className="flex gap-2" role="group" aria-label="Qué se ve">
            <button type="button" aria-pressed={!soloPoco} onClick={() => setSoloPoco(false)} className="a-pestana press cursor-pointer">
              Todo
            </button>
            <button type="button" aria-pressed={soloPoco} onClick={() => setSoloPoco(true)} className="a-pestana press cursor-pointer tabular-nums">
              Se acaba {seAcaba.length}
            </button>
          </div>
        </div>
        <div className="mt-6 grid grid-cols-1 gap-7">
          {dondeSeGuarda(a).map((l) => (
            <Anaquel key={l.id} nombre={l.nombre} hoy={hoy} insumos={vistos.filter((i) => i.lugar === l.id)} elegido={elegido} alTocar={setElegido} />
          ))}
          {vistos.length === 0 && <p className="py-8 text-center text-[0.9375rem] text-suave">{busca ? `No hay «${busca}» en el almacén.` : a.insumos.length ? 'Hay de todo.' : 'Todavía no hay nada. Entra con la primera compra.'}</p>}
        </div>
      </Tarjeta>
      <div className="grid grid-cols-1 gap-4 lg:sticky lg:top-6 lg:col-span-4">
        <Tarjeta i={2} className="p-5 sm:p-6">
          <h2 className="text-[1.0625rem] font-medium">Falta comprar</h2>
          <div className="mt-2">
            <FaltaComprar alComprar={alComprar} alTocar={setElegido} />
          </div>
        </Tarjeta>
        <Tarjeta i={3} className="p-5 sm:p-6">
          <p className="a-etiqueta">Lo que hay vale</p>
          <p className="mt-1 text-[2rem] leading-none font-light tracking-[-0.03em] tabular-nums">{mxn0(vale.centavos / 100)}</p>
          {vale.sinCosto > 0 && <p className="a-etiqueta mt-2">{vale.sinCosto === 1 ? 'Falta uno que todavía no tiene costo' : `Faltan ${vale.sinCosto} que todavía no tienen costo`}</p>}
        </Tarjeta>
      </div>
      <FichaDeInsumo id={elegido} alCerrar={() => setElegido(null)} />
    </div>
  )
}
