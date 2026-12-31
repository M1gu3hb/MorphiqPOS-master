import { ArrowLeft01Icon, Cancel01Icon, PrinterIcon, Search01Icon, WhatsappIcon } from '@hugeicons/core-free-icons'
import { useDeferredValue, useState } from 'react'

import { METODOS } from '~/data/caja'
import { mxn } from '~/data/restaurante'
import type { Venta } from '~/data/tickets'
import { compartir, sePuedeCompartir, textoDeTicket, ticketParaCompartir } from '~/site/compartir'
import { MOTOR } from '~/site/datos/encendido'
import { terminalRegresada } from '~/site/sesion'
import { cobrarla, tomarLlegada } from '~/site/tickets'
import { momento } from '~/momentos'
import { Ico, useMedia } from '~/ui/base'
import { HojaTickets } from '~/ui/caja'
import { EnDuda } from '~/ui/en-duda'
import { Boton, BotonLiquido, Segmentado } from '~/ui/controles'
import { Hoja as Impresa } from '~/ui/escpos'
import { FALLOS } from '~/ui/impresion'
import { msDeImpresion, trabajoNuevo, useImpresora } from '~/ui/impresora'
import { partesDeTicket, renglonesDe } from '~/ui/papeles'
import { Suelta } from '~/ui/tarjeta'

import { PapelDeDevolucion } from './piezas/tickets-devolver'
import { lugarDeVenta, papelDe, useAbierta, useDevolver, type Hecho } from './piezas/tickets-estado'
import { useLista, useTicket, useVer, type ElTicket, type Filtro } from './piezas/tickets-lista'
import { CorregirPago } from './piezas/tickets-pago'
import { DevolverAMano } from './piezas/tickets-a-mano'
import { LoQueYaPago } from './piezas/tickets-abierta'
import { TicketDeVenta } from './piezas/tickets-papel'
import { Relevo } from './piezas/tickets-relevo'
import { Tira } from './piezas/tickets-tira'

// Ventas (P15): encontrar una venta y corregirla. A la izquierda, el día en una tira; la que se toca se vuelve papel y ese papel
// llega hasta su ticket de verdad, que siempre es la misma hoja. Ahí mismo se reimprime, se manda, se corrige cómo se pagó o se devuelve, renglón por renglón.

const NOMBRE: Record<Filtro, string> = { todas: 'Todas', abiertas: 'Abiertas', devueltas: 'Devueltas', canceladas: 'Canceladas' }

export default function Ventas() {
  const telefono = useMedia('(max-width: 699.98px)')
  const [busca, setBusca] = useState('')
  const [llega] = useState(tomarLlegada)
  const [filtro, setFiltro] = useState<Filtro>(llega.filtro ?? 'todas')
  const [id, abrir] = useAbierta(telefono, llega.venta)
  const texto = useDeferredValue(busca.trim())
  const lista = useLista(texto, filtro)
  const { halladas, enTodas, espera } = lista
  const primera = halladas[0]?.venta
  const elegida = lista.una(id) ?? (telefono || lista.vieneEnCamino(id) || !primera ? undefined : (lista.una(primera.id) ?? primera))
  useVer(elegida?.id ?? id)
  const elegir = (v: Venta) => {
    if (v.id === elegida?.id && !telefono) return
    momento('opcion')
    abrir(v.id)
  }
  // Las flechas pasan de una venta a otra sin soltar el teclado.
  const flechas = (e: React.KeyboardEvent) => {
    const paso = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
    if (!paso || telefono) return
    const i = halladas.findIndex((h) => h.venta.id === elegida?.id) + paso
    if (!halladas[i]) return
    e.preventDefault()
    elegir(halladas[i]!.venta)
    document.querySelector(`[data-venta="${CSS.escape(halladas[i]!.venta.id)}"]`)?.scrollIntoView({ block: 'nearest' })
  }
  const vacia = espera ? (
    <>
      <strong>{espera.dice}</strong>
      {espera.reintentar && (
        <Boton tono="secundario" talla="chico" onClick={espera.reintentar}>
          Reintentar
        </Boton>
      )}
    </>
  ) : texto ? (
    <>
      <strong>Nada con «{texto}»</strong>
      <Boton tono="secundario" talla="chico" onClick={() => (enTodas ? setFiltro('todas') : setBusca(''))}>
        {enTodas ? `Hay ${enTodas} en Todas` : 'Borrar lo escrito'}
      </Boton>
    </>
  ) : (
    <strong>{filtro === 'todas' ? 'Lo que se cobre sale aquí' : `Ninguna ${NOMBRE[filtro].toLowerCase().slice(0, -1)}`}</strong>
  )

  return (
    <div className="ac ve" data-ver={telefono && elegida && id ? 'ticket' : 'tira'} onKeyDown={flechas}>
      <Suelta className="ve-izquierda">
        <h1>Ventas</h1>
        <label className="ve-busca a-hundido">
          <Ico icon={Search01Icon} size={22} />
          <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Folio, mesa, monto, persona…" aria-label="Buscar una venta por folio, mesa, monto, persona, platillo o forma de pago" autoComplete="off" enterKeyHint="search" />
          {busca && (
            <button type="button" aria-label="Borrar lo escrito" onClick={() => setBusca('')}>
              <Ico icon={Cancel01Icon} size={18} />
            </button>
          )}
        </label>
        <div className="ve-filtros">
          <Segmentado etiqueta="Cuáles" talla="md" valor={filtro} alCambiar={setFiltro} opciones={(Object.keys(NOMBRE) as Filtro[]).map((value) => ({ value, label: value === 'todas' || telefono ? NOMBRE[value] : `${NOMBRE[value]} ${lista.cuantas(value)}` }))} />
        </div>
        <Tira lista={lista} busca={texto} buscando={Boolean(texto) || filtro !== 'todas'} elegida={elegida?.id} alElegir={elegir} vacia={vacia} />
      </Suelta>
      {elegida && <LaVenta v={elegida} alVolver={() => abrir(null)} />}
    </div>
  )
}

