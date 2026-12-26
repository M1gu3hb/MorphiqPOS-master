import { Alert02Icon, Tick02Icon } from '@hugeicons/core-free-icons'

import { CATEGORIAS, type Platillo } from '~/data/menu'
import { momento } from '~/momentos'
import { agotar, enCarta, useCarta } from '~/site/carta'
import { despues } from '~/site/datos/gesto'

import { avisar } from '../aviso'
import { FilaInterruptor } from '../entradas'
import { Hoja } from '../hoja'

// LO QUE SE ACABÓ. Cocina marca un platillo como agotado a media noche y lo repone cuando vuelve a haber. La carta
// es una sola (site/carta.ts): en cuanto se marca, en Tomar orden la ficha dice «Agotado» y ya no se puede pedir, y
// lo que estuviera en una comanda sin enviar no sale. La dueña hace lo mismo desde Negocio → Carta.

/** Marca o repone un platillo, con su momento y un aviso que lo deja deshacer. */
export function alternarAgotado(p: Platillo, desde?: HTMLElement | null) {
  const agotado = !p.agotado
  const listo = agotar(p.id, agotado)
  momento(agotado ? 'agotado' : 'deshacer', { desde })
  despues(listo, () =>
    avisar({
      titulo: agotado ? `Se agotó: ${p.nombre}` : `Ya hay: ${p.nombre}`,
      detalle: agotado ? 'La carta ya lo marca: no se puede pedir.' : 'Vuelve a la carta.',
      tono: agotado ? 'alerta' : 'bien',
      icono: agotado ? Alert02Icon : Tick02Icon,
      accion: { texto: 'Deshacer', alHacer: () => void agotar(p.id, !agotado) },
    }),
  )
}

export function HojaAgotados({ abierta, alCerrar }: { abierta: boolean; alCerrar: () => void }) {
  const carta = enCarta(useCarta())
  const agotados = carta.filter((p) => p.agotado)
  return (
    <Hoja
      abierta={abierta}
      alCerrar={alCerrar}
      lado="derecha"
      titulo="Lo que se agotó"
      nota={agotados.length ? `${agotados.length === 1 ? '1 platillo agotado' : `${agotados.length} platillos agotados`}. Apágalo cuando vuelva a haber.` : 'Enciende lo que se acabó: deja de poderse pedir al momento.'}
    >
      <div className="grid gap-5">
        {CATEGORIAS.map((c) => (
          <section key={c.id} data-categoria={c.id}>
            <h3 className="a-grupo-cab a-etiqueta">{c.nombre}</h3>
            {/* El mismo interruptor de «Agotado hoy» de Negocio → Carta, con el nombre completo (parte en dos renglones si hace falta). */}
            <ul className="mt-1 divide-y divide-raya">
              {carta
                .filter((p) => p.categoria === c.id)
                .map((p) => (
                  <li key={p.id}>
                    <FilaInterruptor activo={!!p.agotado} alCambiar={() => alternarAgotado(p)} titulo={p.nombre} nota={p.agotado ? 'Agotado hoy' : undefined} />
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </div>
    </Hoja>
  )
}
