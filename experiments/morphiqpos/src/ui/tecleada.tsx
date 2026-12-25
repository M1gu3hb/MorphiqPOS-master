import { cx } from './base'

/** Lo tecleado, como se lee: miles con coma y los decimales tal como van («1,250.5»). */
export const vistoDe = (escrito: string) => {
  const [entero, decimal] = escrito.split('.')
  return `${Number(entero || 0).toLocaleString('es-MX')}${decimal !== undefined ? `.${decimal}` : ''}`
}

/** Una cantidad ya puesta, como si se hubiera tecleado: con sus dos decimales si lleva centavos. */
export const paraTeclear = (pesos: number): string => (Number.isInteger(pesos) ? String(pesos) : pesos.toFixed(2))

/**
 * Una cifra tecleada como la del efectivo de Cobrar: miles con coma, sin contar desde cero. Apagada mientras no se escribe.
 * Lo que se ve es `aria-hidden`; `anuncio` es lo que oye el lector de pantalla (el monto con su formato), en una región
 * viva siempre montada. Sin `anuncio`, quien la usa ya anuncia el monto por su lado.
 */
export function Tecleada({ texto, apagada, prefijo = '$', sufijo, className, anuncio }: { texto: string; apagada?: boolean; prefijo?: string; sufijo?: string; className?: string; anuncio?: string }) {
  const cifra = (
    <span className={cx('a-cifra flex items-baseline', className ?? 'text-[clamp(2.75rem,5vw,3.75rem)]')}>
      {prefijo && (
        <span aria-hidden className="mr-[0.08em] self-start pt-[0.3em] text-[0.42em] font-normal text-suave">
          {prefijo}
        </span>
      )}
      <span aria-hidden className={apagada ? 'text-tenue' : undefined}>
        {texto}
      </span>
      {sufijo && (
        <span aria-hidden className="ml-[0.1em] text-[0.42em] font-normal text-suave">
          {sufijo}
        </span>
      )}
    </span>
  )
  if (anuncio === undefined) return cifra
  return (
    <>
      <span className="sr-only" role="status">
        {anuncio}
      </span>
      {cifra}
    </>
  )
}
