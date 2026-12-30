import { Add01Icon, ArrowLeft01Icon, ComputerIcon, CreditCardPosIcon, SmartPhone01Icon, Tablet01Icon } from '@hugeicons/core-free-icons'
import { useEffect, useRef, useState, type ReactNode } from 'react'

import { cuando, enLinea, esTarjeta, type DeMuestra, type QuePrueba } from '~/data/aparatos'
import { momento } from '~/momentos'
import { useCajasDelNegocio } from '~/site/cajas'
import { REGRESO } from '~/site/configuracion'
import { cambiosDeAparatos, conSuPin, diceAlQuitar, ESTE, prueba, quita, regresaCambios, seDeshace, useAparatos, usePorQueFaltan, type Cambios } from '~/site/datos/aparatos'
import { despues } from '~/site/datos/gesto'
import { animacionActiva, usePrefs } from '~/site/prefs'
import { Enlace } from '~/site/router'
import { pedirAutorizacion } from '~/ui/autorizar'
import { Ico, useMedia, type IconoDe } from '~/ui/base'
import { Cambia } from './piezas/aparatos-cambia'
import { Boton, Segmentado } from '~/ui/controles'
import { Menu, MenuBoton, MenuGrupoRadio, MenuLista, MenuRadio } from '~/ui/menus'
import { Suelta, Tarjeta } from '~/ui/tarjeta'

import { AltaDeAparato, type PideAlta } from './piezas/aparatos-alta'
import { Ficha } from './piezas/aparatos-ficha'
import { MesaDeAparato, type EnPrueba } from './piezas/aparatos-mesa'

// APARATOS (P13). Los del negocio en un riel de vidrio, cada uno con su luz: encendida si está en línea. El elegido, grande, con
// lo que tiene conectado. «Probar» se ve pasar por el tubo que lo une a su impresora: sale el papel, se abre el cajón o se queda
// donde se atoró, y se dice qué hacer. «Agregar» conecta uno nuevo con ese mismo tubo (piezas/aparatos-alta.tsx).

type Toque = { que: string; id: string; antes: Cambios; bien: boolean }
/** Lo que tarda en plegarse el que se quita (partes/aparatos.css). */
const SE_PLIEGA = 300
const casoDe = () => (typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('caso'))

function usePrueba() {
  const [va, setVa] = useState<EnPrueba | null>(null)
  const deja = useRef<(() => void) | null>(null)
  const van = useRef<Record<string, number>>({})
  useEffect(() => () => deja.current?.(), [])
  const probar = (a: DeMuestra, que: QuePrueba) => {
    deja.current?.()
    momento('opcion')
    const cual = `${a.id}-${que}`
    van.current = { ...van.current, [cual]: (van.current[cual] ?? 0) + 1 }
    setVa({ id: a.id, que, salio: null })
    deja.current = prueba(a, que, van.current[cual]!, (salio) => {
      if (!salio) return setVa(null)
      setVa({ id: a.id, que, salio })
      momento(salio.falla ? 'error' : que === 'cajon' ? 'movimiento' : 'ticket')
    })
  }
  const olvida = () => {
    deja.current?.()
    setVa(null)
  }
  return { va, probar, olvida }
}

const Cabeza = ({ children }: { children?: ReactNode }) => (
  <Suelta i={0} className="pq-cabeza">
    <Enlace a={REGRESO[0]} className="a-etiqueta cf-regreso">
      <Ico icon={ArrowLeft01Icon} size={17} />
      {REGRESO[1]}
    </Enlace>
    <h1>Aparatos</h1>
    {children}
  </Suelta>
)

export default function Aparatos() {
  const [caso] = useState(casoDe)
  const lista = useAparatos(caso)
  const porque = usePorQueFaltan()
  const { version } = usePrefs()
  if (lista.length) return <Pantalla lista={lista} caso={caso} />
  return (
    <div className="at" data-version={version}>
      <Cabeza />
      <p className="pq-guardado" role="status">
        {porque || 'Trayendo los aparatos…'}
      </p>
    </div>
  )
}

