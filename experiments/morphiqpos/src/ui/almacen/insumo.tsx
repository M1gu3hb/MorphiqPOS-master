import { Delete02Icon, PackageIcon, Undo02Icon } from '@hugeicons/core-free-icons'
import { useEffect, useState } from 'react'

import { alcanzanLosDe, enPalabras, historiaDe, insumoDe, loQueNoCuadro, noSeDeshace, POR_CUANTO, type Almacen, type InsumoDelAlmacen } from '~/data/almacen'
import { platillo } from '~/data/menu'
import { momento } from '~/momentos'
import { ahora, anotarConteo, deshacerOperacion, guardarInsumo, mirarAlmacen, useAlmacen } from '~/site/almacen'
import { despues } from '~/site/datos/gesto'

import { avisar } from '../aviso'
import { cx, Ico } from '../base'
import { Continuo } from '../continuo'
import { Boton } from '../controles'
import { NumeroEnSuLugar, TextoEnSuLugar } from '../en-su-lugar'
import { Hoja } from '../hoja'
import { Selector } from '../menus'
import { comoCuadro, comoSeDice, conMayuscula, cuantoQueda, queDia, queHora } from './dicho'
import { Envase } from './envase'
import { Llego, Salio } from './salio'

const DIA = 86_400_000
const DIAS_A_LA_VISTA = 14
const [ANCHO, ALTO] = [320, 84]

/** Cuánto hubo cada día: baja con lo vendido y sube de golpe con cada compra. */
function Curva({ a, i, hoy }: { a: Almacen; i: InsumoDelAlmacen; hoy: number }) {
  const desde = hoy - DIAS_A_LA_VISTA * DIA
  const puntos = historiaDe(a, i.id).filter((h) => h.operacion.cuando >= desde).map((h) => ({ t: h.operacion.cuando, n: Math.max(0, Number(h.quedo)) })).reverse()
  if (puntos.length < 3) return null
  const tope = Math.max(...puntos.map((p) => p.n)) * 1.08 || 1
  const x = (t: number) => ((t - desde) / (hoy - desde)) * ANCHO
  const y = (n: number) => ALTO - (n / tope) * ALTO
  const linea = puntos.map((p, k) => `${k ? `H${x(p.t).toFixed(1)}V` : `M${x(p.t).toFixed(1)} `}${y(p.n).toFixed(1)}`).join('') + `H${ANCHO}`
  return (
    <figure>
      <svg viewBox={`0 0 ${ANCHO} ${ALTO}`} preserveAspectRatio="none" role="img" aria-label={`Lo que ha habido de ${i.nombre} en catorce días`} className="a-curva" style={{ '--de': i.color } as React.CSSProperties}>
        <path className="a-curva-lleno" d={`${linea}V${ALTO}H${x(puntos[0]!.t).toFixed(1)}Z`} />
        <path className="a-curva-raya" d={linea} vectorEffect="non-scaling-stroke" />
      </svg>
      <figcaption className="a-etiqueta mt-1.5 flex justify-between">
        <span>{conMayuscula(queDia(desde, hoy))}</span>
        <span>Hoy</span>
      </figcaption>
    </figure>
  )
}

