import { Add01Icon, CreditCardPosIcon, PrinterIcon } from '@hugeicons/core-free-icons'
import type { ReactNode } from 'react'

import { cuando, DICE_PASO, enLinea, esTarjeta, FALLAS, hastaDonde, PASOS, type DeMuestra, type QuePrueba, type SalioPrueba } from '~/data/aparatos'
import { laEligeSuApp } from '~/site/datos/aparatos'
import { usePrefs } from '~/site/prefs'
import { TONOS_MAQUETA } from '~/tokens'
import { cx, useMedia, vars } from '~/ui/base'
import { Cambia } from './aparatos-cambia'
import { Boton } from '~/ui/controles'
import { Tarjeta } from '~/ui/tarjeta'

import { ANCHO, Equipo, FORMA, Imprime, Tubo } from './aparatos-cuerpos'

// EL APARATO Y LO QUE TIENE CONECTADO (P13). A la izquierda el aparato, a la derecha su impresora y, entre los dos, un tubo de
// vidrio: al probar, el líquido lo recorre paso por paso. Si llega, sale el papel; si no, se queda donde se atoró. Al elegir otro
// aparato es el mismo cuerpo el que cambia de forma: nada se quita y se vuelve a poner.

export type EnPrueba = { id: string; que: QuePrueba; salio: SalioPrueba | null }

type Props = { a: DeMuestra; caja: string | null; va: EnPrueba | null; probar: (que: QuePrueba) => void; alConectar: () => void }

export function MesaDeAparato({ a, caja, va, probar, alConectar }: Props) {
  const { paleta } = usePrefs()
  const chico = useMedia('(max-width: 699px)')
  const tono = TONOS_MAQUETA[paleta ?? 'electrico']
  const falla = va?.salio?.falla ? FALLAS[va.salio.falla] : null
  const salio = va?.salio && !falla ? va.que : null
  const como = !va ? undefined : !va.salio ? 'va' : falla ? 'mal' : 'bien'
  const ancho = chico ? ANCHO.chico : ANCHO.grande
  return (
    <Tarjeta i={2} hueco="at-lugar" className="at-mesa">
      <figure
        className="at-escena"
        aria-label={`${a.nombre}${esTarjeta(a) ? '' : a.impresora ? `, con ${a.impresora.nombre}` : ', sin impresora'}`}
        data-forma={FORMA[a.tipo]}
        data-sola={a.impresora ? undefined : ''}
        data-con-cajon={a.cajon ? '' : undefined}
        data-como={como}
        style={vars({ '--ancho': ancho, '--p': hastaDonde(va), '--de': tono.zoclo, '--al': tono.letrero, '--manija': tono.silla })}
      >
        <div className="at-objetos" aria-hidden>
          <span className="at-cajon" data-abierto={salio === 'cajon' ? '' : undefined}>
            <i />
          </span>
          <span className="at-pie" />
          <Equipo lejos={!enLinea(a)}>
            <Cambia clave={`${a.id}-${a.persona?.nombre ?? ''}-${salio === 'cobro'}`}>
              {esTarjeta(a) ? (
                <b>{salio === 'cobro' ? 'Lista' : 'Cobros'}</b>
              ) : (
                <>
                  <b>{a.persona?.nombre ?? 'MorphiqPOS'}</b>
                  <small>{enLinea(a) ? (caja ?? (a.persona ? 'En servicio' : 'En la entrada')) : cuando(a)}</small>
                </>
              )}
            </Cambia>
          </Equipo>
          <span className="at-impresora">
            <Imprime ancho={a.impresora?.anchoMm} sale={salio === 'impresora'} />
          </span>
        </div>
        <Tubo ancho={ancho} hay={va !== null} />
      </figure>
      <Pasos a={a} va={va} />
      <Acciones a={a} va={como === 'va' ? va!.que : null} probar={probar} alConectar={alConectar} />
    </Tarjeta>
  )
}

/** Probar lo que tiene o conectarle lo que le falta. El que no toca se pliega y el otro ocupa su lugar. */
function Acciones({ a, va, probar, alConectar }: { a: DeMuestra; va: QuePrueba | null; probar: (que: QuePrueba) => void; alConectar: () => void }) {
  const suya: QuePrueba = esTarjeta(a) ? 'cobro' : 'impresora'
  const sePrueba = esTarjeta(a) || a.impresora !== null
  return (
    <div className="at-acciones">
      <Abre hay={!sePrueba && !laEligeSuApp(a)}>
        <Boton antes={Add01Icon} onClick={alConectar}>
          Conectar impresora
        </Boton>
      </Abre>
      <Abre hay={sePrueba}>
        <Boton antes={esTarjeta(a) ? CreditCardPosIcon : PrinterIcon} cargando={va === suya} data-sonido="ninguno" onClick={() => probar(suya)}>
          Probar
        </Boton>
      </Abre>
      <Abre hay={a.cajon}>
        <Boton tono="secundario" cargando={va === 'cajon'} data-sonido="ninguno" onClick={() => probar('cajon')}>
          Abrir el cajón
        </Boton>
      </Abre>
    </div>
  )
}

const Abre = ({ hay, children }: { hay: boolean; children: ReactNode }) => (
  <span className="at-abre" data-hay={hay ? '' : undefined} inert={!hay}>
    <span>{children}</span>
  </span>
)

const BIEN: Record<QuePrueba, string> = { impresora: 'Salió el papel.', cajon: 'Se abrió.', cobro: 'Contestó. Ya puede cobrar.' }

/** Los cuatro pasos debajo del tubo y, abajo, cómo salió: si se atoró, qué hacer. */
function Pasos({ a, va }: { a: DeMuestra; va: EnPrueba | null }) {
  const falla = va?.salio?.falla ? FALLAS[va.salio.falla] : null
  const llego = va?.salio ? PASOS.indexOf(va.salio.paso) : -1
  const que = va?.que ?? 'impresora'
  const sinNada = !a.impresora && !esTarjeta(a)
  const dice = sinNada ? (
    <>
      <b>Sin impresora.</b> {laEligeSuApp(a) && 'Se elige en la app de MorphiqPOS.'}
    </>
  ) : falla ? (
    <>
      <b>{falla.dice}.</b> {falla.haz}
    </>
  ) : va?.salio ? (
    BIEN[que]
  ) : va ? (
    'Probando…'
  ) : null
  return (
    <div className="at-pasos" data-sola={a.impresora ? undefined : ''}>
      <ol aria-label="Cómo va la prueba">
        {PASOS.map((p, i) => (
          <li key={p} className={cx(!va?.salio ? undefined : i < llego || (i === llego && !falla) ? 'bien' : i === llego ? 'mal' : 'no')} style={{ transitionDelay: `${va?.salio ? i * 90 : 0}ms` }}>
            <Cambia clave={que}>{DICE_PASO[que][p]}</Cambia>
          </li>
        ))}
      </ol>
      <p role="status">
        <Cambia clave={sinNada ? 'sin' : falla ? falla.dice : va?.salio ? que : va ? 'va' : ''}>{dice}</Cambia>
      </p>
    </div>
  )
}
