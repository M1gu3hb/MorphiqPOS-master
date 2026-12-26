import { Add01Icon, Cancel01Icon, ShoppingBasket01Icon, Undo02Icon } from '@hugeicons/core-free-icons'
import { useState } from 'react'

import { entender, insumoDe, pasaEn, POR_CUANTO, proveedorDe, tocaPagar, type Almacen, type GastoFijo } from '~/data/almacen'
import { platillo } from '~/data/menu'
import { agregarA, conCuantas, conImporte, cuantoTrajo, empezarNota, leFalta, loQueSube, loQueTrajo, aNota, vieneDeA, totalDe, type Borrador, type ComoSePago } from '~/data/nota-compra'
import { enDinero, mxn } from '~/data/restaurante'
import { momento } from '~/momentos'
import { deshacerOperacion, diaDe, guardarInsumo, idReal, insumoNuevo, noSaleDeLaCaja, registrarCompra, registrarGasto, useAlmacen } from '~/site/almacen'
import { MOTOR } from '~/site/datos/encendido'
import { despues } from '~/site/datos/gesto'
import { useSesion } from '~/site/sesion'

import { avisar } from '../aviso'
import { cx, Ico } from '../base'
import { Continuo } from '../continuo'
import { Boton, Segmentado } from '../controles'
import { NumeroEnSuLugar, TextoEnSuLugar } from '../en-su-lugar'
import { CAMPO, Contador } from '../entradas'
import { Tarjeta } from '../tarjeta'
import { conMayuscula, queDia } from './dicho'
import { Envase } from './envase'

// COMPRAR (P21): la nota ya viene casi llena con lo que faltaba. Se corrige lo que cambió, se dice cómo se pagó y entra: sube
// el inventario, pone al día los costos y, si fue a crédito, queda por pagar. Todo eso con un botón, y se deshace con otro.

const DIA = 86_400_000
const PAGOS: readonly { value: ComoSePago; label: string }[] = [
  { value: 'efectivo', label: 'De la caja' },
  { value: 'transferencia', label: 'Transferencia' },
  { value: 'credito', label: 'A crédito' },
]
const CABEN = 4
/** Si no se pudo, lo dice. `luego`: sólo si se deshizo. */
const deshacer = (id: string, luego?: () => void) =>
  despues(deshacerOperacion(id), (no) => {
    momento(no ? 'error' : 'deshacer')
    if (no) avisar({ titulo: 'Ya no se puede deshacer', detalle: no, tono: 'mal', icono: Undo02Icon })
    else luego?.()
  }, () => momento('error'))
/** Con el motor, si se perdió la respuesta, no se sabe con cuál se deshace: está en «Lo último». */
const conDeshacer = (id: string, luego?: () => void) => (id ? { texto: 'Deshacer', alHacer: () => deshacer(id, luego) } : undefined)

