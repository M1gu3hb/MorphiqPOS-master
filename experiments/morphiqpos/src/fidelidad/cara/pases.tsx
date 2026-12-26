import { useMemo, type Ref } from 'react'

import { vars } from '~/portal/base'

import { claseDeGoogle, objetoDeGoogle, paseDeApple, type DeCartera } from '../carteras'
import type { LoMio } from '../datos/vista'
import { coloresDeCara } from './colores'
import { trazoQr } from './dorso'
import { estiloDe } from './estilos'
import { Franja, type Medida } from './franja'

// CÓMO SE VE EN CADA CARTERA. Lo que dice sale de los mismos datos que se le mandan (carteras.ts) y la imagen es la que se le manda, a su
// medida (franja.tsx). La letra es la del teléfono y el fondo, liso: ninguna de las dos deja cambiarlos. En `hueco`, donde está la
// imagen, se funde la tarjeta de verdad.

/** `cartel`: Apple Wallet desde iOS 27, con la imagen a toda la tarjeta. `apple`: el de antes, con su franja. */
export type Cartera = Medida
export const CARTERAS: Record<Cartera, string> = { google: 'Google Wallet', apple: 'Apple Wallet', cartel: 'Apple Wallet' }
/** La del teléfono que tiene en la mano. */
export function carteraDe(ua: string): Cartera {
  if (!/iPhone/.test(ua)) return 'google'
  return Number(/Version\/(\d+)/.exec(ua)?.[1] ?? 0) >= 27 ? 'cartel' : 'apple'
}

const Qr = ({ texto }: { texto: string }) => {
  const { d, lado } = useMemo(() => trazoQr(texto), [texto])
  return (
    <span className="fi-pase-qr">
      <svg viewBox={`0 0 ${lado} ${lado}`} shapeRendering="crispEdges" aria-hidden>
        <path d={d} />
      </svg>
    </span>
  )
}
const Logo = ({ logo, nombre }: { logo: string | null; nombre: string }) => (logo ? <img className="fi-pase-logo" src={logo} alt="" /> : <span className="fi-pase-logo">{nombre.trim().slice(0, 1).toUpperCase()}</span>)

const Dato = ({ label, value }: { label: string; value: string | number }) => (
  <dl>
    <dt>{label}</dt>
    <dd>{value}</dd>
  </dl>
)

export function Pase({ cual, de, mia, hueco, visible }: { cual: Cartera; de: DeCartera; mia: LoMio; hueco: Ref<HTMLSpanElement>; visible: boolean }) {
  const e = estiloDe(de.cara)
  const c = coloresDeCara(e.material, e.color, e.sello2)
  const [clase, objeto, pase] = [claseDeGoogle(de), objetoDeGoogle(de, mia), paseDeApple(de, mia)]
  const [saldo] = pase.storeCard.headerFields
  const [sigue] = pase.storeCard.secondaryFields
  const logo = <Logo logo={e.logo} nombre={de.negocio.nombre} />
  const imagen = (
    <span ref={cual === 'cartel' ? undefined : hueco} className="fi-pase-imagen">
      <Franja e={e} avance={mia.avance} medida={cual} />
      {/* En el cartel, que es alto, la tarjeta llega acostada a la mitad de arriba. */}
      {cual === 'cartel' && <span ref={hueco} className="fi-pase-hueco" />}
    </span>
  )
  const qr = <Qr texto={cual === 'google' ? `${pase.barcodes[0].message}00000000` : pase.barcodes[0].message} />
  return (
    <div className="fi-pase" data-cual={cual} data-ve={visible || undefined} role="img" aria-hidden={!visible} aria-label={`Tu tarjeta en ${CARTERAS[cual]}`} style={vars({ '--fi-base': c.base, '--fi-tinta': c.tinta, '--fi-suave': c.suave, '--fi-sello': c.sello, '--fi-sobre': c.sobreSello, '--fi-velado': c.bajo })}>
      {cual === 'google' && (
        <>
          <header>
            {logo}
            <span>{clase.issuerName}</span>
          </header>
          <b className="fi-pase-titulo">{clase.programName}</b>
          <div className="fi-pase-datos">
            <Dato label={objeto.loyaltyPoints.label} value={objeto.loyaltyPoints.balance.int} />
            <Dato label="Nombre" value={objeto.accountName} />
          </div>
          {imagen}
          {qr}
        </>
      )}
      {cual === 'apple' && (
        <>
          <header>
            {logo}
            <span>{pase.organizationName}</span>
            <Dato {...saldo} />
          </header>
          {imagen}
          <Dato {...sigue} />
          {qr}
        </>
      )}
      {cual === 'cartel' && (
        <>
          {imagen}
          <header>
            {logo}
            <span>{pase.organizationName}</span>
            <Dato {...saldo} />
          </header>
          <div className="fi-pase-abajo">
            <div>
              <Dato {...sigue} />
              <Dato {...pase.posterGeneric.footerFields[0]} />
            </div>
            {qr}
          </div>
        </>
      )}
    </div>
  )
}
