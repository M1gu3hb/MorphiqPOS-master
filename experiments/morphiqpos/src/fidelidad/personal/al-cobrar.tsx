import type { TarjetaAlCobrar } from '@morphiqpos/contracts'
import { useEffect, useState, type ReactNode } from 'react'

import type { Guardado } from '~/fidelidad/cara/estilos'
import { TarjetaCliente } from '~/fidelidad/cara/tarjeta'
import { momento } from '~/momentos'
import { MOTOR } from '~/site/datos/encendido'
import { useNegocio } from '~/site/negocio-vivo'

import type { Junta } from '../datos/tipos'
import type { LoMio } from '../datos/vista'
import { dice, tantos } from '../textos'
import { useEnServicio, useFrecuentes, usePuertaDelNegocio } from '../usa'
import { useAtiende } from './atiende'
import { Busca, EnLaMano } from './mostrador'
import { SuQr } from './su-qr'

// AL TERMINAR DE COBRAR, dentro de su hoja: la cuenta ya se sabe cuál es, así que sólo falta de quién es la tarjeta. Quien no tiene, escanea
// aquí mismo y se va con la suya, ya sellada.
//
// Con el motor, la cuenta de un cliente ya sumó al cobrarse: se abre con su tarjeta puesta. Si a la cuenta no se le puso cliente, se busca.

type Props = { folio: string; /** Lo que contestó el cobro (sólo con el motor). Sin esto, a la cuenta no se le puso cliente. */ suma?: TarjetaAlCobrar }

function DeMuestra({ folio }: Props) {
  const { estado, cara } = useFrecuentes()
  const { programa } = estado
  const puerta = usePuertaDelNegocio()
  const a = useAtiende({ puerta, programa, cuentaFija: folio })
  const { mia } = a
  const cuenta = estado.cuentas.find((c) => c.folio === folio)
  const sumada = estado.movimientos.some((m) => m.cuenta === folio)
  if (mia)
    return (
      <Suya cara={cara} mia={mia}>
        <EnLaMano a={a} como={programa.como} sinCuentas />
      </Suya>
    )
  return (
    <div className="tj-cobro">
      {cuenta && !sumada && <SuQr pase={cuenta.pase} dice={programa.como === 'visitas' ? 'O que lo escanee: se hace su tarjeta y esta visita ya cuenta.' : 'O que lo escanee: se hace su tarjeta y estos puntos ya cuentan.'} />}
      {sumada && <p className="tj-nota">Esta cuenta ya sumó.</p>}
      <Busca a={a} />
    </div>
  )
}

function DelMotor({ folio, suma }: Props) {
  const { programa, cara, puerta, enlaces } = useEnServicio()
  const { como } = programa
  const a = useAtiende({ puerta, programa, cuentaFija: folio })
  const { mia } = a
  // La de quien se puso en la cuenta se trae al abrir: mientras llega no se pregunta de quién es.
  const [espera, setEspera] = useState(!!suma?.tarjeta)
  useEffect(() => {
    if (suma?.tarjeta) void a.abre({ id: suma.tarjeta }).finally(() => setEspera(false))
  }, [])
  const porque = suma && 'no' in suma ? diceNoSumo(suma, como) : null
  if (mia) {
    // Todavía se le puede sumar a alguien: no sumó sola, o se deshizo.
    const falta = a.cuentas.some((c) => c.folio === folio)
    const yaSumo = falta ? undefined : suma && 'cuanto' in suma && suma.tarjeta === mia.id ? `Esta cuenta ya sumó ${tantos(suma.cuanto, como)}.` : 'Esta cuenta ya sumó.'
    return (
      <Suya cara={cara} mia={mia}>
        {falta && porque && <p className="tj-nota">{porque}</p>}
        <EnLaMano a={a} como={como} sinCuentas enlaces={enlaces} yaSumo={yaSumo} />
      </Suya>
    )
  }
  if (espera) return <div className="min-h-[24rem]" aria-busy="true" />
  return (
    <div className="tj-cobro">
      {porque && <p className="tj-nota">{porque}</p>}
      <Busca a={a} conAlta />
    </div>
  )
}
const diceNoSumo = ({ no, dato }: Extract<TarjetaAlCobrar, { no: unknown }>, como: Junta) =>
  no === 'no-se-pudo' ? 'El cobro quedó, pero no se pudo sumar en su tarjeta. Súmalo aquí.' : dice({ ok: false, porque: no, ...(dato !== undefined && { dato }) }, como)

function Suya({ cara, mia, children }: { cara: Guardado; mia: LoMio; children: ReactNode }) {
  const n = useNegocio()
  return (
    <div className="tj-cobro" key={mia.id}>
      <div className="tj-cobro-tarjeta">
        <TarjetaCliente cara={cara} negocio={n.nombre} cliente={mia.nombre} avance={mia.avance} alCaer={(cual) => momento('agregar', undefined, { tono: cual < 0 ? 0 : Math.min(12, cual) })} alGanar={() => momento('descuento')} />
      </div>
      {children}
    </div>
  )
}

export default MOTOR ? DelMotor : DeMuestra
