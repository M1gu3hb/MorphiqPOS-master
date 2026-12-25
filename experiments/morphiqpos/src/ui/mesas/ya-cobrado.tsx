import { platillo, type Linea } from '~/data/menu'
import { hayDinero, sesion } from '~/site/sesion'
import { Estado } from '~/ui/estado'

/** Lo que se dice de un platillo que se acabó cuando ya hay dinero de por medio. */
export const YA_COBRADO = 'Se acabó; ya está cobrado'

/**
 * LO QUE SE ACABÓ Y YA ESTÁ COBRADO. No se quita solo de la cuenta: alguien decide si se cambia por otra cosa o se regresa.
 * Mientras, se queda dicho en la ficha de la mesa y en Cobrar. Quien la pone usa `useCarta()`: así se ve en cuanto se acaba.
 */
export function SeAcaboYaCobrado({ mesa, lineas }: { mesa: number; lineas: readonly Linea[] }) {
  if (!hayDinero(sesion(), mesa)) return null
  return lineas
    .filter((l) => !l.enviada && platillo(l.platillo).agotado)
    .map((l) => (
      <Estado key={l.id} tono="mal" className="a-cambia mt-1.5">
        {platillo(l.platillo).nombre}: {YA_COBRADO}
      </Estado>
    ))
}
