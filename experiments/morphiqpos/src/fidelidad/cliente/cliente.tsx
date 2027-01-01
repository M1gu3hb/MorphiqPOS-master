import { Clock01Icon, Wallet02Icon } from '@hugeicons/core-free-icons'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'

import { cx, Ico, vars } from '~/portal/base'
import { momento } from '~/portal/momentos'
import type { PuertaTelefono } from '~/publico/pasos'

import { coloresDeCara } from '../cara/colores'
import { cuartoDe, EnPared, paredDe } from '../cara/cuarto'
import { estiloDe } from '../cara/estilos'
import { carteraDe, CARTERAS, Pase } from '../cara/pases'
import { usePosar } from '../cara/posar'
import { TarjetaCliente } from '../cara/tarjeta'
import type { DelCliente, PorEnlace } from '../datos/puerta'
import type { Avance } from '../datos/vista'
import { dice } from '../textos'
import { useCodigo } from '../usa-codigo'
import { Entrar, Nombre } from './entrar'
import { letraEnVars } from './grande'
import { ComoVas, Historial } from './lo-mio'
import { useDespierta, useMia } from './usa-mia'
import { usePromete } from './usa-promete'

// LA TARJETA EN EL TELÉFONO DEL CLIENTE. Una sola pantalla, con el carácter de su tarjeta. La tarjeta está siempre, es la misma y nunca
// se vuelve a poner: enseña cómo se llena mientras se da de alta, se le graba el nombre, y se voltea y se pone de pie para enseñar el
// código: su reverso blanco llena casi todo el teléfono, y alrededor sigue la pared de su diseño.

