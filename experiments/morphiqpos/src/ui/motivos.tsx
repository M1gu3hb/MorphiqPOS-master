import { cx, teclasRadio } from './base'

/**
 * El porqué de algo (un descuento, una cancelación, un movimiento del cajón), a un toque: los de siempre como radios
 * hechos con las pestañas chicas del POS (40 px a la vista, 44 al tacto: así caben varios por renglón en el teléfono). No se escribe nada; el que se elige es el que queda en el reporte.
 */
export function Motivos<T extends string>({ titulo = 'Motivo', nota, opciones, valor, alElegir, className }: { titulo?: string; nota?: string; opciones: readonly T[]; valor: T | null; alElegir: (m: T) => void; className?: string }) {
  return (
    <fieldset className={className}>
      <legend className="flex w-full items-baseline justify-between gap-3">
        <span className="text-[0.9375rem] font-medium">{titulo}</span>
        {nota && <span className="a-etiqueta">{nota}</span>}
      </legend>
      <AUnToque opciones={opciones} valor={valor} alElegir={alElegir} className="mt-2.5" />
    </fieldset>
  )
}

/** Los radios solos, sin título. `null`: nadie ha elegido, y así se ve. */
export function AUnToque<T extends string>({ etiqueta, opciones, valor, alElegir, className }: { etiqueta?: string; opciones: readonly T[]; valor: T | null; alElegir: (m: T) => void; className?: string }) {
  return (
    <div role="radiogroup" aria-label={etiqueta} className={cx('flex flex-wrap gap-2', className)}>
      {opciones.map((o, j) => {
        const puesto = o === valor
        return (
          <button key={o} type="button" role="radio" aria-checked={puesto} tabIndex={puesto || ((valor === null || !opciones.includes(valor)) && j === 0) ? 0 : -1} onKeyDown={teclasRadio} onClick={() => alElegir(o)} data-talla="chica" className={cx('a-pestana', !puesto && 'a-hundido')}>
            {o}
          </button>
        )
      })}
    </div>
  )
}