/** «3 cajas leche»: se escribe como se dice. Lo que no está se da de alta aquí mismo. */
function QueMasTrajo({ a, b, alCambiar }: { a: Almacen; b: Borrador; alCambiar: (b: Borrador) => void }) {
  const [texto, setTexto] = useState('')
  const e = entender(texto, a.insumos.filter((i) => !b.renglones.some((r) => r.insumo === i.id)))
  const halla = texto ? e.halla.slice(0, CABEN) : []
  const pon = (id?: string) => {
    const i = insumoDe(a, id ?? '') ?? (e.nombre.length >= 3 ? insumoNuevo(e.nombre, e.unidad ?? 'pieza') : undefined)
    if (!i) return
    if (!id) guardarInsumo(i)
    const r = cuantoTrajo(i, e)
    alCambiar(agregarA(b, i, r.cuantas, r.trae))
    setTexto('')
    momento('agregar')
  }
  return (
    <div>
      <input
        type="text"
        aria-label="Qué más trajo"
        autoComplete="off"
        value={texto}
        placeholder="2 aguacate"
        onChange={(x) => setTexto(x.target.value)}
        onKeyDown={(x) => {
          if (x.key !== 'Enter' || !texto) return
          x.preventDefault()
          pon(halla[0]?.id)
        }}
        className={CAMPO}
      />
      <Continuo>
        {texto && (
          <ul key="halla" className="mt-1">
            {halla.map((i, n) => { const r = cuantoTrajo(i, e); return (
              <li key={i.id}>
                <button type="button" onClick={() => pon(i.id)} className={cx('a-opcion-insumo w-full text-left', n === 0 && 'a-opcion-puesta')}>
                  <span className="a-renglon-envase"><Envase i={i} /></span>
                  <span className="min-w-0 flex-1 truncate text-[0.9375rem] font-medium">{i.nombre}</span>
                  <span className="shrink-0 text-[0.875rem] text-suave tabular-nums">{r.trae === vieneDeA(i) && r.cuantas} {loQueTrajo(i, r)}</span>
                </button>
              </li>
            ) })}
            {e.nombre.length >= 3 && !halla.some((i) => i.nombre.toLowerCase() === e.nombre.toLowerCase()) && (
              <li>
                <button type="button" onClick={() => pon()} className={cx('a-opcion-insumo w-full text-left', !halla.length && 'a-opcion-puesta')}>
                  <span className="a-renglon-envase"><Ico icon={Add01Icon} size={18} /></span>
                  <span className="text-[0.9375rem]"><span className="font-medium">«{e.nombre}»</span> es nuevo</span>
                </button>
              </li>
            )}
          </ul>
        )}
      </Continuo>
    </div>
  )
}

/** Lo que subió y a qué platillos les pega. Se ve antes de guardar, por si el precio está mal escrito. */
function LoQueSubio({ a, suben }: { a: Almacen; suben: ReturnType<typeof loQueSube> }) {
  return (
    <Tarjeta i={2} className="p-5 sm:p-6">
      <h2 className="text-[1.0625rem] font-medium">Esto subió</h2>
      <ul className="mt-2 divide-y divide-raya">
        {suben.map((s) => {
          const i = insumoDe(a, s.insumo)
          if (!i) return null
          const por = Number(POR_CUANTO[i.unidad].cantidad) / 1_000_000
          return (
            <li key={s.insumo} className="py-3">
              <p className="flex items-baseline justify-between gap-3 text-[0.9375rem]">
                <span className="font-medium">{i.nombre}</span>
                <span className="shrink-0 tabular-nums"><s className="mr-2 text-suave">{mxn(s.antes * por)}</s><span className="text-alerta">{mxn(s.ahora * por)}</span> {POR_CUANTO[i.unidad].dice}</span>
              </p>
              {s.platillos.slice(0, 3).map((p) => (
                <p key={p.id} className="a-etiqueta mt-1 flex justify-between gap-3 tabular-nums">
                  <span className="min-w-0 truncate">{p.nombre ?? platillo(p.id)?.nombre}</span>
                  <span className="shrink-0">dejaba {Math.round(p.margenAntes / 100)} %, deja {Math.round(p.margenAhora / 100)} %</span>
                </p>
              ))}
            </li>
          )
        })}
      </ul>
    </Tarjeta>
  )
}

