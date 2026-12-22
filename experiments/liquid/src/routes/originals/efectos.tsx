import { Agregar } from '@/originals/efectos/agregar'
import { Bloquear } from '@/originals/efectos/bloquear'
import { Cancelar } from '@/originals/efectos/cancelar'
import { Celebrar } from '@/originals/efectos/celebrar'
import { Cierre } from '@/originals/efectos/cierre'
import { Cobrar } from '@/originals/efectos/cobrar'
import { Escanear } from '@/originals/efectos/escanear'
import { Indice, Lectura, ModoPill } from '@/originals/efectos/indice'
import { Negar } from '@/originals/efectos/negar'
import { Notificar } from '@/originals/efectos/notificar'
import { Rechazar } from '@/originals/efectos/rechazar'
import { Recibir } from '@/originals/efectos/recibir'
import { Revisar } from '@/originals/efectos/revisar'
import { Tonos } from '@/originals/efectos/tonos'
import { Turno } from '@/originals/efectos/turno'
import { deny, fly, pulse, scan, sink, turn, warmFly } from '@/originals/fx'
import { OriginalHead } from '@/originals/parts'
import { Page } from '@/site/layout'
import type { RouteProps } from '@/site/routes'

// /liquid/efectos · Efectos de pantalla: la galería de las reacciones de pantalla completa de Morphiq.
// Cada sección es un efecto con su verbo, el momento del negocio al que sirve, un mini caso real con
// su disparador, «Repetir» y el código; al final, los seis tonos y cuándo no usarlos. Las piezas viven
// en src/originals/efectos/.

// Sólo para QA (?fxdebug): las funciones a mano desde la consola.
if (typeof window !== 'undefined' && location.search.includes('fxdebug')) Object.assign(window, { __fx: { turn, pulse, deny, fly, scan, sink, warmFly } })

export default function Efectos(_: RouteProps) {
  return (
    <Page className="flex flex-col gap-14 sm:gap-16">
      <div className="flex flex-col gap-12">
        <OriginalHead
          section="Efectos de pantalla"
          short="Efectos"
          title="La pantalla entera responde a lo que importa"
          lead="Doce reacciones hechas sobre el motor de Liquid Glass UI para los POS, CRM y apps de Morphiq. Cada una corresponde a un momento del negocio con peso —un cobro aprobado, un PIN incorrecto, el turno de noche—, nunca a cada clic."
        >
          <ModoPill />
          <span className="text-caption text-faint">Toca el disparador de cada caso o «Repetir». Con movimiento reducido, el resultado ocurre igual.</span>
        </OriginalHead>
        <Lectura />
        <Indice />
      </div>
      <div className="flex flex-col">
        <Cobrar />
        <Rechazar />
        <Negar />
        <Recibir />
        <Agregar />
        <Cancelar />
        <Escanear />
        <Notificar />
        <Celebrar />
        <Turno />
        <Bloquear />
        <Revisar />
      </div>
      <Tonos />
      <Cierre />
    </Page>
  )
}
