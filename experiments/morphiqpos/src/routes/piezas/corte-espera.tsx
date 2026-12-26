import { Suelta } from '~/ui/tarjeta'

/** Con el motor, mientras llega: la cabecera de siempre, y qué se espera. */
export function Esperando({ caja, porque }: { caja: string; porque?: string }) {
  return (
    <Suelta i={0} className="pt-4 lg:pt-8">
      <p className="a-etiqueta">Corte de caja</p>
      <h1 className="mt-1.5 text-[clamp(2rem,4.6vw,3.25rem)] leading-[1.02] font-light tracking-[-0.035em]">{caja}</h1>
      <p className="mt-2.5 text-[0.9375rem] text-pretty text-suave" role="status" aria-busy={!porque}>
        {porque ?? 'Trayendo el corte'}
      </p>
    </Suelta>
  )
}
