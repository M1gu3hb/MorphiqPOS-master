import { Mail01Icon, PrinterIcon } from '@hugeicons/core-free-icons'
import { BotonEnvio } from './boton-envio'
import { Boton } from './controles'
import { cx } from './base'
import { Impresion } from './impresion'
import { impresoraSimulada, msDeImpresion, trabajoNuevo, useImpresora, usePapel } from './impresora'
import { partesDeTicket, renglonesDe, ticketDeMuestra } from './papeles'
import { PapelTicket } from './ticket'

// El recibo: el último ticket que salió, sobre la ranura de la impresora, con el borde perforado arriba y abajo. Es el
// papel de la marca (ui/ticket.tsx): logo, sucursal, mesa y orden, platillos en tres columnas, sumas, total y QR.
// «Imprimir» lo vuelve a imprimir de verdad (ui/impresion.tsx): se llevan el anterior y sale uno nuevo. «Enviar por
// correo» es un envío con ida y vuelta (ui/boton-envio.tsx): el botón dice cuándo llegó, o que no salió.
// El papel es opaco a propósito (un ticket no deja ver lo de atrás), así que se lee igual con cualquier transparencia.

const MUESTRA = ticketDeMuestra()

export function Recibo({ cargando, deshabilitado, className }: { cargando?: boolean; deshabilitado?: boolean; className?: string }) {
  const t = MUESTRA
  // El recibo de Componentes es una muestra: nunca sale en la impresora de la app.
  const impresora = useImpresora(impresoraSimulada)
  const ocupada = impresora.ocupada

  const ancho = usePapel()
  return (
    <div className={cx('s-recibo-caja', className)} data-papel={ancho} data-deshabilitado={deshabilitado ? '' : undefined}>
      <Impresion
        control={impresora}
        reposo="ticket"
        etiqueta={`Recibo ${t.folio}`}
        papel={
          cargando ? (
            <div role="status" data-cargando aria-busy>
              <span className="sr-only">Cargando el recibo…</span>
              <span aria-hidden className="a-hueso mx-auto block aspect-[3/2] w-3/4 rounded-2xl" />
              {[36, 62, 52].map((w, j) => (
                <span key={j} aria-hidden className="a-hueso mx-auto mt-2 block h-3 rounded-full" style={{ width: `${w}%` }} />
              ))}
              {[88, 70, 80, 62, 74].map((w, j) => (
                <span key={j} aria-hidden className={cx('a-hueso block h-3 rounded-full', j === 0 ? 'mt-9' : 'mt-3')} style={{ width: `${w}%` }} />
              ))}
              <span aria-hidden className="a-hueso mt-9 block h-7 w-full rounded-full" />
              <span aria-hidden className="a-hueso mx-auto mt-9 block aspect-square w-[37%] rounded-lg" />
            </div>
          ) : (
            <PapelTicket t={t} />
          )
        }
      />
      <div className="s-recibo-acciones">
        <Boton
          tono="primario"
          talla="chico"
          antes={PrinterIcon}
          disabled={cargando || deshabilitado || ocupada}
          aria-busy={ocupada || undefined}
          onClick={() => impresora.imprimir(trabajoNuevo(msDeImpresion(renglonesDe(partesDeTicket(t)))))}
        >
          {impresora.fase === 'impreso' && impresora.vistaLista ? 'Reimprimir' : 'Imprimir'}
        </Boton>
        <BotonEnvio tono="secundario" talla="chico" icono={Mail01Icon} clase="recibo" que={`el recibo ${t.folio}`} disabled={cargando || deshabilitado}>
          Enviar por correo
        </BotonEnvio>
      </div>
    </div>
  )
}
