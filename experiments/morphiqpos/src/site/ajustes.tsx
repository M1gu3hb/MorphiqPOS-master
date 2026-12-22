import { mallaCss } from '~/fondo/malla'
import { PALETA_IDS, PALETAS, type PaletaId, type Tema } from '~/tokens'
import { cx, teclasRadio } from '~/ui/base'

// La muestra de paleta, que se usa dentro y fuera del panel. El panel en sí vive en site/panel/ y lo abre el engrane.

/** Un botón redondo con la malla de una paleta. */
export function Muestra({ id, tema, elegida, alElegir, grande }: { id: PaletaId | null; tema: Tema; elegida: boolean; alElegir: () => void; grande?: boolean }) {
  const nombre = id ? PALETAS[id].nombre : 'La de cada pantalla'
  return (
    <button
      type="button"
      role="radio"
      aria-checked={elegida}
      aria-label={nombre}
      title={nombre}
      onClick={alElegir}
      // Un grupo de radios es una sola parada de Tab (la elegida); entre ellas se va con las flechas.
      tabIndex={elegida ? 0 : -1}
      onKeyDown={teclasRadio}
      className={cx('a-muestra-paleta press relative shrink-0 cursor-pointer rounded-full outline-offset-4', grande ? 'size-12' : 'size-9', elegida && 'outline-2 outline-tinta')}
      style={{ boxShadow: 'inset 0 0 0 1px var(--a-raya), var(--a-sombra-control)' }}
    >
      <span
        aria-hidden
        className="absolute inset-0 rounded-full"
        style={{ background: id ? mallaCss(PALETAS[id][tema]) : `conic-gradient(from 140deg, ${PALETA_IDS.map((p) => PALETAS[p][tema].malla[1]).join(', ')}, ${PALETAS[PALETA_IDS[0]][tema].malla[1]})` }}
      />
      {!id && (
        <span aria-hidden className="absolute inset-[30%] rounded-full bg-solido" />
      )}
    </button>
  )
}
