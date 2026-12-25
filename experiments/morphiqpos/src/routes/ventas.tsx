import { ArrowLeft01Icon, Cancel01Icon, PrinterIcon, Search01Icon, WhatsappIcon } from '@hugeicons/core-free-icons'
import { useDeferredValue, useEffect, useMemo, useState } from 'react'

import { METODOS } from '~/data/caja'
import { mxn } from '~/data/restaurante'
import { buscarVentas, type EstadoDeVenta, type Venta } from '~/data/tickets'
import { compartir, sePuedeCompartir, textoDeTicket, ticketParaCompartir } from '~/site/compartir'
import { MOTOR } from '~/site/datos/encendido'
import { terminalRegresada } from '~/site/sesion'
import { cobrarla, tomarLlegada, useVentas } from '~/site/tickets'
import { momento } from '~/momentos'
import { Ico, useMedia } from '~/ui/base'
import { HojaTickets } from '~/ui/caja'
import { Boton, BotonLiquido, Segmentado } from '~/ui/controles'
import { Hoja as Impresa } from '~/ui/escpos'
import { FALLOS } from '~/ui/impresion'
import { msDeImpresion, trabajoNuevo, useImpresora } from '~/ui/impresora'
import { partesDeTicket, renglonesDe } from '~/ui/papeles'
import { Suelta } from '~/ui/tarjeta'

import { PapelDeDevolucion } from './piezas/tickets-devolver'
import { lugarDeVenta, papelDe, useAbierta, useDevolver, useNuevas, type Hecho } from './piezas/tickets-estado'
import { CorregirPago } from './piezas/tickets-pago'
import { TicketDeVenta } from './piezas/tickets-papel'
import { Relevo } from './piezas/tickets-relevo'
import { Tira } from './piezas/tickets-tira'

// Ventas (P15): encontrar una venta y corregirla. A la izquierda, el día en una tira; la que se toca se vuelve papel y ese papel
// llega hasta su ticket de verdad, que siempre es la misma hoja. Ahí mismo se reimprime, se manda, se corrige cómo se pagó o se devuelve, renglón por renglón.

type Filtro = 'todas' | 'abiertas' | 'devueltas' | 'canceladas'
const DE: Record<Filtro, readonly EstadoDeVenta[]> = { todas: ['cobrada', 'parte', 'devuelta', 'cancelada'], abiertas: ['abierta'], devueltas: ['parte', 'devuelta'], canceladas: ['cancelada'] }
const NOMBRE: Record<Filtro, string> = { todas: 'Todas', abiertas: 'Abiertas', devueltas: 'Devueltas', canceladas: 'Canceladas' }
const DE_UNA = 40

export default function Ventas() {
  const ventas = useVentas()
  const telefono = useMedia('(max-width: 699.98px)')
  const [busca, setBusca] = useState('')
  const [llega] = useState(tomarLlegada)
  const [filtro, setFiltro] = useState<Filtro>(llega.filtro ?? 'todas')
  const [caben, setCaben] = useState(DE_UNA)
  const [id, abrir] = useAbierta(telefono, llega.venta)
  const texto = useDeferredValue(busca.trim())
  const esNueva = useNuevas(ventas)
  useEffect(() => setCaben(DE_UNA), [texto, filtro])

  // Buscando se busca en todas, también en las abiertas: quien escribe «mesa 7» no sabe si ya se cobró.
  const halladas = useMemo(() => {
    const suyas = ventas.filter((v) => DE[filtro].includes(v.estado) || (texto && filtro === 'todas'))
    return texto ? buscarVentas(suyas, texto) : suyas.map((venta) => ({ venta, por: [] }))
  }, [ventas, texto, filtro])
  const cuantas = (f: Filtro) => ventas.filter((v) => DE[f].includes(v.estado)).length
  const elegida = ventas.find((v) => v.id === id) ?? (telefono ? undefined : halladas[0]?.venta)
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
  const enTodas = texto && filtro !== 'todas' && !halladas.length ? buscarVentas(ventas, texto).length : 0
  const vacia = texto ? (
    <>
      <strong>Nada con «{texto}»</strong>
      <Boton tono="secundario" talla="chico" onClick={() => (enTodas ? setFiltro('todas') : setBusca(''))}>
        {enTodas ? `Hay ${enTodas} en Todas` : 'Borrar lo escrito'}
      </Boton>
    </>
  ) : (
    <strong>{MOTOR ? 'Las ventas todavía no llegan del servidor' : filtro === 'todas' ? 'Lo que se cobre sale aquí' : `Ninguna ${NOMBRE[filtro].toLowerCase().slice(0, -1)}`}</strong>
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
          <Segmentado etiqueta="Cuáles" talla="md" valor={filtro} alCambiar={setFiltro} opciones={(Object.keys(NOMBRE) as Filtro[]).map((value) => ({ value, label: value === 'todas' || telefono ? NOMBRE[value] : `${NOMBRE[value]} ${cuantas(value)}` }))} />
        </div>
        <Tira halladas={halladas} todas={ventas} busca={texto} buscando={Boolean(texto) || filtro !== 'todas'} elegida={elegida?.id} esNueva={esNueva} alElegir={elegir} caben={caben} alPedirMas={() => setCaben((n) => n + DE_UNA)} vacia={vacia} />
      </Suelta>
      {elegida && <LaVenta v={elegida} lugar={ventas.indexOf(elegida)} alVolver={() => abrir(null)} />}
    </div>
  )
}

