import { Add01Icon } from '@hugeicons/core-free-icons'
import type { Rol as Puesto } from '@morphiqpos/contracts'
import { useState } from 'react'

import { aviso, DADOS } from '~/data/puestos-del-equipo'
import { deCorto } from '~/data/personal'
import type { Persona } from '~/site/datos/personas'
import { Ico, vars } from '~/ui/base'
import { Tarjeta } from '~/ui/tarjeta'

import { Enlazado } from './cajas-cifra'
import type { Estado } from './personas-estado'
import { Acomoda, Relevo, useRelevo } from './personas-relevo'

// EL EQUIPO: cada quien con su gafete. A la derecha, en dónde está; si algo no va bien (sin PIN, no ha entrado, ya no viene), eso.
// La marca de quien se está viendo es una sola pieza y se desliza de un renglón a otro, como en la navegación.

export const Gafete = ({ de }: { de: Puesto }) => <i aria-hidden className="ps-gafete" style={vars({ '--suyo': DADOS[de].color })} />

function Fila({ p, esta, alVer }: { p: Persona; esta: boolean; alVer: () => void }) {
  const fila = useRelevo<HTMLLIElement>()
  const algo = aviso(p, Date.now())
  const dice = algo ?? DADOS[p.puesto].lugar
  return (
    <li ref={fila}>
      <button type="button" className="cj-fila" aria-current={esta} onClick={alVer}>
        <Gafete de={p.puesto} />
        <strong>{p.nombre}</strong>
        <Relevo en="span" key={dice} data-algo={algo ? '' : undefined}>
          {dice}
        </Relevo>
      </button>
    </li>
  )
}

function YaNoEstan({ e: { vivas, al } }: { e: Estado }) {
  const lista = useRelevo<HTMLUListElement>()
  return (
    <ul ref={lista}>
      {vivas.yaNoEstan.map((p) => (
        <li key={p.id}>
          <span>{p.nombre}</span>
          {(p.seCambia ?? vivas.doy.some((x) => x === p.puesto)) && <Enlazado alTocar={() => void al.regresar(p.id, deCorto(p.nombre).corto, p.puesto)}>Que vuelva</Enlazado>}
        </li>
      ))}
    </ul>
  )
}

export function Lista({ e }: { e: Estado }) {
  const { vivas, persona, nueva, al } = e
  const [abiertas, setAbiertas] = useState(false)
  const { personas, yaNoEstan } = vivas
  return (
    <Tarjeta i={1} hueco="ps-hueco" className="cj-lista ps-lista">
      <i aria-hidden className="ps-marca" style={vars({ '--va': nueva ? personas.length : personas.findIndex((p) => p.id === persona.id) })} />
      <Acomoda en="ul" etiqueta="El equipo">
        {personas.map((p) => (
          <Fila key={p.id} p={p} esta={!nueva && p.id === persona.id} alVer={() => al.ver(p)} />
        ))}
      </Acomoda>
      <button type="button" className="cj-mas ps-mas" aria-pressed={!!nueva} onClick={al.empezar}>
        <Ico icon={Add01Icon} size={20} />
        Añadir persona
      </button>
      <Acomoda>
        {yaNoEstan.length > 0 && (
          <Relevo className="ps-bajas">
            <button type="button" aria-expanded={abiertas} onClick={() => setAbiertas(!abiertas)}>
              Ya no están <span>{yaNoEstan.length}</span>
            </button>
            {abiertas && <YaNoEstan e={e} />}
          </Relevo>
        )}
      </Acomoda>
    </Tarjeta>
  )
}