function Pantalla({ lista, caso }: { lista: readonly DeMuestra[]; caso: string | null }) {
  const { version } = usePrefs()
  const movil = useMedia('(max-width: 699px)')
  const { cajas } = useCajasDelNegocio()
  const [tocado, setTocado] = useState<string>(ESTE)
  const [toque, setToque] = useState<Toque | null>(null)
  /** Lo que se está agregando. `null`: nada. */
  const [alta, setAlta] = useState<PideAlta | null>(null)
  /** El que se está yendo del riel. */
  const [seVa, setSeVa] = useState<string | null>(null)
  const seFue = useRef<string | null>(null)
  const { va, probar, olvida } = usePrueba()
  const a = lista.find((x) => x.id === tocado) ?? lista[0]!

  const elegir = (id: string) => {
    if (id === a.id) return
    momento('opcion')
    olvida()
    setTocado(id)
  }
  const cambia = (que: string, id: string, haz: () => boolean | Promise<boolean>) => {
    const antes = cambiosDeAparatos()
    const quedo = (bien: boolean) => setToque((t) => ({ que, id, antes: t?.que === que && t.id === id && t.bien ? t.antes : antes, bien }))
    despues(haz(), () => quedo(true), () => {
      quedo(false)
      momento('error')
    })
  }
  const guardado = (que: string): ReactNode =>
    toque?.que === que &&
    (que === 'quita' || toque.id === a.id) && (
      <span className="pq-guardado">
        {toque.bien ? <span>{que === 'quita' ? 'Se quitó' : 'Guardado'}</span> : <b role="alert">No se guardó</b>}
        {seDeshace(que) && (
          <button
            type="button"
            onClick={() => {
              momento('deshacer')
              setToque(null)
              despues(regresaCambios(toque.antes, toque), () => que === 'quita' && setTocado(toque.id))
            }}
          >
            Deshacer
          </button>
        )}
      </span>
    )
  const quitar = async () => {
    if (!(await pedirAutorizacion({ que: `Quitar ${a.nombre}`, detalle: diceAlQuitar(a), siempre: true, ...conSuPin(a) }))) return
    momento('quitar')
    olvida()
    setTocado(ESTE)
    // Primero se pliega en el riel; ya que no se ve, se quita.
    setSeVa(a.id)
    window.setTimeout(() => {
      seFue.current = a.id
      cambia('quita', a.id, () => quita(a.id))
      setSeVa(null)
    }, animacionActiva('estirar') && !movil ? SE_PLIEGA : 0)
  }

  const conectar = () => setAlta({ que: 'impresora', viendo: a.id })

  return (
    <div className="at" data-version={version}>
      <Cabeza>{guardado('quita')}</Cabeza>
      <Suelta i={1} className="at-elige">
        {movil ? <Cual lista={lista} elegido={a.id} alElegir={elegir} /> : <Riel lista={lista} elegido={a.id} seVa={seVa} regresa={seFue.current} alElegir={elegir} />}
        <Boton className="at-agrega" antes={Add01Icon} aria-label="Agregar" onClick={() => setAlta({ que: null, viendo: a.id })}>
          <span>Agregar</span>
        </Boton>
      </Suelta>
      <MesaDeAparato a={a} caja={cajas.find((c) => c.id === a.cajaId)?.nombre ?? null} va={va?.id === a.id ? va : null} probar={(que) => probar(a, que)} alConectar={conectar} />
      <Tarjeta i={3} hueco="at-lado" className="at-panel">
        <Ficha a={a} lista={lista} guardado={guardado} cambia={(que, haz) => cambia(que, a.id, haz)} alConectar={conectar} alQuitar={() => void quitar()} />
      </Tarjeta>
      <AltaDeAparato
        pide={alta}
        lista={lista}
        caso={caso}
        alCerrar={() => setAlta(null)}
        alListo={(id) => {
          setAlta(null)
          setToque(null)
          olvida()
          setTocado(id)
        }}
      />
    </div>
  )
}

const ICONO: Record<DeMuestra['tipo'], IconoDe> = { terminal: ComputerIcon, computadora: ComputerIcon, tableta: Tablet01Icon, telefono: SmartPhone01Icon, tarjeta: CreditCardPosIcon }
const quienEsta = (x: DeMuestra) => `${x.esEste ? 'Éste' : esTarjeta(x) ? 'Tarjetas' : x.persona ? x.persona.nombre : 'Sin sesión'}${enLinea(x) ? '' : ` · ${cuando(x)}`}`
type Elige = { lista: readonly DeMuestra[]; elegido: string; alElegir: (id: string) => void }

const Uno = ({ x, seVa, regresa }: { x: DeMuestra; seVa?: boolean; regresa?: boolean }) => (
  <span className="at-uno" data-se-va={seVa ? '' : undefined} data-regresa={regresa ? '' : undefined}>
    <b>{x.nombre}</b>
    <small>{quienEsta(x)}</small>
  </span>
)

/** Qué es, con su luz: encendida si está en línea. Va en `aria-label`: un texto escondido se vería en la lente mientras viaja. */
const Luz = ({ x }: { x: DeMuestra }) => (
  <span className="at-luz" role="img" aria-label={enLinea(x) ? 'En línea.' : 'Sin conexión.'} data-en-linea={enLinea(x) ? '' : undefined}>
    <Ico icon={ICONO[x.tipo]} size={20} />
  </span>
)

/** El riel: la lente de vidrio viaja a un aparato mientras el de la mesa toma su forma. */
function Riel({ lista, elegido, seVa, regresa, alElegir }: Elige & { seVa: string | null; /** El que se quitó: si regresa, se abre en su lugar. */ regresa: string | null }) {
  const riel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const r = riel.current
    const e = r?.querySelector<HTMLElement>('[aria-checked="true"]')
    if (r && e) r.scrollTo({ left: e.offsetLeft - (r.clientWidth - e.offsetWidth) / 2, behavior: 'smooth' })
  }, [elegido])
  return (
    <div ref={riel} className="at-riel a-desliza-x">
      <Segmentado etiqueta="Aparatos" opciones={lista.map((x) => ({ value: x.id, label: <Uno x={x} seVa={x.id === seVa} regresa={x.id === regresa} />, icon: <Luz x={x} /> }))} valor={elegido} alCambiar={alElegir} />
    </div>
  )
}

/** En el teléfono, los mismos detrás del nombre: su vidrio se vuelve el menú. */
function Cual({ lista, elegido, alElegir }: Elige) {
  const a = lista.find((x) => x.id === elegido)!
  return (
    <Menu>
      <MenuBoton className="at-cual" icono={ICONO[a.tipo]} flecha aria-label={`${a.nombre}. Elegir otro aparato`}>
        <Cambia clave={a.id}>{a.nombre}</Cambia>
      </MenuBoton>
      <MenuLista align="start" className="at-menu">
        <MenuGrupoRadio className="a-desliza" value={elegido} onValueChange={(v) => alElegir(String(v))}>
          {lista.map((x) => (
            <MenuRadio key={x.id} value={x.id} closeOnSelect>
              <span className="at-de-menu">
                <Luz x={x} />
                <Uno x={x} />
              </span>
            </MenuRadio>
          ))}
        </MenuGrupoRadio>
      </MenuLista>
    </Menu>
  )
}
