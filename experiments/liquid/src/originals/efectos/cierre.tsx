import { HugeiconsIcon } from '@hugeicons/react'
import { Cancel01Icon, CheckmarkCircle02Icon } from '@hugeicons/core-free-icons'

import { Inline } from '@/site/chrome'
import { cx } from '@/site/ui'

import { LevelTag } from './kit'
import type { Level } from './meta'
import { ModoPill } from './indice'

// El cierre de la página: cuándo NO usar un efecto de pantalla. Las cuatro reglas, la escalera de
// intensidad (qué nivel le toca a cada momento) y pares de sí / no con casos reales.

const REGLAS = [
  {
    titulo: 'Sólo momentos con peso',
    texto:
      'Cobrar, cerrar el día, cruzar la meta del trimestre. Agregar un artículo, escribir o abrir un menú no mueven la pantalla: para eso está el estado del botón. Si todo reacciona, nada se nota.',
  },
  {
    titulo: 'Nunca en bucle ni en ráfaga',
    texto:
      'Un efecto de pantalla por interacción y nunca dos giros seguidos. Si el cajero escanea 40 artículos, late la línea del ticket, no la pantalla. Y nada que se anime solo dentro de una página inclinada.',
  },
  {
    titulo: 'Movimiento reducido y sin WebGL2',
    texto:
      'El resultado ocurre igual, sin animación: el recibo aparece, el PIN se vacía, el borde rojo se enciende y se apaga. Las funciones devuelven `false`; no es un error, es la forma tranquila del mismo momento.',
  },
  {
    titulo: 'Con teclado y en palabras',
    texto:
      'Todo se dispara también con el teclado: sostener con Espacio, la lupa con las flechas; el candado toma el foco y lo devuelve al salir. Y el resultado se anuncia en palabras, con una región `role="status"` siempre montada, no sólo con la ola.',
  },
]

const ESCALERA: { nivel: Level | 'Nada'; cuando: string; ejemplos: string; herramienta: string }[] = [
  { nivel: 'Nada', cuando: 'Acciones frecuentes', ejemplos: 'Agregar un artículo, escribir, filtrar una tabla', herramienta: 'Estado del botón y press' },
  { nivel: 'Local', cuando: 'Frecuente, con resultado', ejemplos: 'RFC inválido, artículo escaneado, revisar un ticket', herramienta: "deny({ page: 0, edge: false }), pulse({ strength: 0.6 }), <Loupe />" },
  { nivel: 'Regional', cuando: 'Un evento con peso, en la misma pantalla', ejemplos: 'Pedido nuevo, PIN incorrecto, trato a Ganado', herramienta: 'pulse, deny, fly, useHold, <GlassToaster />' },
  { nivel: 'Pantalla', cuando: 'El momento del negocio', ejemplos: 'Cobro aprobado, corte del día, meta del trimestre', herramienta: "turn({ tone }), scan, <GlassLock />" },
]

const PARES = [
  { si: 'Girar en verde cuando el banco aprueba el cobro.', no: 'Girar cada vez que se agrega un producto al ticket.' },
  { si: 'Un «no» en el campo del RFC, sólo en el campo.', no: 'Sacudir la pantalla en cada tecla inválida.' },
  { si: 'Latir cuando entra un pedido a la cocina.', no: 'Latir cada 5 segundos para recordar los pendientes.' },
  { si: 'Esperar inclinado mientras el banco responde.', no: 'Un spinner girando dentro de la página inclinada.' },
]

