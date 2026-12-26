import { useEffect, useId, useMemo, useRef, type KeyboardEvent } from 'react'

import { cx, vars } from '~/portal/base'

import type { Avance } from '../datos/vista'
import { ARTES } from './arte'
import { Dibujo, paraDibujar } from './arte/dibujo'
import { coloresDeCara } from './colores'
import { Dorso, type DeCodigo } from './dorso'
import { esEscena, estiloDe, type Guardado } from './estilos'
import { CORTE, enSitio, FORMA, mascara } from './formas'
import { Frente } from './frentes'
import { crearGiro, type Giro } from './giro'
import { traeLetra } from './letras'
import { comoVaEnPalabras } from './palabras'
import { Luces, Pedazo, RayaDePuntos, Sello } from './piezas'
import { useSecuencia } from './secuencia'
import { ALTO, enZona, puntosDeRaya, RAYA, rayaEnZona, sitios } from './sitios'

// LA TARJETA. Es la misma pieza en el editor, en el teléfono del cliente, con el personal y en Cobrar. Tiene frente, reverso y canto; se
// inclina, se gira con el dedo y la luz le corre por encima. Lo que se perfora queda perforado de verdad: se ve lo de atrás.

const CANTOS = 7
const quieta = () => {
  const r = document.documentElement
  return r.dataset.version === 'ligera' || r.dataset.movimiento === 'calma' || matchMedia('(prefers-reduced-motion: reduce)').matches
}

export type DeTarjeta = Readonly<{
  cara: Guardado
  negocio: string
  cliente?: string
  avance: Avance
  /** Sin código no tiene qué enseñar atrás y no se voltea. */
  codigo?: DeCodigo | null
  atras?: boolean
  alVoltear?: (atras: boolean) => void
  /** Cayó el sello `cual` (−1: puntos). Aquí suena o vibra. */
  alCaer?: (cual: number) => void
  alGanar?: () => void
  className?: string
}>

