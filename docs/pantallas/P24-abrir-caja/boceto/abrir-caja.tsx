import { ArrowRight01Icon } from '@hugeicons/core-free-icons'
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react'

import { usePrefs } from '~/site/prefs'
import { cx, Ico } from '~/ui/base'
import { Boton, Segmentado } from '~/ui/controles'
import { Teclado, teclear } from '~/ui/entradas'
import { Suelta, Tarjeta } from '~/ui/tarjeta'
import { Tecleada, vistoDe } from '~/ui/tecleada'

import { CASOS, escenaDe, type Caja, type Caso } from './casos'
import { MostradorLigero, MostradorVivo } from './mostrador'

// ABRIR CAJA (boceto de P24). Una sola respuesta enorme por momento: con cuánto abre, quién la tiene, que ya está aquí, o
// que se quedó abierta desde ayer. El mostrador enseña lo mismo con sus cajones. El momento de cada foto llega por
// localStorage (`p24`).

const PEDIDO = localStorage.getItem('p24') ?? 'libre'
const FONDOS = [
  { value: '1000', label: '$1,000' },
  { value: '2000', label: '$2,000' },
  { value: '3000', label: '$3,000' },
  { value: 'otro', label: 'Otro' },
] as const
const corto = (nombre: string) => nombre.split(' ')[0]!
const pesos = (n: number) => `$${n.toLocaleString('es-MX')}`

/** La caja en chiquito, con su color: la misma del mostrador. */
const Cajita = ({ color }: { color: string }) => <i aria-hidden className="ac-cajita" style={{ '--caja': color } as CSSProperties} />

function Quien({ c, aqui }: { c: Caja; aqui: boolean }) {
  if (!c.quien) return <span>{aqui ? 'En este aparato' : 'Libre'}</span>
  return (
    <span className="ac-quien">
      <b>{c.quien.nombre}</b>
      <small>{c.quien.donde === 'Aquí' ? 'En este aparato' : c.quien.desde === 'ayer' ? 'Desde ayer' : `Desde las ${c.quien.desde}`}</small>
    </span>
  )
}

function Lista({ caso, alElegir }: { caso: Caso; alElegir: (id: string) => void }) {
  return (
    <Tarjeta i={2} hueco="ac-lista-hueco" className="ac-lista">
      <ul>
        {caso.cajas.map((c) => (
          <li key={c.id}>
            <button type="button" aria-pressed={c.id === caso.elegida} onClick={() => alElegir(c.id)}>
              <Cajita color={c.color} />
              <strong>{c.nombre}</strong>
              <Quien c={c} aqui={c.id === caso.aqui} />
              <Ico icon={ArrowRight01Icon} size={16} />
            </button>
          </li>
        ))}
      </ul>
    </Tarjeta>
  )
}

