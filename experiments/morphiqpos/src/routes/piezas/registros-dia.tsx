import { enPunto, porCuarto, type Suceso } from '~/data/registros'
import { vars } from '~/ui/base'

/** EL DÍA DIBUJADO: cuánto pasó en cada cuarto de hora. Con algo elegido, un hilo brinca por los momentos que son de lo mismo. */
export function DibujoDelDia({ sucesos, suyos, alTocar }: { sucesos: readonly Suceso[]; suyos: readonly Suceso[]; alTocar: (minuto: number) => void }) {
  const cuartos = porCuarto(sucesos)
  if (!cuartos.length) return <div className="a-hundido re-carril" aria-hidden />
  const tope = Math.max(...cuartos.map((c) => c.cuantos))
  const desde = cuartos[0]!.minuto
  const largo = cuartos.length * 15
  const x = (minuto: number) => Math.min(1000, Math.max(0, ((minuto - desde) / largo) * 1000))
  const puntos = [...new Set(suyos.map((s) => s.minuto))].map(x)
  const horas = Array.from({ length: cuartos.length / 4 }, (_, i) => cuartos.slice(i * 4, i * 4 + 4))
  return (
    <div className="a-hundido re-carril">
      <div className="re-dibujo">
        {horas.map((h) => {
          const cuantos = h.reduce((t, c) => t + c.cuantos, 0)
          return (
            <button key={h[0]!.minuto} type="button" disabled={!cuantos} aria-label={`A las ${enPunto(h[0]!.minuto)}: ${cuantos} ${cuantos === 1 ? 'registro' : 'registros'}`} onClick={() => alTocar(h[0]!.minuto)}>
              <span aria-hidden className="re-barras">
                {h.map((c) => (
                  <span key={c.minuto} style={vars({ '--alto': c.cuantos ? 0.1 + (c.cuantos / tope) * 0.9 : 0.03 })}>
                    <i />
                    {c.ojos > 0 && <b />}
                  </span>
                ))}
              </span>
              <span aria-hidden>{enPunto(h[0]!.minuto)}</span>
            </button>
          )
        })}
        {puntos.length > 0 && (
          <svg aria-hidden className="re-hilo" viewBox="0 0 1000 100" preserveAspectRatio="none" key={suyos[0]!.hilo}>
            {puntos.slice(1).map((b, i) => {
              const a = puntos[i]!
              return <path key={b} pathLength={1} d={`M ${a} 100 C ${a} ${60 - (b - a) / 8}, ${b} ${60 - (b - a) / 8}, ${b} 100`} />
            })}
          </svg>
        )}
        {puntos.map((p) => (
          <i key={p} aria-hidden className="re-punto" style={{ left: `${p / 10}%` }} />
        ))}
      </div>
    </div>
  )
}
