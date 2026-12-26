import { sumaDe, type Baja, type Bajas } from '~/data/cierre'
import { mxn } from '~/data/restaurante'
import { nombreDeMesa } from '~/site/sesion'
import { verVenta } from '~/site/tickets'
import { Boton } from '~/ui/controles'
import { Hoja } from '~/ui/hoja'

const GRUPOS = [
  ['descuentos', 'Descuentos'],
  ['cancelado', 'Cancelado'],
  ['devuelto', 'Devuelto'],
] as const

/** Lo que bajó la venta, uno por uno. Tocar uno abre su ticket en Ventas. */
export function LoQueBajo({ abierta, alCerrar, bajas }: { abierta: boolean; alCerrar: () => void; bajas: Bajas }) {
  const perdida = sumaDe([...bajas.cancelado, ...bajas.devuelto].filter((b) => b.hecho))
  const renglon = (b: Baja) => {
    const dentro = (
      <>
        <time>{b.hora}</time>
        <span>
          <strong>{b.dice}</strong>
          <small>{[b.lugar ?? nombreDeMesa(b.mesa), b.deOtro, b.motivo, b.quien, b.propina && `aparte, ${mxn(b.propina)} de propina`].filter(Boolean).join(' · ')}</small>
        </span>
        <span className="tabular-nums">{mxn(b.monto)}</span>
      </>
    )
    return (
      <li key={b.id}>
        {b.venta ? (
          <button type="button" onClick={(e) => verVenta(b.venta!, e.currentTarget)}>
            {dentro}
          </button>
        ) : (
          <div>{dentro}</div>
        )}
      </li>
    )
  }
  return (
    <Hoja abierta={abierta} alCerrar={alCerrar} lado="derecha" titulo="Lo que no se cobró" nota={perdida > 0 ? `${mxn(perdida)} ya estaban hechos en cocina, a precio de carta.` : undefined} pie={<Boton onClick={alCerrar}>Listo</Boton>}>
      {GRUPOS.map(([clave, nombre]) =>
        bajas[clave].length ? (
          <section key={clave} className="ba">
            <h3>
              {nombre} <span>{mxn(sumaDe(bajas[clave]))}</span>
            </h3>
            <ul>{bajas[clave].map(renglon)}</ul>
          </section>
        ) : null,
      )}
    </Hoja>
  )
}