/** Renta, luz, gas: lo que toca cada mes o cada semana, con lo de la última vez ya puesto. */
function GastosFijos() {
  const a = useAlmacen()
  const s = useSesion()
  const hoy = diaDe(a)
  const toca = (g: GastoFijo) => tocaPagar(a, g, hoy)
  const [abierto, setAbierto] = useState<string | null>(null)
  const [pago, setPago] = useState<ComoSePago>('transferencia')
  const [monto, setMonto] = useState<number | null>(null)
  const [va, setVa] = useState(false)
  /** Con el motor: ese gasto ya se anotó esta vez. Se dice, y otro toque lo anota de todos modos. */
  const [repetida, setRepetida] = useState<string | null>(null)
  const cuanto = (g: GastoFijo) => Math.round((monto ?? (g.ultimo ?? 0) / 100) * 100)
  const noSale = (g: GastoFijo) => (pago === 'efectivo' ? noSaleDeLaCaja(s, cuanto(g)) : null)
  /** Se puede pagar otra vez, pero que se sepa. */
  const yaHoy = (g: GastoFijo) => a.operaciones.find((o) => o.fijo?.id === g.id && !o.deshecha && new Date(o.cuando).toDateString() === new Date(hoy).toDateString())
  const pagar = (g: GastoFijo) => {
    const total = cuanto(g)
    if (total <= 0) return
    setVa(true)
    const r = registrarGasto({ dice: g.dice, total, fijo: g.id, pagos: pago === 'credito' ? [] : [{ forma: pago, centavos: total }], ...(pago === 'credito' && { vence: toca(g) }) }, repetida !== null)
    despues(r ?? (false as const), (r) => {
      setVa(false)
      if ('repetida' in r) {
        momento('error')
        return setRepetida(r.repetida)
      }
      momento('agregar')
      setAbierto(null)
      avisar({ titulo: `${g.dice}: ${mxn(total / 100)}`, detalle: pago === 'credito' ? 'Quedó por pagar' : 'Pagado', icono: ShoppingBasket01Icon, accion: conDeshacer(r.operacion) })
    }, () => setVa(false))
  }
  return (
    <ul className="divide-y divide-raya">
      {[...a.fijos].sort((x, y) => toca(x) - toca(y)).map((g) => (
        <li key={g.id}>
          <button type="button" aria-expanded={abierto === g.id} onClick={() => {
            setAbierto(abierto === g.id ? null : g.id)
            setMonto(null)
            setRepetida(null)
          }} className="press flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 text-left">
            <span>
              <span className="block text-[0.9375rem] font-medium">{g.dice}</span>
              <span className="a-etiqueta block">Toca {queDia(toca(g), hoy)}</span>
            </span>
            <span className="text-[1.0625rem] font-light tabular-nums">{g.ultimo === null ? '' : enDinero(g.ultimo / 100)}</span>
          </button>
          <Continuo>
            {abierto === g.id && (
              <div key="gasto" className="a-toca grid grid-cols-1 gap-3 pb-4">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-[0.9375rem]">Cuánto fue</p>
                  <NumeroEnSuLugar valor={monto ?? (g.ultimo === null ? null : g.ultimo / 100)} etiqueta={`Cuánto fue de ${g.dice}`} antes="$" decimales={2} alGuardar={setMonto} className="text-[1.125rem] tabular-nums" />
                </div>
                <Segmentado className="a-reparte" etiqueta="Cómo se pagó" talla="sm" opciones={PAGOS.map((p) => (p.value === 'credito' ? { ...p, label: 'Aún no' } : p))} valor={pago} alCambiar={setPago} />
                <Continuo className="-mt-3">
                {yaHoy(g) && <p key="ya" role="status" className="a-etiqueta pt-3 text-alerta">Ya se anotó hoy: {enDinero((yaHoy(g)!.total ?? 0) / 100)}</p>}
                  {repetida && <p key="repetida" role="status" className="a-etiqueta pt-3 text-alerta">{repetida}</p>}
                  {noSale(g) && <p key="no" role="status" className="a-etiqueta pt-3 text-alerta">{noSale(g)}</p>}
                </Continuo>
                <Boton tono="secundario" disabled={noSale(g) !== null} cargando={va} onClick={() => pagar(g)}>{repetida ? 'Es otro, anotarlo' : pago === 'credito' ? 'Dejarlo por pagar' : 'Anotar el pago'}</Boton>
              </div>
            )}
          </Continuo>
        </li>
      ))}
    </ul>
  )
}

