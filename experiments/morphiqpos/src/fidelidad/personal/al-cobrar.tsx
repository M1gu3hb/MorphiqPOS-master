import { TarjetaCliente } from '~/fidelidad/cara/tarjeta'
import { momento } from '~/momentos'
import { useNegocio } from '~/site/negocio-vivo'

import { useFrecuentes, usePuertaDelNegocio } from '../usa'
import { useAtiende } from './atiende'
import { Busca, EnLaMano } from './mostrador'
import { SuQr } from './su-qr'

// AL TERMINAR DE COBRAR, dentro de su hoja: la cuenta ya se sabe cuál es, así que sólo falta de quién es la tarjeta. Quien no tiene, escanea
// aquí mismo y se va con la suya, ya sellada.

export default function AlCobrar({ folio }: { folio: string }) {
  const { estado, cara } = useFrecuentes()
  const { programa } = estado
  const puerta = usePuertaDelNegocio()
  const n = useNegocio()
  const a = useAtiende({ puerta, programa, cuentaFija: folio })
  const { mia } = a
  const cuenta = estado.cuentas.find((c) => c.folio === folio)
  const sumada = estado.movimientos.some((m) => m.cuenta === folio)
  if (mia)
    return (
      <div className="tj-cobro" key={mia.id}>
        <div className="tj-cobro-tarjeta">
          <TarjetaCliente cara={cara} negocio={n.nombre} cliente={mia.nombre} avance={mia.avance} alCaer={(cual) => momento('agregar', undefined, { tono: cual < 0 ? 0 : Math.min(12, cual) })} alGanar={() => momento('descuento')} />
        </div>
        <EnLaMano a={a} como={programa.como} sinCuentas />
      </div>
    )
  return (
    <div className="tj-cobro">
      {cuenta && !sumada && <SuQr pase={cuenta.pase} dice={programa.como === 'visitas' ? 'O que lo escanee: se hace su tarjeta y esta visita ya cuenta.' : 'O que lo escanee: se hace su tarjeta y estos puntos ya cuentan.'} />}
      {sumada && <p className="tj-nota">Esta cuenta ya sumó.</p>}
      <Busca a={a} />
    </div>
  )
}
