import { MINUTO_AHORA, type Prisa } from '~/data/llevar'

// EL RELOJ DE LA HORA PROMETIDA. Su aguja apunta a la hora que se le dijo al cliente y lo pintado es el tiempo que queda.
// Se va cerrando con el turno; se tiñe al faltar diez minutos y, si ya pasó, lo pintado es lo que se lleva tarde.

const C = 50
const en = (minuto: number, r: number) => {
  const a = (minuto / 60) * Math.PI * 2 - Math.PI / 2
  return [+(C + Math.cos(a) * r).toFixed(2), +(C + Math.sin(a) * r).toFixed(2)] as const
}

export function RelojPrometido({ para, prisa, lista = false, ahora = MINUTO_AHORA, talla = 92 }: { para: number; prisa: Prisa; lista?: boolean; ahora?: number; talla?: number }) {
  const [de, a] = para >= ahora ? [ahora, para] : [para, ahora]
  const lleno = a - de >= 60
  const [x0, y0] = en(de, 37)
  const [x1, y1] = en(a, 37)
  const [px, py] = en(para, 33)
  return (
    <svg aria-hidden viewBox="0 0 100 100" width={talla} height={talla} className="b-reloj" data-prisa={prisa} data-lista={lista ? '' : undefined}>
      <circle cx={C} cy={C} r="47" className="b-reloj-cara" />
      {!lista && (lleno ? <circle cx={C} cy={C} r="37" className="b-reloj-queda" /> : a > de && <path d={`M${C} ${C}L${x0} ${y0}A37 37 0 ${a - de > 30 ? 1 : 0} 1 ${x1} ${y1}Z`} className="b-reloj-queda" />)}
      {Array.from({ length: 12 }, (_, i) => {
        const [ax, ay] = en(i * 5, 43)
        const [bx, by] = en(i * 5, i % 3 ? 41 : 38.5)
        return <line key={i} x1={ax} y1={ay} x2={bx} y2={by} className="b-reloj-raya" />
      })}
      <line x1={C} y1={C} x2={px} y2={py} className="b-reloj-aguja" />
      <circle cx={C} cy={C} r="3.4" className="b-reloj-eje" />
    </svg>
  )
}
