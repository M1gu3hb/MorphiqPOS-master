import { probarLento, probarNivel, useEstadoLento, usePruebaLenta, type Nivel } from '~/fondo/reaccion'
import { Boton, Segmentado } from '~/ui/controles'
import { FilaInterruptor } from '~/ui/entradas'

import { setPersonal, usePrefs, type RespuestaFondo } from '../prefs'
import { Campo } from './piezas'

// La parte de la sección «Fondo» que dice cómo responde a lo que pasa (fondo/reaccion.ts): si responde, cuánto,
// los susurros, los estados que duran y una prueba de cada nivel.

const CUANTO: { value: RespuestaFondo; label: string }[] = [
  { value: 'sutil', label: 'Sutil' },
  { value: 'normal', label: 'Normal' },
  { value: 'expresiva', label: 'Expresiva' },
]
const NOTA_CUANTO: Record<RespuestaFondo, string> = {
  sutil: 'Apenas: para un turno largo o una pantalla muy a la vista.',
  normal: 'Se nota sin distraer.',
  expresiva: 'La luz llega más lejos y el color de un momento se queda más: para grabar o para enseñar.',
}
const PRUEBAS: { nivel: Nivel; nombre: string }[] = [
  { nivel: 'susurro', nombre: 'Susurro' },
  { nivel: 'respuesta', nombre: 'Respuesta' },
  { nivel: 'momento', nombre: 'Momento' },
]

export function RespuestaDelFondo() {
  const p = usePrefs()
  const lento = useEstadoLento()
  const enPrueba = usePruebaLenta()
  const calma = p.movimiento === 'calma'
  const apagado = !p.fondoReacciona
  const ahora = lento && lento.id !== 'prueba' ? `Ahora: ${lento.titulo.toLowerCase()}.` : 'Ahora no hay ninguno.'
  return (
    <>
      <FilaInterruptor
        titulo="El fondo responde"
        nota="Lo que pasa en el turno enciende una luz desde donde pasó; un cobro o el cierre traen su color y se va. El vidrio lo refracta, pero no cambia de color."
        activo={p.fondoReacciona}
        alCambiar={(v) => setPersonal('fondoReacciona', v)}
      />
      <Campo nombre="Cuánto responde" nota={NOTA_CUANTO[p.fondoRespuesta]}>
        <Segmentado etiqueta="Cuánto responde el fondo" opciones={CUANTO} valor={p.fondoRespuesta} alCambiar={(v) => setPersonal('fondoRespuesta', v)} deshabilitado={apagado} talla="md" />
      </Campo>
      <FilaInterruptor
        titulo="Susurros"
        nota="La luz chiquita de lo que pasa a cada rato: agregar un platillo, tachar una pieza, servir una mesa."
        activo={p.fondoSusurros}
        alCambiar={(v) => setPersonal('fondoSusurros', v)}
        disabled={apagado}
      />
      <FilaInterruptor
        titulo="Lo que dura minutos"
        nota={`Mientras una mesa llama o una comanda va atrasada, un rincón del fondo se entibia. ${p.fondoLentos && !apagado ? ahora : ''}`}
        activo={p.fondoLentos}
        alCambiar={(v) => setPersonal('fondoLentos', v)}
        disabled={apagado}
      />
      <Campo
        nombre="Probar"
        nota={
          apagado
            ? 'Con el fondo sin responder no hay nada que probar.'
            : calma
              ? 'En «calma» no hay luces: el color de un momento y lo que dura se funden despacio.'
              : 'Cada nivel sale de su botón. El estado lento se queda 12 s, o hasta volver a tocarlo.'
        }
      >
        <div className="flex flex-wrap gap-2">
          {PRUEBAS.map(({ nivel, nombre }) => (
            <Boton
              key={nivel}
              tono="secundario"
              talla="chico"
              disabled={apagado || (calma && nivel !== 'momento')}
              onClick={(e) => probarNivel(nivel, e.currentTarget)}
            >
              {nombre}
            </Boton>
          ))}
          <Boton tono="secundario" talla="chico" disabled={apagado} aria-pressed={enPrueba} onClick={() => probarLento()}>
            Estado lento
          </Boton>
        </div>
      </Campo>
    </>
  )
}