function LaVenta({ v, alVolver }: { v: Venta; alVolver: () => void }) {
  const nada = { id: v.id, devuelve: false, hecho: null as Hecho | null }
  const [va, setVa] = useState(nada)
  // Con otra venta, lo que iba a medias se queda sin hacer.
  if (va.id !== v.id) setVa(nada)
  const termina = (hecho: Hecho | null) => {
    momento('movimiento')
    setVa({ ...nada, hecho })
  }
  const d = useDevolver(v, termina)
  const mover: typeof d.mover = (id, n) => {
    momento(n > 0 ? 'quitar' : 'agregar')
    d.mover(id, n)
  }
  const devolver = () => {
    d.vaciar()
    setVa({ ...nada, devuelve: true })
  }
  /** Los dos «Devolver»: el de al lado del ticket y el del papel. Uno todavía se está yendo cuando el otro ya llegó. */
  const [enTicket, setEnTicket] = useState<HTMLButtonElement | null>(null)
  const [enPapel, setEnPapel] = useState<HTMLButtonElement | null>(null)
  const suelta = (
    <Suelta i={1} className="ve-derecha">
      <Boton tono="secundario" talla="chico" antes={ArrowLeft01Icon} className="ve-volver" onClick={alVolver}>
        Ventas
      </Boton>
      <TicketDeVenta v={v} devolviendo={va.devuelve ? { ...d, mover } : undefined} />
      <Relevo clave={va.devuelve ? 'devolver' : v.estado === 'abierta' || v.estado === 'cancelada' ? v.estado : 'cobrada'}>
        {va.devuelve ? <PapelDeDevolucion v={v} d={{ ...d, mover }} alSalir={() => setVa(nada)} alVerBoton={setEnPapel} /> : (
          <div className="ve-lado">
            <AlLado key={v.id} v={v} hecho={va.hecho} alHacer={termina} alDeshacer={() => setVa(nada)} alDevolver={devolver} alVerBoton={setEnTicket} />
            {!MOTOR && <Historia key={`historia ${v.id}`} v={v} />}
          </div>
        )}
      </Relevo>
    </Suelta>
  )
  if (typeof __MOTOR__ === 'undefined' || !__MOTOR__) return suelta
  return (
    <>
      {suelta}
      <DevolverAMano boton={va.devuelve ? enPapel : enTicket} d={va.devuelve ? d : undefined} alDevolver={devolver} />
    </>
  )
}

