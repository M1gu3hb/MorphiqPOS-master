import { ArrowLeft01Icon, Delete02Icon, Search01Icon, Undo02Icon } from '@hugeicons/core-free-icons'
import { useEffect, useMemo, useRef, useState } from 'react'

import { buscar, dondeSeGuarda, enPalabras, insumoDe, loQueNoCuadro, type DelServidor, type InsumoDelAlmacen, type LugarId, type Operacion } from '~/data/almacen'
import { platillo } from '~/data/menu'
import { mxn } from '~/data/restaurante'
import { momento } from '~/momentos'
import { ahora, anotarConteo, deshacerOperacion, useAlmacen } from '~/site/almacen'
import { enCarta, mirarCarta, useCarta } from '~/site/carta'
import { despues } from '~/site/datos/gesto'

import { conReceta } from '../negocio/cuentas'
import { cx, Ico } from '../base'
import { Continuo } from '../continuo'
import { Boton, Segmentado } from '../controles'
import { CAMPO, teclear, Teclado } from '../entradas'
import { Hoja } from '../hoja'
import { Tarjeta } from '../tarjeta'
import { comoCuadro, queHora } from './dicho'
import { Envase } from './envase'
import { Salio } from './salio'

// CONTAR (P20): un insumo a la vez, en el orden en que se camina. Se teclea lo que hay y el envase se llena hasta ahí. Cuánto
// debía haber se dice después, no antes: así se cuenta de verdad. Cada conteo queda guardado solo, aunque se deje a medias.

const enGrande = (i: InsumoDelAlmacen) => i.unidad !== 'pieza' && Math.max(Number(i.lleno), Number(i.existencia ?? 0)) >= 1000
const comoSeCuenta = (i: InsumoDelAlmacen) => (i.unidad === 'pieza' ? 'piezas' : enGrande(i) ? (i.unidad === 'g' ? 'kg' : 'L') : i.unidad)
/** Lo tecleado, en la medida en que se guarda. */
const aCantidad = (i: InsumoDelAlmacen, t: string) => String(Math.round(Number(t) * (enGrande(i) ? 1000 : 1) * 100) / 100)

/** Lo que se lleva contado. Vive fuera de la pantalla: si se sale a medio contar, al volver sigue donde iba. */
let llevaContado: readonly Hecho[] = []
type Hecho = { insumo: string; operacion: string; conto: string }
/** Sobre los de ahora: con el motor contesta después, y mientras pudo deshacerse otro. */
type Hace = (hace: (h: readonly Hecho[]) => readonly Hecho[]) => void

/** «Faltan 320 g, $71». Lo que no cuadra se dice con su dinero. */
function Diferencia({ i, h }: { i: InsumoDelAlmacen; h: Hecho }) {
  const { dice, falta, cuadra, valor } = comoCuadro(useAlmacen(), i, h.operacion)
  return (
    <span className={cx(falta && 'text-alerta', cuadra && 'text-bien')}>
      {dice}
      {valor !== null && valor !== 0 && `, ${mxn(Math.abs(valor) / 100)}`}
    </span>
  )
}

