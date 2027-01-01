import { Add01Icon, PercentIcon } from '@hugeicons/core-free-icons'
import { useEffect, useState } from 'react'

import { precioDelMotor, precioNuevo, type CambioDePrecios } from '~/data/carta-editar'
import { CATEGORIAS, type Categoria, type Platillo } from '~/data/menu'
import { momento } from '~/momentos'
import { darDeAlta, darDeBaja, editorDelMotor, fueraDeLaCarta, mirarCarta, ponerPrecios, useCarta, useLoDeLaCarta } from '~/site/carta'
import { MOTOR } from '~/site/datos/encendido'
import { despues } from '~/site/datos/gesto'
import { useFotos } from '~/site/fotos-carta'

import { avisar } from '../aviso'
import { cx, teclasRadio, useMedia } from '../base'
import { Continuo } from '../continuo'
import { Boton } from '../controles'
import { NoSeGuarda, useDeshacer } from '../en-su-lugar'
import { Hoja } from '../hoja'
import { Tarjeta } from '../tarjeta'
import { DESDE_AHORA } from './cambiar-precio'
import { BotonDeshacer, FichaViva } from './ficha-viva'
import { FotosDeCarta } from './fotos-carta'
import { FueraDeLaCarta } from './fuera-de-la-carta'
import { ListaCarta } from './lista-carta'
import { PlatilloNuevo } from './platillo-nuevo'
import { PreciosEnLote } from './precios-lote'
import { Receta } from './receta'
import { SalioDeLaCarta } from './salio-de-la-carta'

// La carta, para la dueña: a la izquierda la lista, con el precio a un toque; a la derecha la ficha viva, igual a como sale en
// Tomar orden, y en su reverso la receta. Es la misma carta del turno: lo que se cambia aquí ya lo trae Orden.

type Filtro = 'todo' | 'agotados' | Categoria
const filtros = (): readonly { id: Filtro; nombre: string }[] => [{ id: 'todo', nombre: 'Todo' }, ...CATEGORIAS, { id: 'agotados', nombre: 'Agotados' }]
const pasa = (p: Platillo, f: Filtro) => f === 'todo' || (f === 'agotados' ? Boolean(p.agotado) : p.categoria === f)
const DE_ENTRADA: CambioDePrecios = { cuanto: 5, en: 'porcentaje', cierra: 5 }