const VISIBLES = 8
/** Todo lo que le pasó, de lo último hacia atrás. Lo vendido de un día se junta: lo demás se puede deshacer. */
function Historia({ a, i, hoy }: { a: Almacen; i: InsumoDelAlmacen; hoy: number }) {
  const [todo, setTodo] = useState(false)
  const filas = historiaDe(a, i.id).reduce<{ clave: string; dice: string; cuando: number; suma: number; quedo: string; primero: boolean; deshacer?: string; deshecha: boolean }[]>((f, h) => {
    const o = h.operacion
    const dia = new Date(o.cuando).toDateString()
    const ultima = f.at(-1)
    if (o.tipo === 'venta' && ultima?.clave === dia) return [...f.slice(0, -1), { ...ultima, suma: ultima.suma + Number(h.cantidad) }]
    return [...f, { clave: o.tipo === 'venta' ? dia : o.id, dice: comoSeDice(o), cuando: o.cuando, suma: Number(h.cantidad), quedo: h.quedo, primero: o.tipo === 'conteo' && loQueNoCuadro(a, i.id, o.id).primero, deshecha: o.deshecha !== undefined, ...(o.tipo !== 'venta' && !o.deshecha && !o.fija && !noSeDeshace(a, o.id) && { deshacer: o.id }) }]
  }, [])
  return (
    <div>
      <h3 className="text-[0.9375rem] font-medium">Qué ha pasado</h3>
      <Continuo como="ul" className="mt-1 divide-y divide-raya">
        {filas.slice(0, todo ? undefined : VISIBLES).map((f) => (
          <li key={`${f.clave}-${f.cuando}`} className={cx('flex min-h-12 items-center gap-3 py-1.5', f.deshecha && 'line-through opacity-60')}>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[0.9375rem]">{f.dice}</span>
              <span className="a-etiqueta block">{conMayuscula(queDia(f.cuando, hoy))}{f.deshacer && `, ${queHora(f.cuando)}`}</span>
            </span>
            <span className="shrink-0 text-right text-[0.9375rem] tabular-nums">
              {!f.primero && f.suma > 0 ? '+' : ''}
              {enPalabras(f.primero ? f.quedo : String(Math.round(f.suma * 100) / 100), i.unidad)}
              <span className="a-etiqueta block">{f.primero ? 'es lo que había' : `quedó ${enPalabras(f.quedo, i.unidad)}`}</span>
            </span>
            {f.deshacer && (
              <button type="button" aria-label={`Deshacer: ${f.dice}`} onClick={() => {
                despues(deshacerOperacion(f.deshacer!), (no) => {
                  momento(no ? 'error' : 'deshacer')
                  if (no) avisar({ titulo: 'Ya no se puede deshacer', detalle: no, tono: 'mal', icono: Undo02Icon })
                }, () => momento('error'))
              }} className="press -mr-2 grid size-11 shrink-0 cursor-pointer place-items-center text-suave">
                <Ico icon={Undo02Icon} size={17} />
              </button>
            )}
          </li>
        ))}
      </Continuo>
      {!todo && filas.length > VISIBLES && (
        <Boton tono="fantasma" talla="chico" onClick={() => setTodo(true)}>
          Ver lo de antes
        </Boton>
      )}
    </div>
  )
}