const CADA = [
  { value: 'no', label: 'Sólo esta vez' },
  { value: 'semana', label: 'Cada semana' },
  { value: 'mes', label: 'Cada mes' },
] as const
/** Con el motor: lo que no es de los de siempre. Si se repite, se queda entre ellos desde hoy. */
function OtroGasto() {
  const s = useSesion()
  const a = useAlmacen()
  const [abierto, setAbierto] = useState(false)
  const [dice, setDice] = useState('')
  const [monto, setMonto] = useState<number | null>(null)
  const [pago, setPago] = useState<ComoSePago>('efectivo')
  const [cada, setCada] = useState<(typeof CADA)[number]['value']>('no')
  const [va, setVa] = useState(false)
  const total = Math.round((monto ?? 0) * 100)
  const noSale = pago === 'efectivo' && total > 0 ? noSaleDeLaCaja(s, total) : null
  const falta = dice.trim().length < 3 ? 'Escribe qué se pagó' : total <= 0 ? 'Falta cuánto fue' : null
  const cierra = () => {
    setAbierto(false)
    setDice('')
    setMonto(null)
    setCada('no')
  }
  const anota = () => {
    const hoy = new Date(diaDe(a))
    setVa(true)
    const r = registrarGasto({
      dice: dice.trim(), total, pagos: pago === 'credito' ? [] : [{ forma: pago, centavos: total }],
      ...(pago === 'credito' && { vence: hoy.getTime() }),
      ...(cada !== 'no' && { cada: cada === 'semana' ? { semana: hoy.getDay() } : { mes: hoy.getDate() } }),
    })
    despues(r ?? (false as const), (r) => {
      setVa(false)
      if ('repetida' in r) return momento('error')
      momento('agregar')
      cierra()
      avisar({ titulo: `${dice.trim()}: ${mxn(total / 100)}`, detalle: pago === 'credito' ? 'Quedó por pagar' : pago === 'efectivo' ? 'Salió de la caja' : 'Pagado', icono: ShoppingBasket01Icon, accion: conDeshacer(r.operacion) })
    }, () => setVa(false))
  }
  return (
    <Continuo className="border-t border-raya pt-3">
      {abierto ? (
        <div key="otro" className="a-toca grid grid-cols-1 gap-3">
          <input type="text" aria-label="Qué se pagó" autoComplete="off" maxLength={60} value={dice} placeholder="Gas" onChange={(e) => setDice(e.target.value)} className={CAMPO} />
          <div className="flex items-center justify-between gap-3">
            <p className="text-[0.9375rem]">Cuánto fue</p>
            <NumeroEnSuLugar valor={monto} etiqueta="Cuánto fue el gasto" antes="$" decimales={2} alGuardar={setMonto} className="text-[1.125rem] tabular-nums" />
          </div>
          <Segmentado className="a-reparte max-sm:[&_[role=radio]]:min-h-11" etiqueta="Cómo se pagó el gasto" talla="sm" opciones={PAGOS.map((p) => (p.value === 'credito' ? { ...p, label: 'Aún no' } : p))} valor={pago} alCambiar={setPago} />
          <Segmentado className="a-reparte max-sm:[&_[role=radio]]:min-h-11" etiqueta="Si se repite" talla="sm" opciones={CADA} valor={cada} alCambiar={setCada} />
          {noSale && <p role="status" className="a-etiqueta text-alerta">{noSale}</p>}
          <Boton tono="secundario" disabled={falta !== null || noSale !== null} cargando={va} onClick={anota} data-sonido="ninguno">{falta ?? (pago === 'credito' ? 'Dejarlo por pagar' : 'Anotar el gasto')}</Boton>
          <Boton tono="fantasma" talla="chico" onClick={cierra} className="justify-self-start max-sm:min-h-11">Dejarlo</Boton>
        </div>
      ) : (
        <Boton key="pide" tono="secundario" talla="chico" antes={Add01Icon} onClick={() => setAbierto(true)} className="max-sm:min-h-11">Otro gasto</Boton>
      )}
    </Continuo>
  )
}

