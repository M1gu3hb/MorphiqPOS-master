import type { Categoria } from '~/data/menu'

import { CLARO, varsDeSeccion, type Hex, type Tema } from './colores'
import { cambiarDiseno, DISENO_DE_FABRICA, DISENOS, estiloDe, temaDe, varsDeEstilo, type DisenoId, type Guardado } from './estilos'

// De lo que el negocio guardó a lo que lleva la página: atributos y variables. Las piezas (encabezado, secciones, renglón,
// barra de abajo) son las mismas para todos; cada diseño las acomoda según su `Traza` y su hoja.

/** Con un diseño que no se puede usar (todavía no está, o no llegó) se ve el de fábrica, con lo que es del negocio. */
export const conDiseno = (g: Guardado, hay: (d: DisenoId) => boolean): Guardado => (hay(g.diseno) ? g : cambiarDiseno(g, DISENO_DE_FABRICA))

/** El color de la marca de muestra, para quien pide «el del negocio» y no ha puesto el suyo. */
export const COLOR_DE_CASA: Hex = '#e8481f'

export function armado(guardado: Guardado, delTelefono: Tema, negocio: Hex = COLOR_DE_CASA) {
  const estilo = estiloDe(guardado)
  const [tema, vars] = [temaDe(estilo, delTelefono), varsDeEstilo(estilo, delTelefono, negocio)]
  const sobre = vars['--p-sobre-punto']
  return {
    estilo,
    traza: DISENOS[estilo.diseno].traza,
    tema,
    vars,
    atributos: { 'data-diseno': estilo.diseno, 'data-letra': estilo.letra, 'data-fondo': estilo.fondo, 'data-forma': estilo.forma, 'data-uno': estilo.color.de === 'secciones' ? undefined : '', /** Cuál de los dos logos va encima del color lleno. */ 'data-logo': (sobre ? sobre === CLARO : tema === 'light') ? 'oscuro' : 'claro' },
  }
}

/** Las secciones a las que el negocio les puso su color. Con uno solo para todo, no cuentan. */
export const reglasDeColor = (colores: Partial<Record<Categoria, Hex>>, tema: Tema) =>
  (Object.entries(colores) as [Categoria, Hex][])
    .map(([s, hex]) => `.p:not([data-uno]) [data-categoria='${s}']{${Object.entries({ ...varsDeSeccion(hex, tema), '--p-lleno': 'var(--a-cat-punto)' }).map(([k, v]) => `${k}:${v}`).join(';')}}`)
    .join('')
