import { ArrowReloadHorizontalIcon, GiftIcon, StampIcon } from '@hugeicons/core-free-icons'
import { useEffect, useMemo, useRef, useState } from 'react'

import { enDinero } from '~/data/restaurante'
import type { Guardado } from '~/fidelidad/cara/estilos'
import { CARTERAS, Pase, type Cartera } from '~/fidelidad/cara/pases'
import { usePosar } from '~/fidelidad/cara/posar'
import { TarjetaCliente } from '~/fidelidad/cara/tarjeta'
import type { DeCartera } from '~/fidelidad/carteras'
import type { Programa } from '~/fidelidad/datos/tipos'
import type { ComoVa } from '~/fidelidad/datos/vista'
import type { Ejemplo } from '~/fidelidad/ejemplo'
import * as P from '~/fidelidad/prueba'
import { useCodigo } from '~/fidelidad/usa-codigo'
import { momento } from '~/momentos'
import { MOTOR } from '~/site/datos/encendido'
import { Ico } from '~/ui/base'
import { Boton } from '~/ui/controles'
import { Barras } from '~/ui/graficas'
import { Selector } from '~/ui/menus'

// EL ESCENARIO: la tarjeta viva. Se sella, se llena, se canjea y se voltea aquí mismo, con las reglas que se están poniendo. Es la misma en
// las tres pestañas y en las carteras: sólo cambia de lugar.

export type Pestana = 'cara' | 'reglas' | 'va'
type Vista = 'suya' | Cartera
const VISTAS = [
  { value: 'suya', label: 'La tarjeta' },
  { value: 'google', label: CARTERAS.google },
  { value: 'cartel', label: CARTERAS.cartel },
  { value: 'apple', label: 'iOS 26 o antes' },
] as const satisfies readonly { value: Vista; label: string }[]