const ULTIMAS = 4
function LoUltimo() {
  const a = useAlmacen()
  const hoy = diaDe(a)
  const de = a.operaciones.filter((o) => (o.tipo === 'compra' || o.tipo === 'gasto') && !o.deshecha).slice(-ULTIMAS).reverse()
  return (
    <Continuo como="ul" className="divide-y divide-raya">
      {de.map((o) => (
        <li key={o.id} className="flex min-h-12 items-center gap-3 py-1.5">
          <span className="min-w-0 flex-1">
            <span className="block text-[0.9375rem] leading-snug sm:truncate">{o.dice}</span>
            <span className="a-etiqueta block">{conMayuscula(queDia(o.cuando, hoy))}{(o.debe ? o.debe > 0 : a.porPagar.some((d) => d.id === o.id && d.debe > 0)) && ', por pagar'}</span>
          </span>
          <span className="shrink-0 text-[0.9375rem] tabular-nums">{enDinero((o.total ?? 0) / 100)}</span>
          {!o.fija && (
            <button type="button" aria-label={`Deshacer: ${o.dice}`} onClick={() => deshacer(o.id)} className="press -mr-2 grid size-11 shrink-0 cursor-pointer place-items-center text-suave">
              <Ico icon={Undo02Icon} size={17} />
            </button>
          )}
        </li>
      ))}
    </Continuo>
  )
}