export function Cierre() {
  return (
    <section id="cuando-no" aria-labelledby="cuando-no-titulo" className="flex flex-col gap-10 border-t border-border pt-14 sm:pt-20">
      <div className="flex flex-col gap-4">
        <span className="font-mono text-caption tracking-[0.14em] text-faint uppercase">Antes de usarlos</span>
        <h2 id="cuando-no-titulo" className="text-[30px] leading-[1.08] font-semibold tracking-[-0.03em] text-balance text-foreground sm:text-[36px]">
          Cuándo no usarlos
        </h2>
        <p className="max-w-[60ch] text-body text-pretty text-muted-foreground">
          Un efecto de pantalla vale por lo raro que es. Estas reglas son las que hacen que el cobro aprobado se sienta como un cobro aprobado.
        </p>
      </div>

      <ol className="grid gap-px overflow-hidden rounded-2xl border border-border bg-border md:grid-cols-2">
        {REGLAS.map((r, i) => (
          <li key={r.titulo} className="flex flex-col gap-2.5 bg-background p-6">
            <span className="font-mono text-caption text-faint">{String(i + 1).padStart(2, '0')}</span>
            <span className="text-body font-semibold text-foreground">{r.titulo}</span>
            <p className="text-body-sm text-pretty text-muted-foreground">
              <Inline text={r.texto} />
            </p>
            {i === 2 && <ModoPill className="mt-1 self-start" />}
          </li>
        ))}
      </ol>

      <div className="flex flex-col gap-4">
        <h3 className="text-body font-semibold text-foreground">La escalera de intensidad</h3>
        {/* En pantallas angostas la tabla se vuelve una lista: un nivel por tarjeta, sin desplazarse de lado. */}
        <ul className="grid gap-px overflow-hidden rounded-2xl border border-border bg-border md:hidden">
          {ESCALERA.map((e) => (
            <li key={e.nivel} className="flex flex-col gap-3 bg-background p-4">
              <Nivel nivel={e.nivel} />
              <dl className="grid gap-2.5">
                <div className="grid gap-0.5">
                  <dt className="text-caption text-faint">Cuándo</dt>
                  <dd className="text-body-sm font-medium text-foreground">{e.cuando}</dd>
                </div>
                <div className="grid gap-0.5">
                  <dt className="text-caption text-faint">Ejemplos</dt>
                  <dd className="text-body-sm text-pretty text-muted-foreground">{e.ejemplos}</dd>
                </div>
                <div className="grid gap-0.5">
                  <dt className="text-caption text-faint">Con qué</dt>
                  <dd className="font-mono text-caption break-words text-muted-foreground">{e.herramienta}</dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
        <div className="overflow-x-auto rounded-2xl border border-border max-md:hidden">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <thead>
              <tr className="border-b border-border bg-surface text-caption text-muted-foreground">
                <th scope="col" className="px-4 py-3 font-medium">
                  Nivel
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Cuándo
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Ejemplos
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Con qué
                </th>
              </tr>
            </thead>
            <tbody>
              {ESCALERA.map((e) => (
                <tr key={e.nivel} className="border-b border-border last:border-b-0">
                  <th scope="row" className="px-4 py-3.5 align-top font-normal">
                    <Nivel nivel={e.nivel} />
                  </th>
                  <td className="px-4 py-3.5 align-top text-body-sm font-medium text-foreground">{e.cuando}</td>
                  <td className="px-4 py-3.5 align-top text-body-sm text-muted-foreground">{e.ejemplos}</td>
                  <td className="px-4 py-3.5 align-top font-mono text-caption text-muted-foreground">{e.herramienta}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex flex-col gap-4">
        <h3 className="text-body font-semibold text-foreground">Sí y no</h3>
        <ul className="grid gap-3 md:grid-cols-2">
          {PARES.map((p) => (
            <li key={p.si} className="grid overflow-hidden rounded-2xl border border-border">
              <Caso tipo="si">{p.si}</Caso>
              <Caso tipo="no">{p.no}</Caso>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/** El nivel de la escalera: los tres del kit, más «nada o micro» para lo frecuente. */
function Nivel({ nivel }: { nivel: (typeof ESCALERA)[number]['nivel'] }) {
  if (nivel !== 'Nada') return <LevelTag level={nivel} className="self-start" />
  return (
    <span className="inline-flex h-6 items-center gap-1.5 self-start rounded-full bg-muted px-2.5 text-caption font-medium whitespace-nowrap text-foreground">
      <span aria-hidden className="size-1.5 rounded-full border border-faint" />
      Nada o micro
    </span>
  )
}

function Caso({ tipo, children }: { tipo: 'si' | 'no'; children: string }) {
  const si = tipo === 'si'
  return (
    <p className={cx('flex items-start gap-3 px-4 py-3.5 text-body-sm', si ? 'bg-surface text-foreground' : 'border-t border-border bg-background text-muted-foreground')}>
      <HugeiconsIcon icon={si ? CheckmarkCircle02Icon : Cancel01Icon} className={cx('mt-0.5 size-4 shrink-0', si ? 'text-ok' : 'text-danger')} />
      <span>
        <span className="sr-only">{si ? 'Sí: ' : 'No: '}</span>
        {children}
      </span>
    </p>
  )
}
