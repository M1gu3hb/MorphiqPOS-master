import type { PorReiniciar } from '@morphiqpos/contracts'
import { useEffect, useRef, useState } from 'react'

import { pesos } from '~/data/cuenta-de-cien'
import { pedirAutorizacion } from '~/ui/autorizar'
import { avisar } from '~/ui/aviso'
import { Boton, Segmentado } from '~/ui/controles'
import { FilaInterruptor } from '~/ui/entradas'

import { cambiarRitmo, porReiniciar, reiniciarVentas, traerLaDemostracion } from '../datos/demostracion-viva'
import { useDemostracion } from '../datos/lado'
import { LA_CAMBIAN, useSoloLaVe } from '../datos/puestos'
import { useModoAutomatico } from '../modo-automatico'
import { setPersonal, usePrefs, type RitmoCocina, type SimCocina } from '../prefs'
import { Campo, Opciones, Seccion } from './piezas'

// CON EL MOTOR ENCENDIDO: «Modo automático», que sólo sale en los negocios de demostración, y lo que queda para ensayar de «Cocina, terminal y
// red». Sin motor son las secciones de siempre (secciones.tsx).

const RITMOS: { value: RitmoCocina; label: string }[] = [
  { value: 'demo', label: 'Demostración' },
  { value: 'real', label: 'Real' },
]
const SEGUN_EL_RITMO: Readonly<Record<RitmoCocina, string>> = {
  demo: 'Cada mesa pide, come y paga en unos minutos.',
  real: 'Lo que tarda un restaurante: una mesa se queda alrededor de una hora.',
}

function ModoAutomatico() {
  const { prendido, cambiando, nota, cambiar } = useModoAutomatico()
  const { como } = useDemostracion()
  const soloVe = useSoloLaVe()
  const [guardando, setGuardando] = useState(false)
  useEffect(() => void traerLaDemostracion(), [])
  const ritmo = async (v: RitmoCocina) => {
    setGuardando(true)
    const r = await cambiarRitmo(v)
    setGuardando(false)
    if (!r.ok) avisar({ titulo: 'El ritmo no cambió', detalle: r.porque, tono: 'alerta' })
  }
  return (
    <Seccion
      id="automatico"
      titulo="Modo automático"
      nota="Prendido, entran mesas, comandas y cobros solos, y se suman en Ventas, Corte y Registros. Apagado, sólo cuenta lo que haces tú. Son dos negocios iguales: lo vendido en uno no se mezcla con lo del otro."
    >
      <FilaInterruptor titulo="Prendido" nota={nota} activo={prendido} disabled={cambiando} alCambiar={cambiar} />
      <Campo nombre="Ritmo" nota={soloVe ? `Lo cambia ${LA_CAMBIAN}.` : como ? SEGUN_EL_RITMO[como.ritmo] : undefined}>
        <Segmentado etiqueta="Ritmo del modo automático" opciones={RITMOS} valor={como?.ritmo ?? 'demo'} alCambiar={(v) => void ritmo(v)} deshabilitado={soloVe || guardando || !como} talla="md" />
      </Campo>
      <ReiniciarVentas prendido={prendido} soloVe={soloVe} />
    </Seccion>
  )
}

const cuantos = (n: number, uno: string, varios: string) => `${n.toLocaleString('es-MX')} ${n === 1 ? uno : varios}`
const enLista = (son: readonly string[]) => (son.length < 2 ? son.join('') : `${son.slice(0, -1).join(', ')} y ${son.at(-1)}`)

/** Lo que se va, y lo que se queda. */
export function loQueSeBorra({ ventas, dineroCentavos, abiertas, cortes }: PorReiniciar): string {
  if (!ventas && !abiertas && !cortes) return 'No hay ventas que borrar: ya está en ceros.'
  const son = [
    ...(ventas ? [`${cuantos(ventas, 'venta', 'ventas')} por ${pesos(dineroCentavos)}`] : []),
    ...(abiertas ? [cuantos(abiertas, 'cuenta abierta', 'cuentas abiertas')] : []),
    ...(cortes ? [cuantos(cortes, 'corte', 'cortes')] : []),
  ]
  return `${ventas + abiertas + cortes === 1 ? 'Se borra' : 'Se borran'} ${enLista(son)}. No se puede deshacer.`
}
export const loQueSeQueda = ({ seQueda: { carta, mesas, equipo } }: PorReiniciar) =>
  `Se quedan la carta (${cuantos(carta, 'platillo', 'platillos')}), ${cuantos(mesas, 'mesa', 'mesas')}, ${cuantos(equipo, 'persona', 'personas')} del equipo, la configuración y la apariencia.`

type Paso = Readonly<{ en: 'nada' | 'contando' } | { en: 'pregunta' | 'borrando'; cuenta: PorReiniciar } | { en: 'fallo'; porque: string }>