export function Compras({ de }: { /** Con quién se empieza: viene de «Falta comprar». */ de?: string | null }) {
  const a = useAlmacen()
  const hoy = diaDe(a)
  const orden = [...a.proveedores].sort((x, y) => pasaEn(x, hoy) - pasaEn(y, hoy))
  const [b, setB] = useState<Borrador>(() => empezarNota(a, de === undefined ? (orden[0]?.id ?? null) : de, hoy))
  const p = proveedorDe(a, b.proveedor)
  const falta = leFalta(a, b)
  /** Con el motor, a qué platillos les pega se sabe al guardar: se queda a la vista hasta la siguiente nota. */
  const [subieron, setSubieron] = useState<ReturnType<typeof loQueSube>>([])
  const suben = b.renglones.length ? loQueSube(a, b, hoy) : subieron
  const [va, setVa] = useState(false)
  /** Con el motor: ese folio ya está anotado. Se dice, y otro toque la mete de todos modos. */
  const [repetida, setRepetida] = useState<{ de: Borrador; dice: string } | null>(null)
  const otra = repetida?.de === b ? repetida.dice : null
  const total = totalDe(b)
  const s = useSesion()
  const noSale = b.pago === 'efectivo' && total > 0 ? noSaleDeLaCaja(s, total) : null
  const guardar = () => {
    setVa(true)
    despues(registrarCompra(aNota(b), otra !== null) ?? (false as const), (r) => {
      setVa(false)
      if ('repetida' in r) {
        momento('error')
        return setRepetida({ de: b, dice: r.repetida })
      }
      momento('agregar')
      setB({ proveedor: b.proveedor, renglones: [], folio: '', pago: b.pago })
      if (MOTOR) setSubieron(r.subieron)
      const comoEstaba = () => setB((x) => (x.renglones.length ? x : { ...b, renglones: b.renglones.map((y) => ({ ...y, insumo: idReal(y.insumo) })) }))
      avisar({ titulo: `Entró la compra: ${mxn(total / 100)}`, detalle: b.pago === 'credito' ? 'Quedó por pagar' : b.pago === 'efectivo' ? 'Salió de la caja' : 'Pagada', icono: ShoppingBasket01Icon, accion: conDeshacer(r.operacion, comoEstaba) })
    }, () => setVa(false))
  }
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
      <Tarjeta i={1} hueco="lg:col-span-7" className="a-nota a-toca p-5 sm:p-7">
        <div role="group" aria-label="Quién lo trajo" className="a-desliza-x -mx-1 flex gap-2 overflow-x-auto px-1 py-1">
          {orden.map((x) => (
            <button key={x.id} type="button" aria-pressed={x.id === b.proveedor} onClick={() => setB(empezarNota(a, x.id, hoy))} className="a-pestana press shrink-0 cursor-pointer">
              {x.nombre}
            </button>
          ))}
          <button type="button" aria-pressed={b.proveedor === null} onClick={() => setB(empezarNota(a, null, hoy))} className="a-pestana press shrink-0 cursor-pointer">
            Nadie, fui yo
          </button>
        </div>
        <div className="mt-5 flex items-end justify-between gap-4">
          <h2 className="min-w-0 text-[1.375rem] leading-tight font-medium text-balance">{p?.nombre ?? 'Compra suelta'}</h2>
          <div className="a-nota-folio w-32 shrink-0 text-right text-[0.9375rem]">
            <TextoEnSuLugar valor={b.folio} etiqueta="Folio de la nota" pista="Folio" largo={16} puede={() => true} alGuardar={(folio) => setB({ ...b, folio })} className="text-right" />
          </div>
        </div>
        <Continuo como="ul" className="a-nota-renglones">
          {b.renglones.map((r) => {
            const i = insumoDe(a, r.insumo)
            if (!i) return null
            return (
              <li key={r.insumo} className="a-nota-renglon">
                <span className="a-renglon-envase"><Envase i={i} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.9375rem] font-medium">{i.nombre}</span>
                  <span className="a-etiqueta block">{loQueTrajo(i, r)}</span>
                </span>
                <Contador etiqueta={`Cuántas de ${i.nombre}`} valor={r.cuantas} alCambiar={(n) => setB(conCuantas(b, r.insumo, n))} min={1} max={999} />
                <NumeroEnSuLugar valor={r.importe ? r.importe / 100 : null} etiqueta={`Cuánto costó ${i.nombre}`} antes="$" decimales={2} alGuardar={(n) => setB(conImporte(b, r.insumo, Math.round(n * 100)))} className="shrink-0 text-[1.0625rem] tabular-nums" />
                <button type="button" aria-label={`Quitar ${i.nombre}`} onClick={() => setB(conCuantas(b, r.insumo, 0))} className="press -mr-3 grid size-11 shrink-0 cursor-pointer place-items-center text-suave">
                  <Ico icon={Cancel01Icon} size={15} />
                </button>
              </li>
            )
          })}
        </Continuo>
        <div className="mt-3"><QueMasTrajo a={a} b={b} alCambiar={setB} /></div>
        <div className="mt-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div>
            <p className="a-etiqueta">Total</p>
            <p aria-live="polite" className="text-[2.5rem] leading-none font-light tracking-[-0.04em] tabular-nums">{mxn(total / 100)}</p>
          </div>
          <div className="grid grid-cols-1 gap-1.5 max-sm:w-full">
            <Segmentado className="a-reparte" etiqueta="Cómo se pagó" opciones={PAGOS} valor={b.pago} alCambiar={(pago) => setB({ ...b, pago })} />
            <p role="status" className={cx('a-etiqueta min-h-5', noSale && 'text-alerta')}>{b.pago === 'credito' ? `Se paga ${queDia(hoy + (p?.credito ?? 0) * DIA, hoy)}` : noSale}</p>
          </div>
        </div>
        {MOTOR && <Continuo>{otra && <p key="otra" role="status" className="a-etiqueta pt-2 text-alerta">{otra}</p>}</Continuo>}
        <Boton icono={ShoppingBasket01Icon} disabled={falta !== null || noSale !== null} cargando={va} onClick={guardar} data-sonido="ninguno" className="mt-4 w-full">
          {falta ?? (otra ? 'Es otra, que entre' : 'Entró al almacén')}
        </Boton>
      </Tarjeta>
      <div className="grid grid-cols-1 gap-4 lg:col-span-5">
        <Continuo className="-mb-4">{suben.length > 0 && <div key="subio" className="pb-4"><LoQueSubio a={a} suben={suben} /></div>}</Continuo>
        <Tarjeta i={3} className="p-5 sm:p-6">
          <h2 className="text-[1.0625rem] font-medium">Gastos de siempre</h2>
          <div className="mt-1"><GastosFijos /></div>
          {MOTOR && <OtroGasto />}
        </Tarjeta>
        <Tarjeta i={4} className="p-5 sm:p-6">
          <h2 className="text-[1.0625rem] font-medium">Lo último</h2>
          <div className="mt-1"><LoUltimo /></div>
        </Tarjeta>
      </div>
    </div>
  )
}