function UnoPorUno({ lugar, hechos, alHacer }: { lugar: LugarId; hechos: readonly Hecho[]; alHacer: Hace }) {
  const a = useAlmacen()
  const lista = useMemo(() => a.insumos.filter((i) => i.lugar === lugar && i.existencia !== null).map((i) => i.id), [a.insumos, lugar])
  // Por su id y no por su lugar en la lista: puede llegar uno nuevo mientras se cuenta.
  const [cual, setCual] = useState(() => lista.find((id) => !hechos.some((h) => h.insumo === id)) ?? lista[0])
  const [guardando, setGuardando] = useState(false)
  const [escrito, setEscrito] = useState('')
  const caja = useRef<HTMLDivElement>(null)
  // Con teclado de verdad se empieza a teclear sin tocar nada.
  useEffect(() => {
    if (matchMedia('(hover: hover) and (pointer: fine)').matches) caja.current?.focus({ preventScroll: true })
  }, [])
  useEffect(() => setEscrito(''), [cual])
  const i = insumoDe(a, lista[Math.max(0, lista.indexOf(cual ?? ''))] ?? '')
  const ya = hechos.find((h) => h.insumo === i?.id)
  const contados = lista.filter((id) => hechos.some((h) => h.insumo === id)).length
  if (!i) return <p className="py-8 text-center text-[0.9375rem] text-suave">Aquí no hay nada que contar.</p>
  const cantidad = escrito === '' ? null : aCantidad(i, escrito)
  const mueve = (n: number) => setCual((c) => lista[(Math.max(0, lista.indexOf(c ?? '')) + n + lista.length) % lista.length])
  const sigue = () => mueve(1)
  const guarda = () => {
    if (cantidad === null) return sigue()
    if (guardando) return
    setGuardando(true)
    despues(anotarConteo(i.id, cantidad, undefined, ya?.operacion), (r) => {
      setGuardando(false)
      momento(Number(r.diferencia) === 0 ? 'opcion' : 'agregar')
      alHacer((h) => [{ insumo: i.id, operacion: r.operacion, conto: cantidad }, ...h.filter((x) => x.insumo !== i.id)])
      if (contados + (ya ? 0 : 1) < lista.length) sigue()
      else setEscrito('')
    }, () => setGuardando(false))
  }
  const pulsa = (t: string) => setEscrito((e) => teclear(e, t))
  return (
    <div
      ref={caja}
      tabIndex={0}
      role="group"
      aria-label={`Contar ${i.nombre}`}
      onKeyDown={(e) => {
        if (/^\d$/.test(e.key) || e.key === '.') pulsa(e.key)
        else if (e.key === 'Backspace') setEscrito((x) => x.slice(0, -1))
        else if (e.key === 'Enter' && e.target === e.currentTarget) guarda()
        else if (e.key === 'ArrowLeft') mueve(-1)
        else if (e.key === 'ArrowRight') sigue()
        else return
        e.preventDefault()
      }}
      className="a-contar"
    >
      <div className="a-contar-cosa">
        <div className="flex items-center justify-between gap-3">
          <button type="button" aria-label="El anterior" onClick={() => mueve(-1)} className="a-redondo press cursor-pointer">
            <Ico icon={ArrowLeft01Icon} size={18} />
          </button>
          <p className="a-etiqueta tabular-nums">{contados === lista.length ? 'Todo contado' : `${contados} de ${lista.length} contados`}</p>
          <Boton tono="fantasma" talla="chico" onClick={sigue}>
            Luego
          </Boton>
        </div>
        <span key={i.id} className="a-contar-envase a-asoma">
          <Envase i={i} hay={cantidad ?? (ya ? ya.conto : '0')} />
        </span>
        <div key={`dice-${i.id}`} className="a-asoma text-center">
          <h2 className="text-[1.375rem] leading-tight font-medium text-balance">{i.nombre}</h2>
          <p aria-live="polite" className={cx('mt-1 text-[3rem] leading-none font-light tracking-[-0.04em] tabular-nums', cantidad === null && 'text-tenue')}>
            {escrito || (ya ? String(Number(ya.conto) / (enGrande(i) ? 1000 : 1)) : '0')}
            <span className="ml-1.5 text-[1.125rem] tracking-normal text-suave">{comoSeCuenta(i)}</span>
          </p>
          <p className="a-etiqueta mt-2 min-h-5">{ya && cantidad === null ? <Diferencia i={i} h={ya} /> : i.presentacion && i.unidad !== 'pieza' ? `${i.presentacion.nombre} de ${enPalabras(i.presentacion.trae, i.unidad)}` : ''}</p>
        </div>
      </div>
      <div className="a-contar-teclas">
        <Teclado etiqueta={`Cuánto hay de ${i.nombre}`} alPulsar={pulsa} />
        <Boton onClick={guarda} disabled={cantidad === null && !ya} cargando={guardando} data-sonido="ninguno" className="mt-3 w-full">
          {cantidad === null && ya ? 'Está bien' : 'Esto hay'}
        </Boton>
      </div>
    </div>
  )
}

/** Lo contado, con lo que no cuadró arriba. Tocar deshacer regresa ese conteo. */
function LoContado({ hechos, alHacer }: { hechos: readonly Hecho[]; alHacer: Hace }) {
  const a = useAlmacen()
  const valor = new Map(hechos.map((h) => [h.operacion, loQueNoCuadro(a, h.insumo, h.operacion).valor ?? 0]))
  const faltan = [...valor.values()].reduce((s, v) => s + Math.min(0, v), 0)
  return (
    <>
      <Continuo>
        {hechos.length ? (
          <div key="suma" className="pb-3">
            <p className="text-[2rem] leading-none font-light tracking-[-0.03em] tabular-nums">{mxn(Math.abs(faltan) / 100)}</p>
            <p className="a-etiqueta mt-1">{faltan === 0 ? 'No falta nada de lo contado' : 'de lo que falta'}</p>
          </div>
        ) : (
          <p key="nada" className="text-[0.9375rem] text-suave">Aquí se va juntando lo que cuentes.</p>
        )}
      </Continuo>
      <Continuo como="ul" className="divide-y divide-raya">
        {[...hechos].sort((x, y) => valor.get(x.operacion)! - valor.get(y.operacion)!).map((h) => {
          const i = insumoDe(a, h.insumo)
          if (!i) return null
          return (
            <li key={h.insumo} className="flex min-h-12 items-center gap-3 py-1.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[0.9375rem]">{i.nombre}</span>
                <span className="a-etiqueta block tabular-nums"><Diferencia i={i} h={h} /></span>
              </span>
              <span className="shrink-0 text-[0.9375rem] tabular-nums">{enPalabras(h.conto, i.unidad)}</span>
              <button type="button" aria-label={`Deshacer el conteo de ${i.nombre}`} onClick={() => {
                despues(deshacerOperacion(h.operacion), () => {
                  momento('deshacer')
                  alHacer((l) => l.filter((x) => x.operacion !== h.operacion))
                }, () => momento('error'))
              }} className="press -mr-2 grid size-11 shrink-0 cursor-pointer place-items-center text-suave">
                <Ico icon={Undo02Icon} size={17} />
              </button>
            </li>
          )
        })}
      </Continuo>
    </>
  )
}

