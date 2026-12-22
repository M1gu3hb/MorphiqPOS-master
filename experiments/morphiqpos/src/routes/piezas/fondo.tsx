import { probarLento, probarNivel, usePruebaLenta, type Nivel } from '~/fondo/reaccion'
import { usePrefs } from '~/site/prefs'
import { Boton } from '~/ui/controles'
import { Tarjeta } from '~/ui/tarjeta'

// La muestra del fondo que responde (Componentes): los cuatro niveles, qué los causa en el turno y un botón que
// los lanza sobre el fondo de verdad, desde el botón mismo.

const NIVELES: { nivel: Nivel | 'lento'; nombre: string; que: string; cuando: string }[] = [
  { nivel: 'susurro', nombre: 'Susurro', que: 'Una luz chiquita nace donde pasó algo y se apaga en un segundo.', cuando: 'Agregar un platillo, tachar una pieza, servir una mesa, imprimir.' },
  { nivel: 'respuesta', nombre: 'Respuesta', que: 'La luz se abre desde el botón y viaja por la pantalla.', cuando: 'Mandar a cocina, una comanda que entra o sale, abrir una mesa, una alerta.' },
  { nivel: 'momento', nombre: 'Momento', que: 'El color del significado llega desde el origen, se queda un instante y se va despacio.', cuando: 'Un cobro (lima) y el turno cerrado (cielo).' },
  { nivel: 'lento', nombre: 'Estado lento', que: 'Un rincón del fondo se entibia mientras dura. No es un pulso.', cuando: 'Una mesa que llama al mesero, una comanda atrasada.' },
]

export function FondoQueResponde({ i }: { i: number }) {
  const { movimiento, fondoReacciona } = usePrefs()
  const enPrueba = usePruebaLenta()
  const calma = movimiento === 'calma'
  return (
    <Tarjeta i={i} className="p-2 sm:p-3">
      <ul className="divide-y divide-raya">
        {NIVELES.map(({ nivel, nombre, que, cuando }) => {
          const lento = nivel === 'lento'
          const apagado = !fondoReacciona || (calma && (nivel === 'susurro' || nivel === 'respuesta'))
          return (
            <li key={nivel} className="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-1 px-4 py-4 sm:px-5">
              <div className="min-w-0">
                <p className="text-[1.0625rem] leading-tight font-medium tracking-[-0.01em]">{nombre}</p>
                <p className="mt-1 text-[0.875rem] text-pretty text-suave">{que}</p>
                <p className="a-etiqueta mt-1.5 text-pretty">{cuando}</p>
              </div>
              <Boton
                tono="secundario"
                talla="chico"
                disabled={apagado}
                aria-pressed={lento ? enPrueba : undefined}
                aria-label={`Probar «${nombre}» en el fondo`}
                onClick={(e) => (lento ? probarLento() : probarNivel(nivel, e.currentTarget))}
              >
                {lento && enPrueba ? 'Quitar' : 'Probar'}
              </Boton>
            </li>
          )
        })}
      </ul>
      {(calma || !fondoReacciona) && (
        <p className="a-etiqueta px-4 pb-4 sm:px-5">
          {!fondoReacciona ? 'El fondo no responde: se enciende en el panel, en «Fondo».' : 'En «calma» no hay luces: el color de un momento y lo que dura se funden despacio.'}
        </p>
      )}
    </Tarjeta>
  )
}