/** Lo que se puede hacer con ella, y lo que le ha pasado. */
function AlLado({ v, hecho: acaba, alHacer, alDeshacer, alDevolver, alVerBoton }: { v: Venta; hecho: Hecho | null; alHacer: (h: Hecho | null) => void; alDeshacer: () => void; alDevolver: () => void; alVerBoton: (boton: HTMLButtonElement | null) => void }) {
  const impresora = useImpresora()
  const t = useTicket(v)
  const hecho = acaba ?? t.hecho
  const abierta = v.estado === 'abierta'
  const imprimir = () => {
    if (impresora.fallo) return impresora.reintentar()
    const partes = partesDeTicket(papelDe(v), { copia: true })
    impresora.imprimir(trabajoNuevo(msDeImpresion(renglonesDe(partes)), { papel: (o) => new Impresa(partes, o) }))
  }
  /** Una parte ya pagada de una cuenta que sigue abierta: se cancela con su motivo, y se vuelve a deber. */
  const [pagos, setPagos] = useState(false)
  const trabaja = impresora.fase === 'enviando' || impresora.fase === 'imprimiendo'
  return (
    <>
      {abierta ? (
        <>
          <BotonLiquido onClick={() => cobrarla(v)}>Cobrar {lugarDeVenta(v)}</BotonLiquido>
          {!MOTOR && v.pagos.length > 0 && (
            <Boton tono="secundario" onClick={() => setPagos(true)}>
              Lo que ya pagó
            </Boton>
          )}
          {!MOTOR && <HojaTickets abierta={pagos && v.pagos.length > 0} mesa={v.mesa} alCerrar={() => setPagos(false)} />}
          {typeof __MOTOR__ !== 'undefined' && __MOTOR__ && <LoQueYaPago v={v} />}
        </>
      ) : v.estado === 'cancelada' ? (
        <p className="ve-dice">Se canceló sin cobrar.{v.motivo && ` ${v.motivo}.`}</p>
      ) : (
        <>
          <Boton antes={PrinterIcon} cargando={trabaja} disabled={!t.llego} onClick={imprimir}>
            {impresora.fallo ? 'Imprimir otra vez' : impresora.fase === 'impreso' ? 'Impreso' : 'Reimprimir'}
          </Boton>
          {impresora.fallo && (
            <p className="ve-no" role="status">
              {FALLOS[impresora.fallo].titulo}. {FALLOS[impresora.fallo].detalle}
            </p>
          )}
          <PorWhatsapp v={v} listo={t.llego} />
          <CorregirPago v={v} alTerminar={alHacer} />
          {typeof t.seDevuelve === 'string' && <p className="ve-dice">{t.seDevuelve}</p>}
          {t.seDevuelve === true && (
            <Boton ref={alVerBoton} tono="secundario" disabled={!t.llego} onClick={alDevolver}>
              Devolver
            </Boton>
          )}
        </>
      )}
      {t.porque !== undefined && (
        <div className="ve-no" role="status">
          <p>{t.porque}</p>
          <Boton tono="secundario" talla="chico" onClick={t.reintentar}>
            {t.boton ?? 'Reintentar'}
          </Boton>
        </div>
      )}
      {t.dudas.map((d) =>
        d.gesto?.fase === 'no' ? (
          <p key={d.que} className="ve-no" role="status">
            {d.gesto.porque}
          </p>
        ) : (
          <EnDuda key={d.que} {...d} className="" />
        ),
      )}
      {hecho && (
        <div className="a-cristal ve-hecho" role="status">
          <p>{hecho.que}</p>
          <Boton
            tono="secundario"
            talla="chico"
            onClick={() => {
              momento('deshacer')
              hecho.deshacer()
              alDeshacer()
            }}
          >
            Deshacer
          </Boton>
        </div>
      )}
      {MOTOR && <Pasos {...t} />}
    </>
  )
}

/** El teléfono abre su hoja de compartir con el ticket dibujado; la computadora, WhatsApp con el ticket escrito. Manda la persona. */
function PorWhatsapp({ v, listo }: { v: Venta; listo: boolean }) {
  const t = papelDe(v)
  if (!listo || sePuedeCompartir())
    return (
      <Boton tono="secundario" antes={WhatsappIcon} disabled={!listo} onClick={() => void ticketParaCompartir(t).then(compartir)}>
        Mandar por WhatsApp
      </Boton>
    )
  return (
    <a className="a-boton group" data-tono="secundario" href={`https://wa.me/?text=${encodeURIComponent(textoDeTicket(t))}`} target="_blank" rel="noopener noreferrer">
      <span className="a-boton-contenido">
        <Ico icon={WhatsappIcon} />
        Mandar por WhatsApp
      </span>
    </a>
  )
}

/** Lo que le ha pasado, como lo cuenta el servidor. */
function Pasos({ pasos, regresada }: ElTicket) {
  if (!pasos.length) return null
  return (
    <ol className="ve-historia a-cambia">
      {pasos.map(({ id, hora, dice, falta }) => (
        <li key={id}>
          <time>{hora}</time>
          <span>
            {dice}
            {falta && (
              <em>
                Falta regresarlo en la terminal o en el banco.
                <Boton tono="secundario" talla="chico" onClick={() => regresada(falta)}>
                  Ya se regresó
                </Boton>
              </em>
            )}
          </span>
        </li>
      ))}
    </ol>
  )
}

/** Lo que le ha pasado, con quién y a qué hora. Lo de la terminal se queda pendiente hasta que alguien dice que ya. */
function Historia({ v }: { v: Venta }) {
  if (!v.folio) return null
  return (
    <ol className="ve-historia a-cambia">
      <li>
        <time>{v.hora}</time>
        <span>{v.cobro ? `${v.cobro} la cobró` : 'Se cobró'}</span>
      </li>
      {v.estado === 'devuelta' && !v.devoluciones.length && (
        <li>
          <span>Se canceló. {v.motivo}.</span>
        </li>
      )}
      {v.devoluciones.map((d) => {
        const fuera = d.por.filter((p) => p.metodo !== 'efectivo')
        return (
          <li key={d.id}>
            <time>{d.hora}</time>
            <span>
              {d.quien} devolvió {mxn(d.consumo + d.propina)}. {d.motivo}.{d.autorizo !== d.quien && ` Autorizó ${d.autorizo}.`}
              {fuera.length > 0 && !d.hecha && (
                <em>
                  {mxn(fuera.reduce((t, p) => t + p.monto, 0))} por regresar con {fuera.map((p) => METODOS[p.metodo].nombre.toLowerCase()).join(' y ')}.
                  <Boton tono="secundario" talla="chico" onClick={() => terminalRegresada(d.id)}>
                    Ya se regresó
                  </Boton>
                </em>
              )}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
