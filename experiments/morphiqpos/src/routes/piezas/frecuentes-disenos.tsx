import { memo, useEffect, useState } from 'react'

import { conDiseno, DISENOS, DISENO_IDS, estiloDe, FAMILIAS, type DisenoId, type Familia, type Guardado } from '~/fidelidad/cara/estilos'
import { traeLetra } from '~/fidelidad/cara/letras'
import { TarjetaCliente } from '~/fidelidad/cara/tarjeta'
import type { Avance } from '~/fidelidad/datos/vista'
import { momento } from '~/momentos'
import { teclasRadio } from '~/ui/base'
import { Hoja } from '~/ui/hoja'

// EL CATÁLOGO. En el panel, los cuatro de la familia del suyo, para probar rápido; el abanico abre todos, por familia y en grande.

const FAMILIA_IDS = Object.keys(FAMILIAS) as Familia[]
const deFamilia = (f: Familia) => DISENO_IDS.filter((d) => DISENOS[d].familia === f)
/** La que asoma en el abanico por cada familia. */
const ASOMA: Record<Familia, DisenoId> = { luz: 'neon', mexico: 'talavera', cocina: 'cafe', papel: 'botanica', estilo: 'onix' }
type Ve = { g: Guardado; negocio: string; avance: Avance; alElegir: (d: DisenoId) => void }

/** La misma tarjeta, quieta. No se toca: es la muestra. */
const Mini = memo(function Mini({ g, negocio, avance }: Omit<Ve, 'alElegir'>) {
  return (
    <span className="fe-mini" inert aria-hidden>
      <TarjetaCliente cara={g} negocio={negocio} avance={avance} />
    </span>
  )
})
function Muestras({ familia, g, negocio, avance, alElegir, className }: Ve & { familia: Familia; className: string }) {
  const van = deFamilia(familia)
  useEffect(() => van.forEach((d) => traeLetra(estiloDe(conDiseno(g, d)).letra)), [familia])
  // Con otra familia a la vista, el teclado entra por la primera.
  const entra = van.includes(g.diseno) ? g.diseno : van[0]
  return (
    <div key={familia} className={className} role="radiogroup" aria-label={`Diseños: ${FAMILIAS[familia]}`}>
      {van.map((d) => (
        <button key={d} type="button" role="radio" aria-checked={g.diseno === d} tabIndex={d === entra ? 0 : -1} onKeyDown={teclasRadio} onClick={() => alElegir(d)}>
          <Mini g={g.diseno === d ? g : conDiseno(g, d)} negocio={negocio} avance={avance} />
          <span>{DISENOS[d].nombre}</span>
        </button>
      ))}
    </div>
  )
}

function Abanico({ suya, g, negocio, avance, alAbrir }: Omit<Ve, 'alElegir'> & { suya: Familia; alAbrir: () => void }) {
  return (
    <button type="button" className="fe-abanico" aria-haspopup="dialog" onClick={alAbrir}>
      <span className="fe-asoman">
        {FAMILIA_IDS.filter((f) => f !== suya)
          .slice(0, 3)
          .map((f) => (
            <Mini key={f} g={conDiseno(g, ASOMA[f])} negocio={negocio} avance={avance} />
          ))}
      </span>
      <span>Ver los {DISENO_IDS.length}</span>
    </button>
  )
}

export function Disenos(ve: Ve) {
  const suya = DISENOS[ve.g.diseno].familia
  const [familia, setFamilia] = useState<Familia>(suya)
  const [grande, setGrande] = useState(false)
  const abre = () => (momento('opcion'), setFamilia(suya), setGrande(true))
  return (
    <section className="fe-catalogo">
      <Muestras {...ve} familia={suya} alElegir={(d) => d !== ve.g.diseno && ve.alElegir(d)} className="fe-disenos" />
      <Abanico {...ve} suya={suya} alAbrir={abre} />
      <Hoja abierta={grande} alCerrar={() => setGrande(false)} titulo="Diseños" className="fe-galeria">
        {grande && (
          <>
            <div className="fe-familias" role="radiogroup" aria-label="Familia de diseños">
              {FAMILIA_IDS.map((f) => (
                <button key={f} type="button" role="radio" aria-checked={f === familia} tabIndex={f === familia ? 0 : -1} onKeyDown={teclasRadio} onClick={(x) => (f !== familia && (momento('opcion'), setFamilia(f)), x.currentTarget.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }))}>
                  {FAMILIAS[f]}
                </button>
              ))}
            </div>
            <Muestras
              {...ve}
              familia={familia}
              alElegir={(d) => {
                if (d !== ve.g.diseno) ve.alElegir(d)
                setGrande(false)
              }}
              className="fe-grandes"
            />
          </>
        )}
      </Hoja>
    </section>
  )
}
