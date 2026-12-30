import { useEffect, useRef, useState } from 'react'
import { encode } from 'uqr'

import { ALTAS, aparatoNuevo, codigoDeAlta, diceCodigo, direccionDeAlta, dondeVa, paraImpresora, type Alta, type Aparato, type DeMuestra, type Encontrada } from '~/data/aparatos'
import { momento } from '~/momentos'
import { agrega, busca, conecta, esperaAlNuevo, laEligeSuApp, LLEVA_CODIGO, LO_QUE_SE_AGREGA, ponImpresora, ponNombre } from '~/site/datos/aparatos'
import { despues } from '~/site/datos/gesto'
import { usePrefs } from '~/site/prefs'
import { TONOS_MAQUETA } from '~/tokens'
import { useMedia, vars } from '~/ui/base'
import { Cambia } from './aparatos-cambia'
import { Continuo } from '~/ui/continuo'
import { Boton } from '~/ui/controles'
import { Hoja } from '~/ui/hoja'
import { Menu, MenuBoton, MenuGrupoRadio, MenuLista, MenuRadio } from '~/ui/menus'

import { ANCHO, Equipo, FORMA, Imprime, Tubo } from './aparatos-cuerpos'
import { Nombre } from './aparatos-ficha'

// AGREGAR UN APARATO (P13). Tres para escoger; el que se toca se queda y se vuelve de vidrio, ladeado: todavía no es de este
// negocio. Del otro lado del tubo está de dónde se conecta (el código o el aparato que lo va a usar). Cuando contesta, el líquido
// cruza, lo llena, y ya lleno se endereza y toma su material: es suyo. Son siempre las mismas piezas, de principio a fin.

/** `que`: con eso ya escogido. `viendo`: el que está en la mesa. */
export type PideAlta = { que: Alta | null; viendo: string }
type Fase = 'espera' | 'conecta' | 'lista'

const TITULO: Record<Alta, string> = { aparato: 'Escanea este código', impresora: 'Toca tu impresora', tarjeta: 'Toca tu terminal' }
const YA: Record<Alta, string> = { aparato: 'Ya está en línea', impresora: 'Ya imprime', tarjeta: 'Ya puede cobrar' }
const COMO_SE_LLAMA: Record<Alta, string> = { aparato: 'Tableta o teléfono', impresora: 'Impresora', tarjeta: 'Terminal' }
/** Hasta dónde llega el líquido: asomado mientras espera, y todo al conectar. */
const LLEGA: Record<Fase, number> = { espera: 0.12, conecta: 1, lista: 1 }

type Props = { pide: PideAlta | null; lista: readonly DeMuestra[]; caso: string | null; alCerrar: () => void; alListo: (id: string) => void }

export function AltaDeAparato({ pide, ...resto }: Props) {
  // Mientras la hoja se va, sigue escrito lo que decía. Cada vez que se abre, empieza de nuevo.
  const [visto, setVisto] = useState<{ pide: PideAlta | null; vez: number }>({ pide: null, vez: 0 })
  if (pide && pide !== visto.pide) setVisto({ pide, vez: visto.vez + 1 })
  return visto.pide && <Paso key={visto.vez} abierta={pide !== null} pide={visto.pide} {...resto} />
}