export function Carta() {
  const toda = useCarta()
  useFotos()
  const ancha = useMedia('(min-width: 1024px)')
  const viva = toda.filter((p) => !p.baja)
  const agotados = viva.filter((p) => p.agotado).length
  const [puesto, setFiltro] = useState<Filtro>('todo')
  // La sección que se estaba viendo pudo quitarse.
  const filtro = !MOTOR || puesto === 'agotados' || filtros().some((f) => f.id === puesto) ? puesto : 'todo'
  const carta = viva.filter((p) => pasa(p, filtro))
  const [elegido, setElegido] = useState<string | null>(null)
  const [lado, setLado] = useState<'ficha' | 'receta'>('ficha')
  const [alta, setAlta] = useState(false)
  const [lote, setLote] = useState<{ c: CambioDePrecios; fuera: ReadonlySet<string> } | null>(null)
  const [guardando, setGuardando] = useState(false)
  const lo = useLoDeLaCarta()
  const d = useDeshacer()
  // En pantalla ancha siempre hay una ficha a la vista: la elegida, o la primera. Si otra persona saca la elegida no se cierra sola: puede
  // tener algo escrito.
  const p = toda.find((x) => x.id === elegido) ?? (ancha ? carta[0] : undefined)
  /** La que se pidió que volviera y todavía no contesta. */
  const [vuelve, setVuelve] = useState<string | null>(null)
  const salio = p !== undefined && (p.id === vuelve || Boolean(p.baja))
  // La que salió ya no tiene ficha que pedir.
  const cual = (!salio && p?.id) || null
  useEffect(() => mirarCarta(cual), [cual])
  const regresar = (id: string) => {
    setVuelve(id)
    momento('agregar')
    despues(darDeBaja(id, false), () => setVuelve(null), () => setVuelve(null))
  }
  const elegir = (id: string) => {
    if (id !== elegido) setLado('ficha')
    setElegido(id)
  }
  const nuevos = new Map(lote ? carta.filter((x) => !lote.fuera.has(x.id)).map((x) => [x.id, (MOTOR ? precioDelMotor : precioNuevo)(x.precio, lote.c)] as const).filter(([id, n]) => n !== viva.find((x) => x.id === id)?.precio) : [])
  const ponerLote = () => {
    const puestos = ponerPrecios(nuevos, lote!.c)
    const vuelve = d.anota(puestos)
    setLote(null)
    momento('opcion')
    despues(puestos.listo, () => avisar({ titulo: nuevos.size === 1 ? 'Cambió 1 precio' : `Cambiaron ${nuevos.size} precios`, detalle: DESDE_AHORA, icono: PercentIcon, accion: { texto: 'Deshacer', alHacer: vuelve } }))
  }
  const voltear = () => {
    setLado((l) => (l === 'ficha' ? 'receta' : 'ficha'))
    momento('abrir')
  }
  const ficha = p && (
    // Tocarla es elegirla: si otra persona pone un platillo antes que éste, no se cambia por el primero a media palabra.
    <div key={`${p.id}-${lado}`} className="a-voltea" data-lado={lado} onFocus={() => setElegido(p.id)}>
      <Continuo>{salio && <div key="salio" className="pb-5"><SalioDeLaCarta nombre={p.nombre} vuelve={p.id === vuelve} alVolver={() => regresar(p.id)} alCerrar={() => setElegido(null)} /></div>}</Continuo>
      <NoSeGuarda value={salio}>
        {lado === 'ficha' ? <FichaViva p={p} d={d} alVoltear={voltear} alCerrar={() => setElegido(null)} /> : <Receta p={p} d={d} alVoltear={voltear} />}
      </NoSeGuarda>
    </div>
  )

  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
      <div className="grid grid-cols-1 gap-4 lg:col-span-7">
        <Tarjeta i={1} className="p-5 sm:p-7">
          <Continuo className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <p key="cuantos" className="text-[0.9375rem] tabular-nums">
              {MOTOR && !lo.llego ? (
                <span className="font-medium">{lo.porque ? 'No se puede ver la carta' : 'Buscando la carta'}</span>
              ) : (
                <span className="font-medium">{viva.length} platillos</span>
              )}
              <span className="text-suave"> · {MOTOR && !lo.llego ? (lo.porque ?? 'llega en un momento') : agotados === 0 ? 'hay de todo' : agotados === 1 ? '1 agotado' : `${agotados} agotados`}</span>
            </p>
            {!lote && (
              <div key="teclas" className="flex flex-wrap items-center gap-2">
                <Boton tono="secundario" antes={PercentIcon} onClick={() => {
                    setLote({ c: DE_ENTRADA, fuera: new Set() })
                    if (MOTOR) void editorDelMotor().verMedidas()
                  }}>
                  Cambiar precios
                </Boton>
                <Boton antes={Add01Icon} onClick={() => setAlta(true)} aria-haspopup="dialog">
                  Platillo
                </Boton>
              </div>
            )}
          </Continuo>
          <Continuo>{lote && <div key="lote" className="flow-root"><PreciosEnLote c={lote.c} alCambiar={(c) => setLote({ ...lote, c })} cuantos={nuevos.size} alPoner={ponerLote} alSalir={() => setLote(null)} /></div>}</Continuo>
          <div role="radiogroup" aria-label="Sección de la carta" className="a-desliza-x -mx-1 mt-4 flex gap-2 overflow-x-auto px-1 py-1">
            {filtros().filter((f) => f.id !== 'agotados' || agotados > 0).map((f) => (
              <button key={f.id} type="button" role="radio" aria-checked={f.id === filtro} tabIndex={f.id === filtro ? 0 : -1} onKeyDown={teclasRadio} onClick={() => setFiltro(f.id)} className={cx('a-pestana shrink-0 cursor-pointer')}>
                {f.nombre}
              </button>
            ))}
          </div>
          <ListaCarta
            carta={carta}
            seccion={filtro === 'todo' ? 'todas' : filtro === 'agotados' ? null : filtro}
            elegido={ancha ? (p?.id ?? null) : null}
            alElegir={elegir}
            d={d}
            lote={lote && { nuevos, fuera: lote.fuera, alAlternar: (id) => setLote({ ...lote, fuera: new Set(lote.fuera.has(id) ? [...lote.fuera].filter((x) => x !== id) : [...lote.fuera, id]) }) }}
          />
        </Tarjeta>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FotosDeCarta carta={viva} />
          <FueraDeLaCarta bajas={fueraDeLaCarta(toda)} />
        </div>
      </div>

      {ancha ? (
        <Tarjeta i={2} hueco="lg:col-span-5 lg:sticky lg:top-6" className="a-ficha-panel p-6 sm:p-7">
          <div className="a-ficha-panel-deshacer">
            <Continuo>{d.hay && <div key="deshacer"><BotonDeshacer d={d} /></div>}</Continuo>
          </div>
          {ficha ?? <p className="text-[0.9375rem] text-suave">{MOTOR && !lo.llego ? 'Aquí se ve cada platillo.' : 'Nada en esta sección todavía.'}</p>}
        </Tarjeta>
      ) : (
        <Hoja abierta={elegido !== null && p !== undefined} alCerrar={() => setElegido(null)} titulo={lado === 'ficha' ? 'Como sale en Tomar orden' : 'Receta y costo'} pie={d.hay ? <BotonDeshacer d={d} /> : undefined}>
          {ficha}
        </Hoja>
      )}

      <PlatilloNuevo
        abierta={alta}
        seccion={filtro !== 'todo' && filtro !== 'agotados' ? filtro : (p?.categoria ?? CATEGORIAS[0]?.id ?? 'entradas')}
        cargando={guardando}
        alCerrar={() => setAlta(false)}
        alAgregar={(x) => {
          setGuardando(MOTOR)
          despues(
            darDeAlta(x),
            (id) => {
              setGuardando(false)
              momento('agregar')
              setAlta(false)
              setFiltro('todo')
              setLado('ficha')
              setElegido(id)
              avisar({ titulo: `Entró a la carta: ${x.nombre}`, detalle: 'Ya se puede pedir', icono: Add01Icon, accion: { texto: 'Deshacer', alHacer: d.anota(() => {
                  setElegido((x) => (x === id ? null : x))
                  void darDeBaja(id, true)
                }) } })
            },
            () => setGuardando(false),
          )
        }}
      />
    </div>
  )
}
