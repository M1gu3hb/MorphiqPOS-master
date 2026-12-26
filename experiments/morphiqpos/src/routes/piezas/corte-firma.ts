import { useEffect, useRef, useState } from 'react'

import { cajasDelNegocio } from '~/site/cajas'
import { delMotor } from '~/site/datos/caja-del-motor'
import { corteVivo, sigueAbierta, useCorteVivo } from '~/site/datos/corte-vivo'
import { traducirCierre } from '~/site/datos/traducir-corte'
import { conGerencia } from '~/site/gerencia'
import { esDeGesto, gestos, type Turno } from '~/site/sesion'
import { avisar } from '~/ui/aviso'

// FIRMAR EL CORTE CON EL MOTOR. Mientras se firma, la pantalla se queda en el turno que se está cerrando, con las cifras que se
// aprobaron; lo que se enseña después es lo que quedó escrito en el servidor. Si no se sabe si pasó, no se ofrece firmar otra vez:
// primero se pregunta (site/datos/intentos.ts).

/** Lo que se escogió antes de firmar: es de este momento, no del corte. */
export type AlCerrar = Readonly<{ imprimir: boolean; cajon: boolean; desde?: { x: number; y: number } }>
const DESPUES: AlCerrar = { imprimir: false, cajon: false }
type Firma = Readonly<{ turno: Turno; va: boolean; escogido: AlCerrar }>

function useFirmaDelMotor() {
  const { cerrada } = useCorteVivo()
  const [firma, setFirma] = useState<Firma | null>(null)
  // Al irse, ese corte ya no está a la vista: volver a Corte es ver la caja como está.
  useEffect(() => () => void delMotor?.soltarCerrada(), [])
  const suyo = cerrada && !firma?.va ? traducirCierre(cerrada) : null
  // Uno firmado antes de recargar no se imprime ni abre el cajón solo.
  const mio = suyo && firma?.turno.folio === suyo.turno ? firma.escogido : DESPUES
  return {
    /** El turno que se firma o se firmó: sigue a la vista aunque su caja ya no esté abierta. */
    turno: firma && (firma.va || suyo?.turno === firma.turno.folio) ? firma.turno : null,
    cierre: suyo && { ...suyo, ...mio, enviar: false },
    /** Las manda: `true` si quedó firmado. `false`: el turno sigue abierto, o no se sabe, y ya se dijo. */
    async firmar(turno: Turno, escogido: AlCerrar, caja: string, hacer: () => unknown): Promise<boolean> {
      setFirma({ turno, va: true, escogido })
      const quedo = () => corteVivo().cerrada?.cajaId === turno.folio
      try {
        if (await conGerencia({ que: 'Cerrar el turno', detalle: caja }, true, hacer)) {
          if (!sigueAbierta(turno.folio)) return true
          avisar({ titulo: 'El turno sigue abierto', detalle: `${caja} ya se había firmado y alguien la volvió a abrir. Revisa el corte y fírmalo otra vez.`, tono: 'alerta' })
        }
      } catch (e) {
        if (!esDeGesto(e)) throw e
        // Se había firmado con otro intento: es ése el que quedó.
        if (quedo()) return true
        gestos.olvidarElNo('cerrarTurno', turno.folio)
        avisar({ titulo: e.titulo, detalle: e.detalle, tono: 'alerta' })
      }
      setFirma({ turno, va: false, escogido })
      return false
    },
    /** Acabó la escena: ahora sí, cómo quedó. */
    termino(desde?: AlCerrar['desde']) {
      setFirma((f) => f && { ...f, va: false, escogido: { ...f.escogido, desde } })
      if (!corteVivo().cerrada) avisar({ titulo: 'El turno se cerró', detalle: 'Su corte quedó guardado, pero no llegó para enseñarlo.', tono: 'alerta' })
    },
    olvidar: () => setFirma(null),
  }
}

/** `null` en la demostración: ahí el turno se cierra en el acto (routes/corte.tsx). */
export const useFirma: () => ReturnType<typeof useFirmaDelMotor> | null = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? useFirmaDelMotor : () => null
export type LaFirma = NonNullable<ReturnType<typeof useFirma>>

/** La caja de ese corte, por su nombre: la que se cerró puede no ser la que quedó debajo de la pantalla. */
export const cajaDeEseCorte = (nombre: string) => cajasDelNegocio().cajas.find((c) => c.nombre === nombre)?.id ?? null

/** Lo de antes, mientras dure: lo que se aprobó no cambia a media firma. */
export function useCongelado<T>(vivo: T) {
  const fijo = useRef<{ de: T } | null>(null)
  return {
    valor: fijo.current ? fijo.current.de : vivo,
    congelar: () => void (fijo.current = { de: vivo }),
    soltar: () => void (fijo.current = null),
  }
}
