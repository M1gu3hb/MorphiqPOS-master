import { CalendarAdd01Icon, Navigation03Icon } from '@hugeicons/core-free-icons'
import { useEffect, useState } from 'react'

import { momento } from '~/portal/momentos'

import { bajaCita, cita } from '../calendario'
import { paredDe } from '../datos/fechas'
import type { Casa, ConQue, Mia } from '../datos/tipos'
import { Boton, Ico } from '../base'
import { diceHora, diceNo, pesos, tituloDe } from '../textos'
import type { Hilo } from '../usa-reserva'

const comoLlegar = (n: Casa['negocio']) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${n.nombre}, ${n.domicilio.replace(/\s*\n\s*/g, ', ')}`)}`
/** Lo que falta, contando hacia atrás. */
function useQueda(hasta: number | null, ahora: () => number) {
  const [ms, pon] = useState(() => (hasta ?? 0) - ahora())
  useEffect(() => {
    if (hasta === null) return
    const f = () => pon(hasta - ahora())
    f()
    const t = setInterval(f, 1000)
    return () => clearInterval(t)
  }, [hasta])
  return Math.max(0, ms)
}
const reloj = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`

function dinero(m: Mia): string | null {
  const [sigue, seFue] = [m.pagado - m.devuelto, m.estado === 'cancelada' || m.estado === 'no-llego']
  const deGarantia = m.pide.cobro === 'garantia'
  if (m.dinero === 'por-revisar') return 'El restaurante va a revisar tu pago.'
  // Si la reserva sigue en pie, lo que regresa es un pago de más: el suyo se queda.
  if (m.dinero === 'en-camino') return seFue && deGarantia ? `Se cobran ${pesos(m.pide.total)} de tu tarjeta.` : seFue || !m.puede.cancelar ? `${pesos(sigue)} van de regreso.` : 'Un pago de más va de regreso.'
  if (m.devuelto && !sigue) return `Ya te devolvieron ${pesos(m.devuelto)}.`
  if (seFue && sigue) return deGarantia ? `Se cobraron ${pesos(sigue)} de tu tarjeta.` : `Se quedan los ${pesos(sigue)} del anticipo.`
  return sigue ? `Dejaste ${pesos(sigue)}: se descuentan de tu cuenta.` : m.garantizada ? 'Tu tarjeta quedó en garantía. No se ha cobrado nada.' : null
}

/** Tu reserva: lo que sigue, y desde aquí mismo cambiarla o cancelarla. */
export function LaMia({ h, mia, ahora, alIr }: { h: Hilo; mia: Mia; ahora: () => number; alIr: (url: string) => void }) {
  const { casa } = h
  const [seguro, ponSeguro] = useState(false)
  const queda = useQueda(mia.estado === 'por-pagar' ? mia.hasta : null, ahora)
  const tarde = mia.cancelaHasta !== null && ahora() > mia.cancelaHasta
  const paga = async (con: ConQue) => {
    momento('enviar')
    const r = await h.paga(con)
    if (r?.ok) alIr(r.url)
  }
  const avisan = casa.comprueba === false ? 'Aquí mismo vas a ver qué te contestan.' : 'Te avisamos con un mensaje.'
  const dice = {
    'por-pagar': mia.pide.cobro === 'garantia' ? `Falta tu tarjeta. No se cobra nada hoy: sólo si no llegas${tarde ? ' o cancelas' : ''}, ${pesos(mia.pide.total)}.` : `Falta el anticipo de ${pesos(mia.pide.total)}. Se descuenta de tu cuenta.${tarde ? ' Si cancelas, no se devuelve.' : ''}`,
    'por-contestar': mia.hasta ? `Te contestan antes de las ${diceHora(paredDe(mia.hasta, casa.zona).min)}. ${avisan}` : avisan,
    confirmada: casa.textos.gracias || `Tu mesa se guarda ${casa.tolerancia} minutos.`,
    sentada: '',
    'no-llego': casa.negocio.telefono ? `¿Pasó algo? Llama al ${casa.negocio.telefono}.` : '',
    cancelada: '',
    rechazada: 'El restaurante no pudo recibirte a esa hora.',
    vencida: 'Pasó el tiempo y la mesa se soltó.',
  }[mia.estado]
  const suDinero = dinero(mia)
  return (
    <div className="r-mia">
      <h2 tabIndex={-1}>{tituloDe(mia.estado)}</h2>
      {dice && <p>{dice}</p>}
      {suDinero && <p>{suDinero}</p>}
      {h.no && (
        <p role="alert" className="r-mal">
          {diceNo(h.no)}
        </p>
      )}
      {mia.puede.pagar && (
        <div className="r-paga">
          <Boton ancho disabled={h.ocupado} onClick={() => void paga('tarjeta')}>
            {mia.pide.cobro === 'garantia' ? 'Dejar mi tarjeta' : `Pagar ${pesos(mia.pide.total)}`}
          </Boton>
          <p>
            <span className="r-num">Se guarda {reloj(queda)}</span>
            {mia.pide.cobro === 'anticipo' && (
              <button type="button" className="r-liga" disabled={h.ocupado} onClick={() => void paga('transferencia')}>
                Pagar con transferencia
              </button>
            )}
          </p>
        </div>
      )}
      {mia.estado === 'confirmada' && (
        <div className="r-luego">
          <Boton ancho onClick={() => (momento('listo'), bajaCita(cita(mia, { ...casa.negocio, zona: casa.zona, enlace: `${location.origin}${location.pathname}#${mia.llave}`, ahora: ahora() }), `${mia.folio}.ics`))}>
            <Ico icon={CalendarAdd01Icon} size={20} />A mi calendario
          </Boton>
          {casa.negocio.domicilio && (
            <a className="a-boton" data-tono="secundario" href={comoLlegar(casa.negocio)} target="_blank" rel="noopener noreferrer" aria-label="Cómo llegar">
              <Ico icon={Navigation03Icon} size={20} />
            </a>
          )}
        </div>
      )}
      {!mia.puede.cancelar && !mia.puede.pagar && mia.estado !== 'sentada' && casa.estado === 'abierta' && (
        <Boton ancho onClick={h.otra}>
          Otra reserva
        </Boton>
      )}
      {(mia.puede.cambiar || mia.puede.cancelar) && (
        <div className="r-cambia" data-seguro={seguro ? '' : undefined}>
          {seguro ? (
            <>
              <span>{tarde && mia.garantizada ? `Ya es tarde: se cobran ${pesos(mia.pide.total)}.` : tarde && mia.pagado > mia.devuelto ? `Ya es tarde: se quedan los ${pesos(mia.pagado - mia.devuelto)}.` : '¿Cancelarla?'}</span>
              <button type="button" className="r-liga" data-mal="" disabled={h.ocupado} onClick={() => (momento('quitar'), void h.cancela().then(() => ponSeguro(false)))}>
                Sí, cancelar
              </button>
              <button type="button" className="r-liga" onClick={() => ponSeguro(false)}>
                No
              </button>
            </>
          ) : (
            <>
              {mia.puede.cambiar && casa.estado === 'abierta' && (
                <button type="button" className="r-liga" onClick={h.empiezaCambio}>
                  Cambiar
                </button>
              )}
              {mia.puede.cancelar && (
                <button type="button" className="r-liga" onClick={() => ponSeguro(true)}>
                  Cancelar
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}