function LaVenta({ v, lugar, alVolver }: { v: Venta; lugar: number; alVolver: () => void }) {
  const nada = { id: v.id, devuelve: false, hecho: null as Hecho | null }
  const [va, setVa] = useState(nada)
  // Con otra venta, lo que iba a medias se queda sin hacer.
  if (va.id !== v.id) setVa(nada)
  const termina = (hecho: Hecho) => {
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
  return (
    <Suelta i={1} className="ve-derecha">
      <Boton tono="secundario" talla="chico" antes={ArrowLeft01Icon} className="ve-volver" onClick={alVolver}>
        Ventas
      </Boton>
      <TicketDeVenta v={v} lugar={lugar} devolviendo={va.devuelve ? { ...d, mover } : undefined} />
      <Relevo clave={va.devuelve ? 'devolver' : v.estado === 'abierta' || v.estado === 'cancelada' ? v.estado : 'cobrada'}>
        {va.devuelve ? <PapelDeDevolucion v={v} d={{ ...d, mover }} alSalir={() => setVa(nada)} /> : <AlLado key={v.id} v={v} hecho={va.hecho} alHacer={termina} alDeshacer={() => setVa(nada)} alDevolver={devolver} />}
      </Relevo>
    </Suelta>
  )
}

/** Lo que se puede hacer con ella, y lo que le ha pasado. */
function AlLado({ v, hecho, alHacer, alDeshacer, alDevolver }: { v: Venta; hecho: Hecho | null; alHacer: (h: Hecho) => void; alDeshacer: () => void; alDevolver: () => void }) {
  const impresora = useImpresora()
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
    <div className="ve-lado">
      {abierta ? (
        <>
          <BotonLiquido onClick={() => cobrarla(v)}>Cobrar {lugarDeVenta(v)}</BotonLiquido>
          {v.pagos.length > 0 && (
            <Boton tono="secundario" onClick={() => setPagos(true)}>
              Lo que ya pagó
            </Boton>
          )}
          <HojaTickets abierta={pagos && v.pagos.length > 0} mesa={v.mesa} alCerrar={() => setPagos(false)} />
        </>
      ) : v.estado === 'cancelada' ? (
        <p className="ve-dice">Se canceló sin cobrar. {v.motivo}.</p>
      ) : (
        <>
          <Boton antes={PrinterIcon} cargando={trabaja} onClick={imprimir}>
            {impresora.fallo ? 'Imprimir otra vez' : impresora.fase === 'impreso' ? 'Impreso' : 'Reimprimir'}
          </Boton>
          {impresora.fallo && (
            <p className="ve-no" role="status">
              {FALLOS[impresora.fallo].titulo}. {FALLOS[impresora.fallo].detalle}
            </p>
          )}
          <PorWhatsapp v={v} />
          <CorregirPago v={v} alTerminar={alHacer} />
          {v.estado !== 'devuelta' && (
            <Boton tono="secundario" onClick={alDevolver}>
              Devolver
            </Boton>
          )}
        </>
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
      <Historia v={v} />
    </div>
  )
}

/** El teléfono abre su hoja de compartir con el ticket dibujado; la computadora, WhatsApp con el ticket escrito. Manda la persona. */
function PorWhatsapp({ v }: { v: Venta }) {
  const t = papelDe(v)
  if (sePuedeCompartir())
    return (
      <Boton tono="secundario" antes={WhatsappIcon} onClick={() => void ticketParaCompartir(t).then(compartir)}>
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

/** Lo que le ha pasado, con quién y a qué hora. Lo de la terminal se queda pendiente hasta que alguien dice que ya. */
function Historia({ v }: { v: Venta }) {
  if (!v.folio) return null
  return (
    <ol className="ve-historia">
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