const CARTERA = carteraDe(navigator.userAgent)
const intento = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`
/** Lo que tarda en volar a su lugar. */
const LLEGA = 700
type Donde = 'casa' | 'codigo' | 'cartera'
/** Con qué color se pintan el campo, el botón y las hojas de las piezas comunes. */
const pinta = (x: ReturnType<typeof cuartoDe>) =>
  vars({ '--cu-en': x.en, '--cu-tinta': x.tinta, '--cu-suave': x.suave, '--cu-boton': x.boton, '--cu-sobre': x.sobreBoton, '--cu-vivo': x.vivo })

/** `entra`: en esta página se da de alta, se guarda en la cartera y se borra. Sin ella (la abrió con su enlace), sólo se ve. */
export function Cliente({ puerta, entra, pase, noche = false }: { puerta: DelCliente | PorEnlace; entra?: Readonly<{ puerta: DelCliente; telefono: PuertaTelefono }>; pase?: string; noche?: boolean }) {
  const foto = useSyncExternalStore(puerta.oye, () => JSON.stringify(puerta.casa()))
  const casa = useMemo(() => puerta.casa(), [foto, puerta])
  const [esta, setEsta] = useState<Donde>('casa')
  const { mia, dicho } = useMia(puerta, { ensena: esta === 'codigo', regresa: () => setEsta('casa') })
  const [comprobado, setComprobado] = useState(false)
  const [nombre, setNombre] = useState('')
  const [aviso, setAviso] = useState<string | null>(null)
  const alAlta = useRef(intento())
  const historial = useRef<HTMLDialogElement>(null)
  const [raiz, lugar] = [useRef<HTMLElement>(null), useRef<HTMLDivElement>(null)]
  const [alCodigo, aCartera] = [useRef<HTMLSpanElement>(null), useRef<HTMLSpanElement>(null)]
  const codigo = useCodigo(mia)
  usePosar(raiz, lugar, esta === 'codigo' ? alCodigo : esta === 'cartera' ? aCartera : null)
  useDespierta(esta === 'codigo')

  // Llegó desde el ticket y ya tiene tarjeta: se suma sola, una vez.
  const conTarjeta = !!mia
  const usado = useRef(false)
  useEffect(() => {
    if (!entra || !pase || !conTarjeta || usado.current) return
    usado.current = true
    void entra.puerta.ticket({ pase, intento: `ticket-${pase}` }).then((r) => !r.ok && setAviso(dice(r, casa.abierta ? casa.programa.como : 'visitas')))
  }, [pase, conTarjeta])
  useEffect(() => {
    const cierra = (e: KeyboardEvent) => e.key === 'Escape' && setEsta('casa')
    addEventListener('keydown', cierra)
    return () => removeEventListener('keydown', cierra)
  }, [])
  // Con la tarjeta enfrente, la página de atrás no se mueve.
  useEffect(() => {
    document.documentElement.style.overflow = esta === 'casa' ? '' : 'hidden'
    if (esta !== 'casa') scrollTo({ top: 0 })
  }, [esta])
  // Ya que llegó, se queda plana: con la perspectiva puesta, el teléfono la pinta en chico y la estira, y el código sale borroso.
  const [posada, setPosada] = useState(false)
  useEffect(() => {
    if (esta === 'casa') return
    const t = setTimeout(() => setPosada(true), LLEGA)
    return () => (clearTimeout(t), setPosada(false))
  }, [esta])
  const titulo = casa.abierta ? casa.negocio.nombre : ''
  useEffect(() => {
    document.title = titulo ? `Tu tarjeta · ${titulo}` : 'Tu tarjeta'
  }, [titulo])

  const abierta = casa.abierta ? casa : null
  const vacia = useMemo<Avance | null>(() => {
    if (!abierta) return null
    const { como, visitas, premios } = abierta.programa
    return { como, saldo: 0, cuantas: visitas.cuantas, premios, ganados: [], sigue: premios[0] ? { premio: premios[0], falta: premios[0].en } : null }
  }, [abierta])
  const promete = usePromete(vacia, !!entra && !mia && !comprobado && !nombre)
  const e = useMemo(() => abierta && estiloDe(abierta.cara), [abierta])
  const c = useMemo(() => e && coloresDeCara(e.material, e.color, e.sello2), [e])
  const x = useMemo(() => e && c && cuartoDe(paredDe(e).pared, c, noche), [e, c, noche])
  // La orilla del navegador, del color de la pared.
  const orilla = esta === 'cartera' ? '#101014' : x?.en
  useEffect(() => {
    if (!orilla) return
    const m = document.querySelector<HTMLMetaElement>('meta[name=theme-color]') ?? document.head.appendChild(Object.assign(document.createElement('meta'), { name: 'theme-color' }))
    m.content = orilla
    document.documentElement.style.background = orilla
  }, [orilla])
  if (!abierta || !vacia || !e || !c || !x || !(entra || mia)) {
    const falta = casa.abierta ? 'espera' : casa.falta
    return (
      <main className="tc-cerrada" aria-busy={falta === 'espera' || undefined}>
        {falta !== 'espera' && <h1>{falta ? 'No se pudo abrir tu tarjeta.' : 'Esta tarjeta no está disponible.'}</h1>}
        {falta === 'no-llega' && 'mira' in puerta && (
          <button type="button" className="pu-liga" onClick={puerta.mira}>
            Volver a intentar
          </button>
        )}
      </main>
    )
  }
  const paso = mia ? 'mia' : comprobado ? 'nombre' : 'entra'
  const alta = async (suNombre: string) => {
    if (!entra) return null
    const r = await entra.puerta.alta({ nombre: suNombre.trim(), intento: alAlta.current, pase })
    if (!r.ok) return dice(r, abierta.programa.como)
    usado.current = true
    alAlta.current = intento()
    momento('listo')
    if (r.sumo && !r.sumo.ok) setAviso(dice(r.sumo, abierta.programa.como))
    return null
  }
  const ve = (d: Donde) => {
    momento('opcion')
    setEsta(d)
    // Guardó su código: tal vez en la caja ya le sumaron.
    if (d === 'casa' && 'mira' in puerta) puerta.mira()
  }
  return (
    <main ref={raiz} className="tc" data-paso={paso} data-esta={esta} data-posada={posada || undefined} data-material={e.material} data-oscuro={x.oscuro || undefined} style={{ ...pinta(x), ...vars(letraEnVars(e.letra)) }}>
      <EnPared e={e} c={c} x={x} />
      <div className="tc-sitio">
        <div ref={lugar} className="tc-tarjeta">
          <TarjetaCliente
            cara={abierta.cara}
            negocio={abierta.negocio.nombre}
            cliente={mia?.nombre ?? nombre}
            avance={mia?.avance ?? promete ?? vacia}
            codigo={codigo}
            atras={esta === 'codigo'}
            alVoltear={(atras) => ve(atras ? 'codigo' : 'casa')}
            alCaer={mia ? () => momento('agregar') : undefined}
            alGanar={mia ? () => momento('listo') : undefined}
          />
        </div>
      </div>
      <div className="tc-abajo" inert={esta !== 'casa'}>
        {paso === 'entra' && entra && (
          <Entrar
            casa={abierta}
            conTicket={!!pase}
            telefono={entra.telefono}
            nombre={nombre}
            alEscribir={setNombre}
            alComprobar={(t) => {
              entra.puerta.comprobado(t)
              // Si ya tenía, aquí aparece; si no y ya escribió su nombre, se hace; si no, falta su nombre.
              if (entra.puerta.mia()) void alta('')
              else if (nombre.trim().length < 2) setComprobado(true)
              else void alta(nombre).then((mal) => mal && (setAviso(mal), setComprobado(true)))
            }}
          />
        )}
        {paso === 'nombre' && <Nombre nombre={nombre} alEscribir={setNombre} alListo={() => alta(nombre)} />}
        {mia && <ComoVas mia={mia} dicho={dicho ?? aviso} />}
      </div>
      {mia && (
        <>
          <div className="tc-ensena" data-ve={esta === 'codigo' || undefined} aria-hidden={esta !== 'codigo'} onClick={() => ve('casa')}>
            <span ref={alCodigo} className="tc-hueco" />
          </div>
          {entra && <div className="tc-cartera" data-ve={esta === 'cartera' || undefined} inert={esta !== 'cartera'}>
            <Pase cual={CARTERA} de={{ negocio: abierta.negocio, cara: abierta.cara, programa: abierta.programa, sitio: '', emisor: '0', enlace: 'muestra' }} mia={mia} hueco={aCartera} visible={esta === 'cartera'} />
            <p role="status">{esta === 'cartera' && `Así queda en ${CARTERAS[CARTERA]}. En la demostración no se guarda.`}</p>
          </div>}
          <div className="pu tc-muelle">
            <div className="tc-quietos" inert={esta !== 'casa'}>
              {entra && <button type="button" onClick={() => ve('cartera')} aria-label={`Guardar en ${CARTERAS[CARTERA]}`}>
                <Ico icon={Wallet02Icon} size={21} />
                {CARTERAS[CARTERA]}
              </button>}
              <button type="button" aria-haspopup="dialog" onClick={() => (momento('opcion'), historial.current?.showModal())}>
                <Ico icon={Clock01Icon} size={21} />
                Historial
              </button>
            </div>
            <button type="button" className={cx('pu-boton', 'tc-boton')} onClick={() => ve(esta === 'casa' ? 'codigo' : 'casa')}>
              <span key={esta === 'casa' ? 'a' : 'b'}>{esta === 'casa' ? 'Enseñar mi código' : 'Listo'}</span>
            </button>
          </div>
          <Historial
            hoja={historial}
            mia={mia}
            casa={abierta}
            alBorrar={entra && (async () => {
              const r = await entra.puerta.borrar()
              if (!r.ok) return false
              setComprobado(false)
              setNombre('')
              setAviso(null)
              return true
            })}
          />
        </>
      )}
    </main>
  )
}