export default function AbrirCaja() {
  const { version } = usePrefs()
  const [caso, setCaso] = useState<Caso>(CASOS[PEDIDO] ?? CASOS.libre!)
  const [teclado, setTeclado] = useState(!!caso.teclado)
  const [escrito, setEscrito] = useState(String(caso.fondo))
  const caja = caso.cajas.find((c) => c.id === caso.elegida)
  const mia = caso.cajas.find((c) => c.id === caso.aqui)
  const libre = caso.cajas.find((c) => !c.quien)
  const escena = useMemo(() => escenaDe(caso), [caso])

  const pon = (cambio: Partial<Caso>) => setCaso((c) => ({ ...c, ...cambio }))
  const fondoDe = (n: number) => {
    setEscrito(String(n))
    pon({ fondo: n })
  }
  // Una libre se pone debajo de la terminal al tocarla; una con dueño sólo enseña de quién es.
  const elegir = (id: string) => {
    const c = caso.cajas.find((x) => x.id === id)
    if (!c) return
    setTeclado(false)
    if (c.quien && c.quien.donde !== 'Aquí') pon({ elegida: id, paso: 'ocupada' })
    else pon({ elegida: id, aqui: id, paso: c.quien ? 'abierta' : 'elegir' })
  }

  const dice = ((): { antes: string; grande: ReactNode; letras?: string; despues?: ReactNode; pie: ReactNode } => {
    const nombre = caja?.nombre ?? ''
    switch (caso.paso) {
      case 'elegir': {
        const propio = !FONDOS.some((f) => f.value === String(caso.fondo))
        return {
          antes: `${nombre} abre con`,
          grande: <Tecleada texto={vistoDe(escrito)} apagada={!escrito} className="ac-cifra" anuncio={pesos(caso.fondo)} />,
          pie: (
            <>
              <Segmentado
                etiqueta="Fondo de caja"
                opciones={FONDOS}
                valor={teclado || propio ? 'otro' : (String(caso.fondo) as (typeof FONDOS)[number]['value'])}
                alCambiar={(v) => {
                  setTeclado(v === 'otro')
                  if (v !== 'otro') fondoDe(Number(v))
                }}
                talla="lg"
              />
              {caso.estado === 'fallo' ? (
                <>
                  <Boton>Reintentar</Boton>
                  <p className="ac-fallo" role="alert">
                    No se abrió. No hay conexión.
                  </p>
                </>
              ) : (
                <Boton>Abrir {nombre.length > 18 ? 'esta caja' : nombre}</Boton>
              )}
            </>
          ),
        }
      }
      case 'abierta':
        return { antes: `${nombre} abrió con`, grande: <Tecleada texto={vistoDe(escrito)} className="ac-cifra" />, despues: `${caja?.quien?.nombre}, ${caja?.quien?.desde}`, pie: <Boton>Empezar a cobrar</Boton> }
      case 'ocupada':
        return {
          antes: `${nombre} la tiene`,
          grande: corto(caja?.quien?.nombre ?? ''),
          letras: corto(caja?.quien?.nombre ?? ''),
          despues: [`Desde las ${caja?.quien?.desde}, en ${caja?.quien?.donde}.`, 'Si la traes, allá ya no se cobra.'].map((f) => <span key={f}>{f}</span>),
          pie: (
            <>
              <Boton onClick={() => pon({ paso: 'traida', aqui: caso.elegida })}>Traer a este aparato</Boton>
              <Boton tono="secundario" onClick={() => mia && elegir(mia.id)}>
                Usar {mia?.nombre}
              </Boton>
            </>
          ),
        }
      case 'traida':
        return {
          antes: `${nombre} ya está`,
          grande: 'Aquí',
          despues: (
            <>
              Terminal 2 se quedó sin caja.{' '}
              <button type="button" className="ac-deshacer" onClick={() => pon({ paso: 'ocupada', aqui: 'barra' })}>
                Deshacer
              </button>
            </>
          ),
          pie: <Boton>Empezar a cobrar</Boton>,
        }
      case 'ayer':
        return {
          antes: `${nombre} sigue abierta desde`,
          grande: 'Ayer',
          despues: [`La abrió ${caja?.quien?.nombre} el domingo 20-12.`, 'Haz su corte antes de cobrar.'].map((f) => <span key={f}>{f}</span>),
          pie: (
            <>
              <Boton>Hacer el corte</Boton>
              {libre && (
                <Boton tono="secundario" onClick={() => elegir(libre.id)}>
                  Usar {libre.nombre}
                </Boton>
              )}
            </>
          ),
        }
      case 'llenas':
        return { antes: 'Cajas abiertas', grande: '4 de 4', despues: ['Trae una a este aparato,', 'o haz el corte de alguna para abrir otra.'].map((f) => <span key={f}>{f}</span>), pie: null }
    }
  })()

  return (
    <div className="ac" data-version={version} data-paso={caso.paso} data-estado={caso.estado} data-teclado={teclado ? '' : undefined} data-sola={caso.cajas.length === 1 ? '' : undefined}>
      <figure className="ac-mostrador">{version === 'ligera' ? <MostradorLigero caso={PEDIDO} cajas={caso.cajas} /> : <MostradorVivo escena={escena} />}</figure>
      <Suelta i={0} className="ac-cabeza">
        <h1>Abrir caja</h1>
      </Suelta>
      <Suelta i={1} className="ac-dice">
        <p className="ac-antes">{dice.antes}</p>
        <div data-larga={caso.fondo >= 100000 ? '' : undefined} className={cx('ac-grande', typeof dice.grande === 'string' && 'ac-palabra')}>{dice.grande}</div>
        {dice.despues && <p className="ac-despues">{dice.despues}</p>}
        {dice.pie && <div className="ac-pie">{dice.pie}</div>}
      </Suelta>
      {teclado ? (
        <Tarjeta i={2} hueco="ac-lista-hueco" className="ac-teclado">
          <Teclado
            entero
            etiqueta="Fondo de caja"
            alPulsar={(t) => {
              const n = teclear(escrito, t)
              setEscrito(n)
              pon({ fondo: Number(n || 0) })
            }}
          />
        </Tarjeta>
      ) : (
        caso.cajas.length > 1 && <Lista caso={caso} alElegir={elegir} />
      )}
    </div>
  )
}
