import { ArrowRight01Icon } from '@hugeicons/core-free-icons'

import type { Armar, DelRegistro } from '~/fidelidad/armar'
import { juntaPor, type ComoVa, type PorRevisar } from '~/fidelidad/datos/vista'
import { tantos } from '~/fidelidad/textos'
import { momento } from '~/momentos'
import { MOTOR } from '~/site/datos/encendido'
import { navegar } from '~/site/router'
import { Ico } from '~/ui/base'

import { Grupo } from './portal-renglones'

// CÓMO VA: lo que conviene revisar y todo lo que ha pasado, con quién lo hizo. Aquí nada se edita: lo que se corrige es otro movimiento.

const DICE: Record<PorRevisar['que'], (x: PorRevisar, de: string) => string> = {
  'misma-tarjeta': (x, de) => `Le sumó ${x.veces} veces a ${de}, sin leer su código.`,
  'con-ticket': (x, de) => `Sacó ${x.veces} tickets que sumaron en la tarjeta de ${de}.`,
  'a-mano': (x) => `Sumó ${x.veces} veces a mano este mes.`,
  'con-pin': (x) => `Entregó ${x.veces} premios con permiso de gerencia.`,
}
/** Con el motor también vuelve un premio que se usó en una cuenta y al final no. */
function queVolvio(m: DelRegistro): string | null {
  if (!MOTOR) return null
  if (m.que === 'caduca') return `perdió ${tantos(m.cuanto, m.de)}: se vencieron`
  if (m.que !== 'regresa' && m.que !== 'deshace') return null
  if (m.premio) return `recuperó ${m.premio.nombre}: no lo usó`
  if (m.que === 'deshace') return null
  return m.cuanto > 0 ? `recuperó ${tantos(m.cuanto, m.de)}: se corrigió una devolución` : `perdió ${tantos(m.cuanto, m.de)}: la cuenta se canceló o se devolvió`
}
function queHizo(m: DelRegistro): string {
  const volvio = queVolvio(m)
  if (volvio) return volvio
  if (m.que === 'gana') return `ganó ${m.premio!.nombre}`
  if (m.que === 'canje') return `canjeó ${m.premio!.nombre}`
  if (m.que === 'deshace') return 'se deshizo'
  if (m.que === 'caduca') return `se le vencieron ${tantos(m.cuanto, m.de)}`
  if (m.que === 'regresa') return m.cuanto > 0 ? `se le regresaron ${tantos(m.cuanto, m.de)}: se corrigió una devolución` : `se le quitaron ${tantos(m.cuanto, m.de)}: ${m.consumo ? 'se devolvió una parte' : 'la cuenta se canceló o se devolvió'}`
  return `sumó ${tantos(m.cuanto, m.de)}${m.que === 'mano' ? ' a mano' : ''}`
}
const HORA = new Intl.DateTimeFormat('es-MX', { hour: 'numeric', minute: '2-digit' })
const DIA = new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })
const mismoDia = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString()
const diaDe = (cuando: number, ahora: number) => (mismoDia(cuando, ahora) ? 'Hoy' : mismoDia(cuando, ahora - 86_400_000) ? 'Ayer' : DIA.format(cuando))

type Props = Pick<Armar, 'registro' | 'quien' | 'mas'> & { comoVa: ComoVa; deQuien: Armar['deQuien']; /** Nulo: nadie se hace la suya solo. */ alInvitar: (() => void) | null }
export function PanelVa({ comoVa, registro, deQuien: de, quien: nombreDe, mas, alInvitar }: Props) {
  const ahora = Date.now()
  const dias = juntaPor(registro, (m) => diaDe(m.cuando, ahora))
  return (
    <>
      {comoVa.revisar.length > 0 && (
        <Grupo titulo="Conviene revisar">
          <ul className="fe-revisar">
            {comoVa.revisar.map((x) => (
              <li key={`${x.que} ${x.quien} ${x.tarjeta}`}>
                <b>{nombreDe(x.quien)}</b>
                {DICE[x.que](x, x.tarjeta ? de(x.tarjeta) : '')}
              </li>
            ))}
          </ul>
        </Grupo>
      )}
      <div className="fe-registro" tabIndex={0} role="region" aria-label="Lo que ha pasado">
        {registro.length === 0 && <p className="fe-nota">Aquí sale cada visita, cada premio y quién lo hizo.</p>}
        {[...dias].map(([dia, ms]) => (
          <section key={dia}>
            <h2>{dia}</h2>
            <ol>
              {ms.map((m) => (
                <li key={m.id}>
                  <span>
                    <b>{de(m.tarjeta)}</b> {queHizo(m)}
                    {m.motivo && <em>«{m.motivo}»</em>}
                  </span>
                  <small>
                    {HORA.format(m.cuando)}
                    <span>{m.quien === 'sistema' ? 'Solo' : nombreDe(m.quien)}</span>
                  </small>
                </li>
              ))}
            </ol>
          </section>
        ))}
        {mas && (
          <button type="button" className="pq-volver fe-ir" onClick={() => (momento('abrir'), mas())}>
            Ver los de antes
          </button>
        )}
      </div>
      <div className="pq-mas">
        {alInvitar && (
          <button type="button" className="pq-volver fe-ir" onClick={alInvitar}>
            El código para invitarlos
          </button>
        )}
        <button type="button" className="pq-volver fe-ir" onClick={() => (momento('pantalla'), navegar('tarjetas'))}>
          Buscar una tarjeta
          <Ico icon={ArrowRight01Icon} size={18} />
        </button>
      </div>
    </>
  )
}