export function FichaDeInsumo({ id, alCerrar }: { id: string | null; alCerrar: () => void }) {
  const a = useAlmacen()
  const [tira, setTira] = useState(false)
  const [llego, setLlego] = useState(false)
  useEffect(() => (id ? mirarAlmacen({ insumo: id }) : undefined), [id])
  const hoy = ahora()
  const i = id ? insumoDe(a, id) : undefined
  const cierra = () => {
    setTira(false)
    setLlego(false)
    alCerrar()
  }
  if (!i) return <Hoja abierta={false} alCerrar={cierra} titulo="Insumo">{null}</Hoja>
  const q = cuantoQueda(a, i, hoy)
  const por = POR_CUANTO[i.unidad]
  const grande = i.unidad === 'pieza' ? null : i.unidad === 'g' ? 'kg' : 'L'
  const enGrande = grande !== null && Number(i.existencia ?? 0) >= 1000
  const usan = alcanzanLosDe(a, i.id)
  return (
    <Hoja abierta alCerrar={cierra} titulo={i.nombre} nota={q.dura || undefined}>
      <div className="grid grid-cols-1 gap-6">
        <div className="flex items-end gap-5">
          <span className="a-insumo-envase">
            <Envase i={i} />
          </span>
          <div className="min-w-0 pb-1">
            <p className="a-etiqueta">Hay</p>
            <p className="text-[2.25rem] leading-none font-light tracking-[-0.03em] tabular-nums">
              {i.existencia === null ? 'Sin cuenta' : (
                <NumeroEnSuLugar
                  valor={Math.round((Number(i.existencia) / (enGrande ? 1000 : 1)) * 100) / 100}
                  etiqueta={`Cuánto hay de ${i.nombre}`}
                  despues={i.unidad === 'pieza' ? undefined : enGrande ? grande! : i.unidad}
                  decimales={2}
                  alGuardar={(n) => {
                    despues(anotarConteo(i.id, String(Math.round(n * (enGrande ? 1000 : 1) * 100) / 100)), (r) => {
                      momento('opcion')
                      avisar({ titulo: `${i.nombre}: contado`, detalle: r.operacion ? comoCuadro(r.almacen, i, r.operacion).dice : undefined, icono: Undo02Icon, accion: r.operacion ? { texto: 'Deshacer', alHacer: () => void deshacerOperacion(r.operacion) } : undefined })
                    })
                  }}
                />
              )}
            </p>
          </div>
        </div>
        <Curva a={a} i={i} hoy={hoy} />
        <Continuo className="empty:hidden">
          {tira ? (
            <div key="tira" className="a-hundido rounded-ficha p-4">
              <Salio que={{ insumo: i.id }} nombre={i.nombre} unidad={i.unidad} alListo={() => setTira(false)} />
            </div>
          ) : llego ? (
            <div key="llego" className="a-hundido rounded-ficha p-4">
              <Llego i={i} alListo={() => setLlego(false)} />
            </div>
          ) : (
            i.existencia !== null && (
              <div key="pide" className="flex flex-wrap gap-2">
                <Boton tono="secundario" antes={Delete02Icon} onClick={() => setTira(true)}>
                  Se tiró o se usó
                </Boton>
                {a.servidor && (
                  <Boton tono="secundario" antes={PackageIcon} onClick={() => setLlego(true)}>
                    Llegó sin nota
                  </Boton>
                )}
              </div>
            )
          )}
        </Continuo>
        {usan.length > 0 && (
          <div>
            <h3 className="text-[0.9375rem] font-medium">Con lo que hay salen</h3>
            <ul className="mt-1">
              {usan.map((u) => (
                <li key={u.id} className="flex min-h-9 items-center justify-between gap-3 text-[0.9375rem]">
                  <span className="min-w-0 truncate">{u.nombre ?? platillo(u.id)?.nombre}</span>
                  <span className={cx('shrink-0 tabular-nums', u.alcanza === 0 ? 'text-mal' : 'text-suave')}>{u.alcanza === 0 ? 'ninguno' : u.alcanza}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="grid grid-cols-1 gap-1 border-t border-raya pt-4">
          <TextoEnSuLugar valor={i.nombre} etiqueta="Nombre del insumo" largo={40} puede={(t) => t.length >= 2} alGuardar={(nombre) => guardarInsumo({ ...i, nombre })} className="text-[0.9375rem] font-medium" />
          <div className="flex min-h-11 items-center justify-between gap-3">
            <p className="text-[0.9375rem]">Cuesta</p>
            <NumeroEnSuLugar valor={i.costo === null ? null : Math.round((i.costo * Number(por.cantidad)) / 10_000) / 100} etiqueta={`Lo que cuesta ${por.dice}`} antes="$" despues={por.dice} decimales={2} alGuardar={(n) => guardarInsumo({ ...i, costo: Math.round((n * 100 * 10_000) / Number(por.cantidad)) })} className="text-[0.9375rem] tabular-nums" />
          </div>
          <div className="flex min-h-11 items-center justify-between gap-3">
            <p className="text-[0.9375rem]">Lo trae</p>
            <Selector etiqueta={`Quién trae ${i.nombre}`} opciones={[...a.proveedores.map((p) => ({ value: p.id, label: p.nombre })), { value: '-', label: 'Se va por él' }]} valor={i.proveedor ?? '-'} alCambiar={(v) => guardarInsumo({ ...i, proveedor: v === '-' ? null : v })} />
          </div>
        </div>
        <Historia a={a} i={i} hoy={hoy} />
      </div>
    </Hoja>
  )
}
