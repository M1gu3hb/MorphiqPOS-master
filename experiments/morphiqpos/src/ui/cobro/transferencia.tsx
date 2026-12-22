import { BankIcon } from '@hugeicons/core-free-icons'

import { Ico } from '~/ui/base'

import { Escena, Leyenda, type EscenaProps } from './escena'
import { Disco } from './palomita'

// Transferencia SPEI: un aro que respira mientras se espera el depósito; al llegar, el aro se recoge en el
// disco y el banco da paso a la palomita.

const TEXTOS: Partial<Record<EscenaProps['fase'], string>> = {
  entra: 'Esperando la transferencia…',
  espera: 'Esperando la transferencia…',
  pliega: 'Transferencia recibida',
  listo: 'Transferencia recibida',
  sale: 'Transferencia recibida',
}

export function EscenaTransferencia({ fase, discoRef }: EscenaProps) {
  return (
    <Escena metodo="transferencia" fase={fase}>
      <div className="a-cobro-foco">
        <span className="a-cobro-aro" />
        <span className="a-cobro-aro" data-eco />
        <Disco ref={discoRef}>
          <span className="a-cobro-icono">
            <Ico icon={BankIcon} size={30} stroke={1.5} />
          </span>
        </Disco>
      </div>
      <Leyenda texto={TEXTOS[fase] ?? 'Esperando la transferencia…'} />
    </Escena>
  )
}