function ReiniciarVentas({ prendido, soloVe }: { prendido: boolean; soloVe: boolean }) {
  const [paso, setPaso] = useState<Paso>({ en: 'nada' })
  const contar = async () => {
    setPaso({ en: 'contando' })
    const r = await porReiniciar()
    setPaso(r.ok ? { en: 'pregunta', cuenta: r } : { en: 'fallo', porque: r.porque })
  }
  // Como «Dejar en ceros»: el PIN se pide siempre, también a la dueña. Si no se pudo, lo dice la misma hoja.
  const borrar = async (cuenta: PorReiniciar) => {
    const { lado, ventas } = cuenta
    setPaso({ en: 'borrando', cuenta })
    let detalle: string | undefined
    const quien = await pedirAutorizacion({
      que: 'Reiniciar ventas',
      detalle: ventas ? `Se ${ventas === 1 ? 'va' : 'van'} ${cuantos(ventas, 'venta', 'ventas')}` : undefined,
      siempre: true,
      intenta: async (pin) => {
        const r = await reiniciarVentas({ lado, pin })
        if (r.ok && r.borradas) detalle = `Se borraron ${cuantos(r.borradas.ventas, 'venta', 'ventas')} por ${pesos(r.borradas.dineroCentavos)}.`
        return r
      },
    })
    setPaso({ en: 'nada' })
    if (quien) avisar({ titulo: 'Las ventas quedaron en ceros', detalle, tono: 'bien' })
  }
  const cuenta = 'cuenta' in paso ? paso.cuenta : null
  const hay = cuenta !== null && cuenta.ventas + cuenta.abiertas + cuenta.cortes > 0
  // Con la respuesta los botones bajan: en una pantalla baja quedarían tapados por el pie del panel.
  const botones = useRef<HTMLDivElement>(null)
  useEffect(() => void (hay && botones.current?.scrollIntoView({ block: 'nearest' })), [hay])
  const nota = prendido ? 'Borra las que entraron solas y las que se hicieron a mano con el modo prendido. Luego siguen entrando desde cero.' : 'Borra lo que se vendió a mano con el modo apagado.'
  return (
    <Campo nombre="Reiniciar ventas" nota={soloVe ? `Las reinicia ${LA_CAMBIAN}.` : nota}>
      {/* La región de estado vive siempre: si se montara con su texto, el lector no lo anunciaría. */}
      <div role="status">
        {cuenta && (
          <p className="a-panel-mensaje mb-3" data-tono={hay ? 'mal' : 'bien'}>
            <span className="text-pretty tabular-nums">
              {loQueSeBorra(cuenta)}
              {hay && <span className="a-etiqueta mt-1 block">{loQueSeQueda(cuenta)}</span>}
            </span>
          </p>
        )}
        {paso.en === 'fallo' && (
          <p className="a-panel-mensaje mb-3" data-tono="mal">
            {paso.porque}
          </p>
        )}
      </div>
      <div ref={botones} className="flex scroll-mb-6 flex-wrap gap-2">
        {hay ? (
          <Boton talla="chico" cargando={paso.en === 'borrando'} onClick={() => void borrar(cuenta)}>
            Borrar las ventas
          </Boton>
        ) : (
          <Boton tono="secundario" talla="chico" disabled={soloVe} cargando={paso.en === 'contando'} onClick={() => void contar()}>
            Ver qué se borra
          </Boton>
        )}
        {hay && (
          <Boton tono="fantasma" talla="chico" disabled={paso.en === 'borrando'} onClick={() => setPaso({ en: 'nada' })}>
            Dejarlas
          </Boton>
        )}
      </div>
    </Campo>
  )
}

const COCINAS: { value: SimCocina; label: string; nota: string }[] = [
  { value: 'recibe', label: 'Recibe', nota: 'La comanda llega a cocina, como siempre.' },
  { value: 'sinRespuesta', label: 'No contesta', nota: 'Nadie responde: a los tres segundos dice que no llegó, y se vuelve a mandar.' },
  { value: 'respuestaPerdida', label: 'Recibe, pero no avisa', nota: 'Llegó y la respuesta se perdió: se le pregunta, y no se manda dos veces.' },
]

function ParaEnsayar() {
  const p = usePrefs()
  const esDemostracion = useDemostracion().lado !== null
  return (
    <Seccion id="idavuelta" titulo="Cocina, terminal y red" nota="Para ensayar qué se ve cuando el otro lado no contesta. No escribe ventas ni cambia las que haces.">
      {esDemostracion && (
        <Campo nombre="Qué contesta cocina" nota="Falla la primera vez que mandas una comanda; al reintentar siempre llega. Es la misma: no se duplica.">
          <Opciones etiqueta="Qué contesta cocina" opciones={COCINAS} valor={p.simCocina} alCambiar={(v) => setPersonal('simCocina', v)} />
        </Campo>
      )}
      <FilaInterruptor
        titulo="Sin conexión"
        nota="Hace como que este aparato se quedó sin red. Lo que tocas espera y sale solo al volver; un cobro dice que no salió y deja reintentar."
        activo={p.sinConexion}
        alCambiar={(v) => setPersonal('sinConexion', v)}
      />
    </Seccion>
  )
}

export const CON_MOTOR = [
  { id: 'automatico', nombre: 'Modo automático', Vista: ModoAutomatico },
  { id: 'idavuelta', nombre: 'Cocina, terminal y red', Vista: ParaEnsayar },
]