export function TarjetaCliente({ cara, negocio, cliente = '', avance, codigo = null, atras = false, alVoltear, alCaer, alGanar, className }: DeTarjeta) {
  const id = useId().replace(/\W/g, '')
  const raiz = useRef<HTMLDivElement>(null)
  const giro = useRef<Giro | null>(null)
  const e = useMemo(() => estiloDe(cara), [cara])
  const c = coloresDeCara(e.material, e.color, e.sello2)
  const { acomodo } = e
  const arte = esEscena(acomodo) ? ARTES[acomodo] : null
  const lugares = useMemo(() => (esEscena(acomodo) ? enZona(ARTES[acomodo].zona, avance.cuantas) : sitios(acomodo, avance.cuantas)), [acomodo, avance.cuantas])
  const raya = esEscena(acomodo) ? rayaEnZona(ARTES[acomodo].zona) : RAYA[acomodo]
  const avisa = useRef(alVoltear)
  useEffect(() => {
    avisa.current = alVoltear
  })

  const cae = (cual: number) => {
    const s = lugares[cual]
    if (s) giro.current?.golpe((s.x - 50) / 50, (s.y - ALTO / 2) / (ALTO / 2), 0.8)
    else giro.current?.golpe(0.2, 0.2, 0.6)
    alCaer?.(cual)
  }
  const escena = useSecuencia(avance, { alCaer: cae, alGanar })
  const { avance: ve, nuevos, momento } = escena
  const deVisitas = ve.como === 'visitas'
  const propio = !!arte && e.avance === 'propio'
  const conSellos = deVisitas && e.avance === 'sellos'

  useEffect(() => traeLetra(e.letra), [e.letra])
  useEffect(() => {
    const el = raiz.current!
    const g = crearGiro(el, { quieta, alVoltear: (x) => avisa.current?.(x) })
    giro.current = g
    el.toggleAttribute('data-quieta', quieta())
    return () => {
      g.quita()
      giro.current = null
    }
  }, [])
  useEffect(() => {
    raiz.current?.toggleAttribute('data-quieta', quieta())
    giro.current?.voltea(atras && !!codigo)
  }, [atras, codigo])

  const tope = deVisitas ? ve.cuantas : (ve.premios.at(-1)?.en ?? 1)
  const lleno = Math.min(1, Math.max(0, ve.saldo) / tope)
  const [mascaraFrente, mascaraAtras] = useMemo(() => {
    const muescas = e.acomodo === 'boleto'
    const hoyos = e.alSellar !== 'perfora' || propio ? [] : conSellos ? lugares.slice(0, Math.max(0, ve.saldo)).map((s) => enSitio(FORMA[e.sello], s)) : puntosDeRaya(raya, lleno).map((s) => enSitio(FORMA.circulo, s))
    return [mascara(hoyos, { muescas }), mascara(hoyos, { muescas, espejo: true })]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [e, propio, conSellos, lugares, ve.saldo, lleno])

  // Con foto, el color entra con cada visita.
  const revela = e.revela ? lleno : 1
  const voltea = () => codigo && alVoltear?.(!atras)
  const tecla = (k: KeyboardEvent) => {
    if (k.key !== 'Enter' && k.key !== ' ') return
    k.preventDefault()
    voltea()
  }
  const dice = `Tarjeta de ${negocio}${cliente ? `, ${cliente}` : ''}. ${comoVaEnPalabras(avance)}`
  const material = (atrasito = false) => (
    <div className="fi-material" aria-hidden>
      {e.material === 'foto' && e.foto && (
        <>
          {e.revela && <img className="fi-foto fi-foto-gris" src={e.foto} alt="" draggable={false} />}
          <img className="fi-foto fi-foto-color" src={e.foto} alt="" draggable={false} data-revela={e.revela || undefined} />
          <i className="fi-velo" />
        </>
      )}
      {arte && !atrasito && <Dibujo arte={arte} p={paraDibujar(arte, ve, { id: `a${id}`, c, nuevos })} cuenta={propio} />}
      <i className="fi-fibra" />
      <i className="fi-reflejo" />
    </div>
  )
  return (
    <div
      ref={raiz}
      className={cx('fi', className)}
      data-acomodo={acomodo}
      data-escena={arte?.cae}
      data-material={e.material}
      data-acabado={e.acabado}
      data-sellar={e.alSellar}
      data-oscura={c.oscura || undefined}
      data-momento={momento}
      data-como={ve.como}
      {...(codigo && alVoltear ? { role: 'button', tabIndex: 0, 'aria-pressed': atras, 'aria-label': `${dice} ${atras ? 'Ver el frente' : 'Ver el código'}`, onClick: voltea, onKeyDown: tecla } : { role: 'img', 'aria-label': dice })}
      style={vars({
        '--fi-base': c.base, '--fi-alto': c.alto, '--fi-bajo': c.bajo, '--fi-tenue': c.tenue, '--fi-tinta': c.tinta, '--fi-suave': c.suave, '--fi-sello': c.sello, '--fi-sobre': c.sobreSello,
        '--fi-velo': c.velo, '--revela': revela.toFixed(4), '--corte': CORTE, '--hoyos': mascaraFrente, '--hoyos-atras': mascaraAtras,
      })}
    >
      <Luces id={id} c={c} />
      <div className="fi-escena">
        <i className="fi-sombra" />
        <div className="fi-cuerpo">
          {Array.from({ length: CANTOS }, (_, i) => (
            <i key={i} className="fi-canto" style={vars({ '--z': i / (CANTOS - 1) - 0.5 })} />
          ))}
          <div className="fi-cara fi-cara-frente">
            <div className="fi-hoja">
              {material()}
              {propio ? null : conSellos ? lugares.map((s, i) => <Sello key={i} id={id} e={e} i={i} sitio={s} lleno={i < ve.saldo} turno={nuevos.includes(i) ? nuevos.indexOf(i) : null} premio={ve.premios.some((p) => p.en === i + 1)} />) : <RayaDePuntos e={e} raya={raya} avance={ve} cae={momento === 'cae'} />}
              <Frente e={e} negocio={negocio} cliente={cliente} avance={ve} />
              <i className="fi-lustre" />
              <i className="fi-filo" />
            </div>
          </div>
          {codigo && (
            <div className="fi-cara fi-cara-atras" aria-hidden={!atras}>
              <div className="fi-hoja">
                {material(true)}
                <i className="fi-lustre" />
                <i className="fi-filo" />
              </div>
              <Dorso codigo={codigo} cliente={cliente} negocio={negocio} e={e} />
            </div>
          )}
          {e.alSellar === 'perfora' && !propio && nuevos.map((i, turno) => <Pedazo key={i} e={e} i={i} sitio={lugares[i]} turno={turno} />)}
        </div>
      </div>
    </div>
  )
}