function Paso({ abierta, pide, lista, caso, alCerrar, alListo }: Omit<Props, 'pide'> & { pide: PideAlta; abierta: boolean }) {
  // Con una sola cosa que agregar no se pregunta cuál.
  const unica = LO_QUE_SE_AGREGA.length === 1
  const [que, setQue] = useState<Alta | null>(unica ? LO_QUE_SE_AGREGA[0]! : pide.que)
  const [fase, setFase] = useState<Fase>('espera')
  const [hay, setHay] = useState<{ lista: readonly Encontrada[]; termino: boolean }>({ lista: [], termino: false })
  const [vuelta, setVuelta] = useState(0)
  const [cual, setCual] = useState<string | null>(null)
  const [donde, setDonde] = useState(() => dondeVa(lista, pide.viendo))
  const [codigo] = useState(() => codigoDeAlta(Math.random()))
  const [nuevo, setNuevo] = useState<Aparato | null>(null)
  const [noGuardo, setNoGuardo] = useState(false)
  const deja = useRef<(() => void) | null>(null)
  const nombres = lista.map((x) => x.nombre)

  const llega = (guarda: () => boolean) => {
    setFase('conecta')
    momento('enviar')
    deja.current = conecta(() => {
      setNoGuardo(!guarda())
      setFase('lista')
      momento(que === 'impresora' ? 'ticket' : 'enServicio')
    })
  }
  const llegaUno = (a: Aparato) => {
    setNuevo(a)
    llega(() => agrega(a))
  }
  // Lo que espera o busca, mientras la hoja esté abierta y no se haya tocado nada.
  useEffect(() => {
    if (!abierta || !que) return
    deja.current = que === 'aparato' ? esperaAlNuevo((x) => llegaUno({ ...aparatoNuevo(x.id ?? `ap-${codigo}`, x.tipo, x.sistema, nombres), ...(x.nombre && { nombre: x.nombre }) })) : busca(que, caso, (l, termino) => setHay({ lista: l, termino }))
    return () => deja.current?.()
  }, [abierta, que, vuelta])

  const escoge = (q: Alta) => {
    momento('opcion')
    setHay({ lista: [], termino: false })
    setQue(q)
  }
  const atras = () => {
    momento('opcion')
    setQue(null)
  }
  const otraVez = () => {
    momento('opcion')
    setHay({ lista: [], termino: false })
    setVuelta((v) => v + 1)
  }
  const toca = (e: Encontrada) => {
    if (fase !== 'espera') return
    deja.current?.()
    setCual(e.id)
    const { impresora } = e
    if (impresora) llega(() => ponImpresora(donde, { ...impresora, cajon: !!e.cajon }))
    else llegaUno(aparatoNuevo(`ap-${codigo}`, 'tarjeta', e.nota, nombres))
  }
  const suyo = lista.find((x) => x.id === (que === 'impresora' ? donde : pide.viendo)) ?? lista[0]!
  const elegida = hay.lista.find((e) => e.id === cual)
  const titulo = !que ? '¿Qué vas a agregar?' : fase === 'lista' ? YA[que] : fase === 'conecta' ? 'Conectando…' : TITULO[que]

  return (
    <Hoja abierta={abierta} alCerrar={alCerrar} titulo={<Cambia clave={titulo}>{titulo}</Cambia>} className="al">
      <Escena que={que} fase={fase} de={suyo} codigo={codigo} ancho58={elegida?.impresora?.anchoMm} nombre={nuevo ? (lista.find((x) => x.id === nuevo.id)?.nombre ?? nuevo.nombre) : null} escoge={escoge} />
      <Continuo className="al-abajo">
        {que === 'aparato' && fase !== 'lista' && (
          <p key="codigo" className="al-codigo">
            <span>Con la cámara de la tableta o del teléfono. {LLEVA_CODIGO ? 'O abre ahí MorphiqPOS y escribe' : 'Luego entra ahí con tu PIN.'}</span>
            {LLEVA_CODIGO && <strong>{diceCodigo(codigo)}</strong>}
          </p>
        )}
        {que === 'impresora' && fase === 'espera' && (
          <Donde key="donde" lista={paraImpresora(lista).filter((x) => !laEligeSuApp(x))} donde={donde} alCambiar={setDonde} />
        )}
        {(que === 'impresora' || que === 'tarjeta') && fase !== 'lista' && hay.lista.map((e) => (cual === null || cual === e.id) && (
          <button key={e.id} type="button" className="al-hallada" data-sonido="ninguno" aria-disabled={fase !== 'espera' || undefined} data-va={cual === e.id ? '' : undefined} onClick={() => toca(e)}>
            <b>{e.nombre}</b>
            <small>{e.nota}</small>
          </button>
        ))}
        {(que === 'impresora' || que === 'tarjeta') && fase === 'espera' && !(hay.termino && hay.lista.length) && (
          <p key="busca" className="al-busca" role="status">
            {hay.termino ? (
              <>
                <b>No encontré ninguna.</b> Préndela y revisa que esté en la misma red.
              </>
            ) : (
              <span className="al-buscando">Buscando…</span>
            )}
          </p>
        )}
        {fase === 'lista' && nuevo && (
          <div key="nombre" className="al-nombre">
            <Nombre a={{ ...nuevo, nombre: lista.find((x) => x.id === nuevo.id)?.nombre ?? nuevo.nombre }} otros={lista.filter((x) => x.id !== nuevo.id).map((x) => x.nombre)} alPoner={(n) => despues(ponNombre(nuevo.id, n), () => setNoGuardo(false), () => setNoGuardo(true))} />
            <p>Tócalo para cambiarle el nombre.</p>
          </div>
        )}
        {fase === 'lista' && que === 'impresora' && (
          <p key="salio" className="al-busca" role="status">
            <b>{elegida?.nombre}</b> quedó en {suyo.nombre}.
          </p>
        )}
        {noGuardo && (
          <p key="mal" className="al-mal" role="alert">
            Este aparato no lo dejó guardar. Al cerrar la página se pierde.
          </p>
        )}
        {que && (
          <div key="pies" className="al-pies">
            <Cambia clave={fase === 'lista' ? 'listo' : `espera-${hay.termino && !hay.lista.length}`}>
              {fase === 'lista' ? (
                <Boton onClick={() => alListo(nuevo?.id ?? donde)}>Listo</Boton>
              ) : (
                <>
                  <Boton tono="fantasma" disabled={fase === 'conecta'} onClick={unica ? alCerrar : atras}>
                    Atrás
                  </Boton>
                  {hay.termino && !hay.lista.length && que !== 'aparato' && <Boton onClick={otraVez}>Buscar otra vez</Boton>}
                </>
              )}
            </Cambia>
          </div>
        )}
      </Continuo>
    </Hoja>
  )
}

