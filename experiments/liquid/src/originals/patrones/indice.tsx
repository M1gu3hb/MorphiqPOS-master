import { ArrowRight01Icon } from '@hugeicons/core-free-icons'

import { Inline } from '@/site/chrome'
import { Link, hrefOf } from '@/site/router'

import { Ico, LevelLegend, LevelTag } from './kit'
import { ORDER, PATTERNS } from './meta'

// Morphiq Originals · Patrones de app: las reglas para copiar las recetas, el índice y el cierre.

const REGLAS = [
  {
    titulo: 'Un momento, un efecto',
    texto: 'La pantalla entera sólo responde a lo que pesa: guardar un trabajo largo, entrar, perder la señal. Lo frecuente se queda en su lugar.',
  },
  {
    titulo: 'Cambia antes de la foto',
    texto: 'Mientras la página se inclina se ve una foto quieta. Lo que cambia va en `change` u `onLand`, nunca después.',
  },
  {
    titulo: 'Precalienta al acercarte',
    texto: '`warmTurn`, `warmFly` y `warmPulse` en `onPointerEnter` y `onFocus`: el primer efecto ya no pierde cuadros.',
  },
  {
    titulo: 'Sin movimiento, el mismo resultado',
    texto: 'Con movimiento reducido o sin WebGL2 las funciones devuelven `false` y la interfaz cambia igual. El texto avisa; el efecto acompaña.',
  },
]

/** Las cuatro reglas que comparten todas las recetas. */
export function Reglas() {
  return (
    <section aria-labelledby="reglas-titulo" className="flex flex-col gap-5">
      <h2 id="reglas-titulo" className="font-mono text-micro tracking-[0.14em] text-faint uppercase">
        Antes de copiar
      </h2>
      <ol className="grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-2 xl:grid-cols-4">
        {REGLAS.map((r, i) => (
          <li key={r.titulo} className="flex flex-col gap-2 bg-background p-5">
            <span className="font-mono text-caption text-faint">0{i + 1}</span>
            <h3 className="text-body-sm font-semibold text-foreground">{r.titulo}</h3>
            <p className="text-caption text-pretty text-muted-foreground">
              <Inline text={r.texto} />
            </p>
          </li>
        ))}
      </ol>
    </section>
  )
}

/** Las once recetas, con su nivel y lo que usan: cada una lleva a su sección. */
export function Indice() {
  return (
    <nav aria-labelledby="indice-titulo" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
        <h2 id="indice-titulo" className="font-mono text-micro tracking-[0.14em] text-faint uppercase">
          Las recetas
        </h2>
        <LevelLegend />
      </div>
      <ol className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
        {ORDER.map((id) => {
          const p = PATTERNS[id]
          return (
            <li key={id} className="border-t border-border">
              <a
                href={`#${p.id}`}
                className="group flex items-start gap-3 rounded-lg py-3.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <span className="w-6 shrink-0 pt-0.5 font-mono text-caption text-faint">{p.index}</span>
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="flex items-center justify-between gap-3">
                    <span className="text-body-sm font-semibold text-foreground group-hover:text-brand">{p.title}</span>
                    <LevelTag level={p.level} short className="h-5 px-2 text-micro" />
                  </span>
                  <span className="text-caption text-pretty text-muted-foreground">{p.short}</span>
                  <span className="truncate font-mono text-micro text-faint">{p.api}</span>
                </span>
              </a>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

const SIGUE = [
  { key: 'efectos', titulo: 'Efectos de pantalla', texto: 'Las doce reacciones con las que se arman estas recetas, una por una.' },
  { key: 'pos', titulo: 'POS líquido', texto: 'Una caja completa de cafetería: cobrar, rechazar, cerrar el turno.' },
  { key: 'crm', titulo: 'CRM', texto: 'Tratos que avanzan, se ganan y se pierden, con sus momentos de peso.' },
]

/** Hacia dónde seguir. */
export function Cierre() {
  return (
    <section aria-labelledby="cierre-titulo" className="flex flex-col gap-6 border-t border-border pt-14 sm:pt-20">
      <div className="flex max-w-[60ch] flex-col gap-2">
        <h2 id="cierre-titulo" className="text-[26px] leading-tight font-semibold tracking-[-0.02em] text-balance text-foreground sm:text-[30px]">
          Las recetas, en una app completa
        </h2>
        <p className="text-body text-pretty text-muted-foreground">Cada receta sale de algo que una app de Morphiq ya hace. Míralas juntas, con datos de verdad y en su contexto.</p>
      </div>
      <ul className="grid gap-3 md:grid-cols-3">
        {SIGUE.map((s) => (
          <li key={s.key}>
            <Link
              to={hrefOf(s.key)}
              className="group flex h-full flex-col gap-2 rounded-2xl border border-border bg-surface p-5 hover:border-brand/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <span className="flex items-center justify-between gap-2 text-body-sm font-semibold text-foreground">
                {s.titulo}
                <Ico icon={ArrowRight01Icon} size={16} className="text-muted-foreground transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-brand" />
              </span>
              <span className="text-caption text-pretty text-muted-foreground">{s.texto}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
