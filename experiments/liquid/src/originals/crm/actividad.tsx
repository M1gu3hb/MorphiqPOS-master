// CRM con pulso · la actividad: la bitácora del equipo, del más reciente al más antiguo y agrupada
// por día. Lo que pasa en la sesión (un trato que avanza, una propuesta, un prospecto que llega, uno
// que se gana o se pierde) aparece arriba. Cada renglón abre su trato.

import {
  ArrowRight02Icon,
  Award01Icon,
  Calendar03Icon,
  Call02Icon,
  FileAttachmentIcon,
  Location01Icon,
  Mail01Icon,
  Note01Icon,
  ThumbsDownIcon,
  UserAdd01Icon,
  UserGroupIcon,
} from '@hugeicons/core-free-icons'
import { useMemo, useState } from 'react'

import { cx } from '@/site/ui'
import { diaLargo, hora, inicioDia, VENDEDORES, type Evento, type TipoEvento, type Trato } from './data'
import { Avatar, Ico } from './ui'

const ICONOS: Record<TipoEvento, Parameters<typeof Ico>[0]['icon']> = {
  alta: UserAdd01Icon,
  llamada: Call02Icon,
  correo: Mail01Icon,
  reunion: UserGroupIcon,
  visita: Location01Icon,
  propuesta: FileAttachmentIcon,
  etapa: ArrowRight02Icon,
  ganado: Award01Icon,
  perdido: ThumbsDownIcon,
  nota: Note01Icon,
  agenda: Calendar03Icon,
}

type Filtro = 'todo' | 'etapas' | 'contacto' | 'cierres'
const FILTROS: [Filtro, string][] = [
  ['todo', 'Todo'],
  ['etapas', 'Etapas y propuestas'],
  ['contacto', 'Llamadas y visitas'],
  ['cierres', 'Ganados y perdidos'],
]
const DE: Record<Filtro, (t: TipoEvento) => boolean> = {
  todo: () => true,
  etapas: (t) => t === 'etapa' || t === 'propuesta' || t === 'alta',
  contacto: (t) => t === 'llamada' || t === 'reunion' || t === 'visita' || t === 'correo',
  cierres: (t) => t === 'ganado' || t === 'perdido',
}

export function Actividad({ tratos, ahora, onAbrir }: { tratos: readonly Trato[]; ahora: number; onAbrir: (id: string) => void }) {
  const [filtro, setFiltro] = useState<Filtro>('todo')
  const grupos = useMemo(() => {
    const todos: { e: Evento; t: Trato }[] = tratos
      .filter((t) => !t.llegando)
      .flatMap((t) => t.historial.map((e) => ({ e, t })))
      .filter(({ e }) => DE[filtro](e.tipo))
      .sort((a, b) => b.e.cuando - a.e.cuando)
      .slice(0, 120)
    const porDia = new Map<number, { e: Evento; t: Trato }[]>()
    for (const x of todos) {
      const dia = inicioDia(x.e.cuando)
      porDia.set(dia, [...(porDia.get(dia) ?? []), x])
    }
    return [...porDia.entries()]
  }, [tratos, filtro])

  return (
    <div className="crm-scroll min-h-0 flex-1 overflow-y-auto bg-background">
      <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-5 sm:px-6 sm:py-6">
        <div role="group" aria-label="Filtrar la actividad" className="flex flex-wrap gap-1.5">
          {FILTROS.map(([f, nombre]) => (
            <button
              key={f}
              type="button"
              aria-pressed={filtro === f}
              onClick={() => setFiltro(f)}
              className={cx(
                'press h-8 cursor-pointer rounded-full px-3 text-caption font-semibold outline-none focus-visible:outline-2 focus-visible:outline-ring',
                filtro === f ? 'bg-foreground text-background' : 'bg-muted text-muted-foreground hover:text-foreground',
              )}
            >
              {nombre}
            </button>
          ))}
        </div>

        {grupos.length === 0 && <p className="py-10 text-center text-caption text-muted-foreground">Nada por aquí todavía.</p>}

        {grupos.map(([dia, eventos]) => (
          <section key={dia} aria-label={diaLargo(dia, ahora)} className="flex flex-col gap-1">
            <h3 className="px-1 pb-1 text-caption font-semibold text-muted-foreground">{diaLargo(dia, ahora)}</h3>
            <ol className="flex flex-col overflow-hidden rounded-2xl border border-border bg-surface">
              {eventos.map(({ e, t }, i) => (
                <li key={e.id} className="relative">
                  {i > 0 && <span aria-hidden className="absolute inset-x-4 top-0 h-px bg-border" />}
                  <button type="button" onClick={() => onAbrir(t.id)} className="flex w-full cursor-pointer items-start gap-3 px-4 py-3 text-left outline-none hover:bg-muted/60 focus-visible:bg-muted">
                    <span
                      className={cx(
                        'mt-0.5 grid size-8 shrink-0 place-items-center rounded-full',
                        e.tipo === 'ganado' ? 'bg-[#c99a2e] text-white' : e.tipo === 'perdido' ? 'bg-[#e0364b] text-white' : 'bg-muted text-muted-foreground',
                      )}
                    >
                      <Ico icon={ICONOS[e.tipo]} size={15} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-ui leading-5 text-pretty text-foreground">
                        <strong className="font-semibold">{t.empresa}</strong>
                        <span className="text-muted-foreground"> · </span>
                        {e.texto}
                      </span>
                      <span className="mt-0.5 block text-caption text-muted-foreground">
                        {hora(e.cuando)}
                        {e.quien ? ` · ${VENDEDORES[e.quien].nombre}` : ' · Automático'}
                      </span>
                    </span>
                    {e.quien && <Avatar vendedor={e.quien} size={22} className="mt-1 hidden sm:grid" />}
                  </button>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </div>
  )
}