/** En cuál aparato queda la impresora. Con uno solo no se pregunta. */
function Donde({ lista, donde, alCambiar }: { lista: readonly DeMuestra[]; donde: string; alCambiar: (id: string) => void }) {
  const a = lista.find((x) => x.id === donde)
  return (
    <div className="al-donde">
      <span>La va a usar</span>
      {lista.length > 1 ? (
        <Menu>
          <MenuBoton flecha aria-label={`La va a usar ${a?.nombre ?? 'ninguno'}. Cambiar`}>
            {a?.nombre ?? 'Elige'}
          </MenuBoton>
          <MenuLista align="end">
            <MenuGrupoRadio
              value={donde}
              onValueChange={(v) => {
                momento('opcion')
                alCambiar(String(v))
              }}
            >
              {lista.map((x) => (
                <MenuRadio key={x.id} value={x.id} closeOnSelect>
                  {x.nombre}
                </MenuRadio>
              ))}
            </MenuGrupoRadio>
          </MenuLista>
        </Menu>
      ) : (
        <b>{a?.nombre}</b>
      )}
    </div>
  )
}

// ─── El dibujo ──────────────────────────────────────────────────────────────

type EscenaProps = { que: Alta | null; fase: Fase; de: DeMuestra; codigo: string; ancho58?: 58 | 80; nombre: string | null; escoge: (q: Alta) => void }

function Escena({ que, fase, de, codigo, ancho58, nombre, escoge }: EscenaProps) {
  const { paleta } = usePrefs()
  const ancho = useMedia('(max-width: 699px)') ? ANCHO.chico : ANCHO.grande
  const tono = TONOS_MAQUETA[paleta ?? 'electrico']
  return (
    <div className="al-escena" data-que={que ?? undefined} data-fase={que ? fase : undefined} style={vars({ '--ancho': ancho, '--p': que ? LLEGA[fase] : 0, '--de': tono.zoclo, '--al': tono.letrero, '--manija': tono.silla })}>
      <div className="al-opciones" inert={que !== null}>
        {ALTAS.map((q) => (
          <button key={q} type="button" data-sonido="ninguno" onClick={() => escoge(q)}>
            {COMO_SE_LLAMA[q]}
          </button>
        ))}
      </div>
      <div className="al-cosas">
        <Codigo codigo={codigo} hay={que === 'aparato'} />
        <span className="al-origen" data-forma={FORMA[de.tipo]} data-hay={que && que !== 'aparato' ? '' : undefined} aria-hidden>
          <Equipo>
            <Cambia clave={de.id}>
              <b>{de.persona?.nombre ?? 'MorphiqPOS'}</b>
            </Cambia>
          </Equipo>
        </span>
        {ALTAS.map((q) => (
          <span key={q} className="al-cosa" data-cosa={q} data-es={que === q ? '' : undefined} data-forma={q === 'aparato' ? 'tableta' : q} aria-hidden>
            <span className="al-giro">
              <span className="al-material">
                {q === 'impresora' ? (
                  <Imprime ancho={ancho58} sale={que === q && fase === 'lista'} />
                ) : (
                  <Equipo>
                    <Cambia clave={que === q && fase === 'lista' ? 'si' : 'no'}>{que === q && fase === 'lista' && <b>{q === 'tarjeta' ? 'Lista' : nombre}</b>}</Cambia>
                  </Equipo>
                )}
              </span>
              <span className="al-vidrio">
                <i />
              </span>
            </span>
          </span>
        ))}
      </div>
      <Tubo ancho={ancho} hay={que !== null} id="al-liquido" />
    </div>
  )
}

/** El código en su placa blanca, de día y de noche: así lo lee cualquier cámara. */
function Codigo({ codigo, hay }: { codigo: string; hay: boolean }) {
  const [cuadros] = useState(() => encode(direccionDeAlta(location.origin, LLEVA_CODIGO ? codigo : undefined), { ecc: 'M', border: 0 }).data)
  const d = cuadros.flatMap((fila, y) => fila.map((lleno, x) => (lleno ? `M${x} ${y}h1v1h-1z` : ''))).join('')
  return (
    <span className="al-placa" data-hay={hay ? '' : undefined}>
      <svg viewBox={`0 0 ${cuadros.length} ${cuadros.length}`} role="img" aria-label="Código para entrar a MorphiqPOS desde el aparato nuevo" aria-hidden={!hay} shapeRendering="crispEdges">
        <path d={d} fill="#15141d" />
      </svg>
    </span>
  )
}