/** Algo se tiró: qué, cuánto y por qué. Primero lo que más se tira y los platillos, que también se queman. */
function SeTiro({ abierta, alCerrar }: { abierta: boolean; alCerrar: () => void }) {
  const a = useAlmacen()
  const carta = enCarta(useCarta())
  // Con el motor, cuáles tienen receta lo dice la carta.
  useEffect(() => (abierta ? mirarCarta(null) : undefined), [abierta])
  const [busca, setBusca] = useState('')
  const [que, setQue] = useState<{ insumo: string } | { platillo: string } | null>(null)
  const cierra = () => {
    setBusca('')
    setQue(null)
    alCerrar()
  }
  const tiradas = new Map<string, number>()
  for (const o of a.operaciones) if (o.tipo === 'merma') for (const m of o.movimientos) tiradas.set(m.insumo, (tiradas.get(m.insumo) ?? 0) + 1)
  const insumos = (busca ? buscar(a.insumos, busca) : [...a.insumos].sort((x, y) => (tiradas.get(y.id) ?? 0) - (tiradas.get(x.id) ?? 0))).slice(0, 6)
  const platillos = (busca ? buscar(carta, busca) : carta).filter((p) => conReceta(a, p)).slice(0, busca ? 4 : 0)
  const i = que && 'insumo' in que ? insumoDe(a, que.insumo) : undefined
  const p = que && 'platillo' in que ? carta.find((x) => x.id === que.platillo) : undefined
  return (
    <Hoja abierta={abierta} alCerrar={cierra} titulo={i?.nombre ?? p?.nombre ?? 'Qué se tiró'}>
      {que && (i || p) ? (
        <div key="cuanto" className="a-asoma">
          <Salio que={que} nombre={i?.nombre ?? p!.nombre} unidad={i?.unidad ?? p?.peso?.unidad ?? 'platillo'} alListo={cierra} />
        </div>
      ) : (
        <div key="cual" className="a-asoma grid grid-cols-1 gap-4">
          <label className="relative">
            <Ico icon={Search01Icon} size={18} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-suave" />
            <input type="search" aria-label="Buscar un insumo o un platillo" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Aguacate, o el platillo que se quemó" className={cx(CAMPO, 'pl-11')} />
          </label>
          <ul>
            {insumos.map((x) => (
              <li key={x.id}>
                <button type="button" onClick={() => setQue({ insumo: x.id })} className="press flex min-h-14 w-full cursor-pointer items-center gap-3 text-left">
                  <span className="a-renglon-envase"><Envase i={x} /></span>
                  <span className="min-w-0 truncate text-[0.9375rem] font-medium">{x.nombre}</span>
                </button>
              </li>
            ))}
            {platillos.map((x) => (
              <li key={x.id}>
                <button type="button" onClick={() => setQue({ platillo: x.id })} className="press flex min-h-14 w-full cursor-pointer items-center gap-3 text-left">
                  <span className="min-w-0 pl-1">
                    <span className="block truncate text-[0.9375rem] font-medium">{x.nombre}</span>
                    <span className="a-etiqueta block">{x.peso ? 'Lo que pesaba' : 'El platillo completo'}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Hoja>
  )
}

type Tirado = DelServidor['tirado'][number]
/** Lo de aquí quita una sola de la lista del servidor, la de la misma persona: la hora viene en segundos y a dos les puede tocar la misma. */
const sinLoDeAqui = (tirado: readonly Tirado[], aqui: readonly Operacion[]) =>
  aqui.reduce<readonly Tirado[]>((quedan, o) => {
    const iguales = quedan.filter((t) => t.cuando === o.cuando && t.tipo === o.tipo)
    const suya = iguales.find((t) => t.quien === o.quien) ?? (o.deshecha ? undefined : iguales[0])
    return suya ? quedan.filter((t) => t !== suya) : quedan
  }, tirado)

function LoQueSeTiro() {
  const a = useAlmacen()
  const hoy = new Date(ahora()).toDateString()
  const aqui = a.operaciones.filter((o) => o.tipo === 'merma' || o.tipo === 'consumo')
  const de = aqui.filter((o) => !o.deshecha && new Date(o.cuando).toDateString() === hoy).reverse()
  // Lo que se anotó en otro aparato, o antes de recargar: se ve, y se deshace desde su insumo.
  const deOtros = sinLoDeAqui(a.servidor?.tirado ?? [], aqui)
  return (
    <Continuo como="ul" className="divide-y divide-raya">
      {!de.length && !deOtros.length && <li key="nada" className="text-[0.9375rem] text-suave">Hoy no se ha tirado nada.</li>}
      {de.map((o) => {
        const valor = o.total ?? o.movimientos.reduce((s, m) => s + Math.abs(m.valor ?? 0), 0)
        const que = o.platillo ? platillo(o.platillo)?.nombre : o.movimientos.length === 1 ? insumoDe(a, o.movimientos[0]!.insumo)?.nombre : `${o.movimientos.length} insumos`
        return (
          <li key={o.id} className="flex min-h-12 items-center gap-3 py-1.5">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[0.9375rem]">{que}</span>
              <span className="a-etiqueta block">{o.dice}, {queHora(o.cuando)}</span>
            </span>
            <span className="shrink-0 text-[0.9375rem] tabular-nums">{mxn(valor / 100)}</span>
            <button type="button" aria-label={`Deshacer: ${o.dice}`} onClick={() => {
              despues(deshacerOperacion(o.id), () => momento('deshacer'), () => momento('error'))
            }} className="press -mr-2 grid size-11 shrink-0 cursor-pointer place-items-center text-suave">
              <Ico icon={Undo02Icon} size={17} />
            </button>
          </li>
        )
      })}
      {deOtros.map((t) => (
        <li key={t.id} className="flex min-h-12 items-center gap-3 py-1.5">
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[0.9375rem]">{t.que}</span>
            <span className="a-etiqueta block">{t.dice}, {queHora(t.cuando)}{t.quien && `, ${t.quien}`}</span>
          </span>
        </li>
      ))}
    </Continuo>
  )
}

export function Contar() {
  const a = useAlmacen()
  const lugares = dondeSeGuarda(a)
  const [elegido, setLugar] = useState<LugarId>(lugares[0]?.id ?? '')
  const lugar = lugares.some((l) => l.id === elegido) ? elegido : (lugares[0]?.id ?? '')
  const [llevo, setLlevo] = useState(llevaContado)
  // Lo que se deshizo en otro lado, o es de otro día, ya no cuenta.
  const hoy = new Date(ahora()).toDateString()
  const hechos = llevo.filter((h) => a.operaciones.some((o) => o.id === h.operacion && !o.deshecha && new Date(o.cuando).toDateString() === hoy))
  const setHechos: Hace = (hace) => {
    llevaContado = hace(llevaContado)
    setLlevo(llevaContado)
  }
  const [tira, setTira] = useState(false)
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
      <Tarjeta i={1} hueco="lg:col-span-7" className="p-5 sm:p-7">
        {lugares.length > 1 && <Segmentado className="a-reparte" etiqueta="Dónde se cuenta" opciones={lugares.map((l) => ({ value: l.id, label: l.nombre }))} valor={lugar} alCambiar={setLugar} />}
        <UnoPorUno key={lugar} lugar={lugar} hechos={hechos} alHacer={setHechos} />
      </Tarjeta>
      <div className="grid grid-cols-1 gap-4 lg:col-span-5">
        <Tarjeta i={2} className="p-5 sm:p-6">
          <h2 className="mb-3 text-[1.0625rem] font-medium">Lo contado</h2>
          <LoContado hechos={hechos} alHacer={setHechos} />
        </Tarjeta>
        <Tarjeta i={3} className="p-5 sm:p-6">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 className="text-[1.0625rem] font-medium">Se tiró hoy</h2>
            <Boton tono="secundario" talla="chico" antes={Delete02Icon} onClick={() => setTira(true)} aria-haspopup="dialog">
              Se tiró algo
            </Boton>
          </div>
          <LoQueSeTiro />
        </Tarjeta>
      </div>
      <SeTiro abierta={tira} alCerrar={() => setTira(false)} />
    </div>
  )
}