type Props = {
  cara: Guardado
  programa: Programa
  negocio: string
  pestana: Pestana
  ejemplo: Ejemplo
  comoVa: ComoVa | null
}
export function Escena({ cara, programa, negocio, pestana, ejemplo, comoVa }: Props) {
  const raiz = useRef<HTMLElement>(null)
  const casa = useRef<HTMLDivElement>(null)
  const huecos = { google: useRef<HTMLSpanElement>(null), apple: useRef<HTMLSpanElement>(null), cartel: useRef<HTMLSpanElement>(null) }
  const [vista, setVista] = useState<Vista>('suya')
  const [atras, setAtras] = useState(false)
  // Al cambiar de visitas a puntos, o cuántas la llenan, la de prueba empieza otra vez.
  const clave = `${programa.como} ${programa.visitas.cuantas}`
  const [prueba, setPrueba] = useState(() => ({ clave, x: P.nueva(programa, 3) }))
  useEffect(() => setPrueba((p) => (p.clave === clave ? p : { clave, x: P.nueva(programa, 3) })), [clave])
  const x = prueba.clave === clave ? prueba.x : P.nueva(programa, 3)
  const mia = P.mia(x, programa)
  const codigo = useCodigo(mia)
  const canje = P.puedeCanjear(x, programa)
  const mueve = (hace: (x: P.Prueba, p: Programa) => P.Prueba) => {
    setVista('suya')
    setAtras(false)
    setPrueba({ clave, x: hace(x, programa) })
  }
  const de = useMemo<DeCartera>(() => ({ negocio: { nombre: negocio, domicilio: '', contacto: '' }, cara, programa, sitio: '', emisor: '0', enlace: 'muestra' }), [negocio, cara, programa])

  // Fuera de «La tarjeta», siempre es la suya. En una cartera, vuela a su imagen y ahí se funde.
  const enCartera = pestana === 'cara' && vista !== 'suya' ? vista : null
  usePosar(raiz, casa, enCartera && huecos[enCartera])

  // En el teléfono se queda pegada arriba (a 6 px): ahí le falta uno para verse entera.
  const [pegada, setPegada] = useState(false)
  useEffect(() => {
    if (!raiz.current) return
    const o = new IntersectionObserver(([e]) => setPegada(e.intersectionRatio < 1 && e.boundingClientRect.top < 8), { rootMargin: '-7px 0px 0px', threshold: 1 })
    o.observe(raiz.current)
    return () => o.disconnect()
  }, [])

  const suena = (cual: number) => momento('agregar', { desde: casa.current }, { tono: cual < 0 ? 0 : Math.min(12, cual) })
  return (
    <figure ref={raiz} className="fe-mesa" data-pestana={pestana} data-cartera={enCartera ?? undefined} data-pegada={pegada || undefined} aria-label="La tarjeta, como la ve el cliente">
      {(['google', 'cartel', 'apple'] as const).map((k) => (
        <Pase key={k} cual={k} de={de} mia={mia} hueco={huecos[k]} visible={enCartera === k} />
      ))}
      <div ref={casa} className="fe-lugar">
        <TarjetaCliente cara={cara} negocio={negocio} cliente={mia.nombre} avance={mia.avance} codigo={codigo} atras={atras && !enCartera} alVoltear={setAtras} alCaer={suena} alGanar={() => momento('descuento', { desde: casa.current })} />
      </div>
      <div className="fe-pie" data-ve={pestana === 'cara' || undefined} inert={pestana !== 'cara'}>
        {/* Con el motor las carteras están apagadas: faltan las cuentas de Google y de Apple. */}
        {!MOTOR && <Selector<Vista> etiqueta="Dónde se ve" opciones={VISTAS} valor={vista} alCambiar={(v) => (momento('opcion'), setAtras(false), setVista(v))} />}
        <div className="fe-prueba" role="group" aria-label="Pruébala">
          <Boton tono="secundario" antes={StampIcon} onClick={() => mueve(P.suma)}>
            {programa.como === 'visitas' ? 'Sellar' : 'Sumar'}
          </Boton>
          <Boton tono="secundario" antes={GiftIcon} onClick={() => mueve(canje ? P.canjea : P.llena)}>
            {canje ? 'Canjear' : 'Llenar'}
          </Boton>
          <Boton tono="secundario" aria-label="Voltear" title="Voltear" className="fe-voltea" onClick={() => (setVista('suya'), setAtras((a) => (enCartera ? false : !a)))}>
            <Ico icon={ArrowReloadHorizontalIcon} size={19} />
          </Boton>
        </div>
      </div>
      <figcaption className="fe-dice" data-ve={pestana === 'reglas' || undefined} aria-hidden={pestana !== 'reglas'}>
        <p key={ejemplo.grande} className="fe-grande">
          {ejemplo.grande}
        </p>
        <p>{ejemplo.gana}</p>
        <p data-mucho={ejemplo.mucho || undefined}>
          {ejemplo.cuesta}
          {ejemplo.mucho && ' Es más de lo que se acostumbra.'}
        </p>
      </figcaption>
      {comoVa && (
        <div className="fe-dice fe-numeros" data-ve={pestana === 'va' || undefined} aria-hidden={pestana !== 'va'}>
          <p className="fe-grande">
            {MOTOR && comoVa.tarjetas === 0 ? 'Todavía no hay tarjetas' : `${comoVa.volvieron} de ${comoVa.tarjetas} ya volvieron`}
          </p>
          <p>
            Consumieron {enDinero(Math.round(comoVa.consumido / 100))} y les regalaste {enDinero(Math.round(comoVa.regalado / 100))} en premios.
          </p>
          <Barras datos={comoVa.semanas} alto={64} grosor={18} etiqueta={`Visitas por semana, las últimas ocho: ${comoVa.semanas.join(', ')}`} />
          <p className="fe-semanas" aria-hidden>
            <span>hace 8 semanas</span>
            <span>esta</span>
          </p>
        </div>
      )}
    </figure>
  )
}
