import { useEffect, useState } from 'react'

import { comandaDe, hechasDe, type Comanda } from '~/data/cocina'
import { ENVIO, type Fase } from '~/site/idavuelta'
import { cx } from '~/ui/base'
import { Boton } from '~/ui/controles'
import { EstadoVuelta, Recorrido } from '~/ui/idavuelta'
import { Tarjeta } from '~/ui/tarjeta'
import { avanceDe, cocinaEnCorto, diceCocina, ICONO_COCINA, ICONO_PASE, SelloCocina } from '~/ui/vuelta-cocina'

import { Estado, Seccion } from './marco'

// La ida y vuelta en la librería (Componentes): una comanda de muestra que se pasa por sus cinco estados, con las
// mismas palabras que en el turno, y su versión en cuenta de vidrio. Aquí nada sale a ninguna cocina.

const FASES: readonly Fase[] = ['enviando', 'recibido', 'encurso', 'listo', 'fallo']
const NOMBRES: Record<Fase, string> = { enviando: 'Enviando', recibido: 'Llegó', encurso: 'En preparación', listo: 'Lista', fallo: 'No llegó' }
/** Lo que dura cada estado al recorrerlos solo (ms): la ida, el rato en que nadie la toma, la cocina y el pase. */
const DURA: Record<Fase, number> = { enviando: ENVIO, recibido: 2200, encurso: 3200, listo: 3000, fallo: 3200 }

/** La comanda de muestra en un estado: cuatro piezas de la mesa 5. */
function muestra(fase: Fase, intento: number): Comanda {
  const dentro = fase === 'encurso' || fase === 'listo'
  const c = comandaDe(
    5,
    fase === 'listo' ? 11 * 60 : 4 * 60,
    [
      ['ribeye', 2, { termino: ['tres'] }, undefined, dentro],
      ['arrachera', 1, { termino: ['medio'] }, undefined, fase === 'listo'],
      ['pulpo', 1, undefined, undefined, dentro],
      ['mezcal', 2, undefined, undefined, fase === 'listo'],
    ],
    { id: 'muestra', tomada: dentro },
  )
  if (fase === 'enviando') return { ...c, llego: undefined, envio: { fase, intento } }
  if (fase === 'fallo') return { ...c, llego: undefined, envio: { fase, intento, fallo: 'sinRespuesta' } }
  if (fase === 'listo') return { ...c, salio: Date.now() - 20_000 }
  return c
}

function Pasos({ i }: { i: number }) {
  const [fase, setFase] = useState<Fase>('recibido')
  const [intento, setIntento] = useState(1)
  const [corre, setCorre] = useState(false)
  const c = muestra(fase, intento)

  // «Recorrer solo» pasa por la ida y la vuelta completas; un reintento, aunque no se recorra, llega.
  const sigue = corre || (fase === 'enviando' && intento > 1)
  useEffect(() => {
    if (!sigue) return
    const t = window.setTimeout(() => {
      setIntento(1)
      setFase((f) => (f === 'fallo' || f === 'listo' ? 'enviando' : FASES[FASES.indexOf(f) + 1]))
    }, DURA[fase])
    return () => window.clearTimeout(t)
  }, [sigue, fase])

  const ir = (f: Fase) => {
    setIntento(1)
    setFase(f)
  }
  return (
    <Tarjeta i={i} className="p-6 sm:p-8">
      <p className="a-etiqueta">Una comanda, de quien la manda al pase</p>
      <div className="mt-6 grid max-w-[27rem] gap-2.5">
        <Recorrido fase={fase} avance={avanceDe({ hechas: hechasDe(c), total: c.piezas.length })} receptor={ICONO_COCINA} final={ICONO_PASE} dice={`Comanda de muestra: ${cocinaEnCorto[fase]}`} />
        <div role="status" aria-live="polite" aria-atomic="true" className="min-h-[3.25rem]">
          <EstadoVuelta
            dicho={diceCocina(c)}
            clave={`${fase}-${intento}`}
            alReintentar={
              fase === 'fallo'
                ? () => {
                    setIntento(2)
                    setFase('enviando')
                  }
                : undefined
            }
          />
        </div>
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Estado de la comanda de muestra" className="flex flex-wrap gap-2">
          {FASES.map((f) => (
            <button key={f} type="button" aria-pressed={f === fase} onClick={() => ir(f)} className={cx('a-pestana', f !== fase && 'a-hundido')}>
              {NOMBRES[f]}
            </button>
          ))}
        </div>
        <Boton tono={corre ? 'primario' : 'fantasma'} talla="chico" onClick={() => setCorre((x) => !x)}>
          {corre ? 'Detener' : 'Recorrer solo'}
        </Boton>
      </div>
      <p className="a-etiqueta mt-7 max-w-[62ch] text-pretty">
        Quien manda es el punto de la izquierda. La cuenta viaja por el trazo punteado hasta el receptor de vidrio; al llegar, el trazo se cierra y su órbita se vuelve anillo. El canal de la derecha se llena
        con lo que cocina va terminando y, al completarse, el pase se enciende. Si no llegó, el trazo se queda abierto, lo dice con palabras y «Reintentar» manda la misma comanda.
      </p>
    </Tarjeta>
  )
}

function Cuentas({ i }: { i: number }) {
  return (
    <Tarjeta i={i} className="p-6 sm:p-8">
      <p className="a-etiqueta">En una cuenta de vidrio</p>
      <div className="mt-6 flex flex-wrap items-end gap-x-9 gap-y-7">
        {FASES.map((f) => (
          <Estado key={f} nombre={NOMBRES[f]} className="items-center">
            <SelloCocina de={{ fase: f, hechas: f === 'listo' ? 4 : f === 'encurso' ? 2 : 0, total: 4 }} talla="grande" />
          </Estado>
        ))}
      </div>
      <p className="a-etiqueta mt-7 max-w-[62ch] text-pretty">
        Lo mismo donde no cabe el recorrido: en la orilla de una mesa del mapa y en la píldora de la comanda del teléfono. El anillo punteado es «va en camino»; el arco, lo que ya está hecho; el pase en
        verde, «lista para servir»; el ámbar, «no llegó». Siempre va con sus palabras al lado.
      </p>
    </Tarjeta>
  )
}

export function PiezasIdaVuelta({ i }: { i: number }) {
  return (
    <Seccion
      i={i}
      titulo="Ida y vuelta"
      nota="Lo que depende de otro lado (la cocina, la terminal de tarjeta, la impresora, un recibo por correo) dice en qué va con la misma familia de cinco estados, y si no llegó dice por qué y deja reintentar sin duplicar. En «calma» nada viaja: los estados se funden. Qué contesta el otro lado se elige en el panel, en «Cocina, terminal y red»."
    >
      <div className="grid gap-4">
        <Pasos i={i + 1} />
        <Cuentas i={i + 2} />
      </div>
    </Seccion>
  )
}
