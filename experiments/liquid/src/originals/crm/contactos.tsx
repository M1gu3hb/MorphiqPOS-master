// CRM con pulso · los contactos: una tabla que se filtra mientras escribes (GlassInput). Cada fila
// abre el trato de su empresa. En el celular, la tabla es una lista.

import { Search01Icon, UserSearch01Icon } from '@hugeicons/core-free-icons'
import { Field, FieldLabel } from '@ui-sdk/react/field'
import { useMemo, useState } from 'react'

import { GlassInput } from '@/components/liquid-glass/glass-input'
import { cx } from '@/site/ui'
import { ETAPA, VENDEDORES, type Trato } from './data'
import { Avatar, Chip, Ico, Punto, Raya } from './ui'

const pesos = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 })

/** Sin acentos ni mayúsculas: «tomas» encuentra a Tomás. */
const plano = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

function EtapaDe({ t }: { t: Trato }) {
  if (t.perdido) return <Chip tono="peligro">Perdido</Chip>
  if (t.etapa === 'ganado') return <Chip tono="oro">Ganado</Chip>
  const e = ETAPA[t.etapa]
  return (
    <span className="inline-flex items-center gap-1.5 text-caption font-medium whitespace-nowrap text-foreground">
      <Punto color={e.color} />
      {e.nombre}
    </span>
  )
}

export function Contactos({ tratos, onAbrir }: { tratos: readonly Trato[]; onAbrir: (id: string) => void }) {
  const [filtro, setFiltro] = useState('')
  const todos = useMemo(() => tratos.filter((t) => !t.llegando).sort((a, b) => a.contacto.nombre.localeCompare(b.contacto.nombre, 'es')), [tratos])
  const q = plano(filtro.trim())
  const filas = q ? todos.filter((t) => plano([t.contacto.nombre, t.contacto.puesto, t.empresa, t.contacto.correo, t.ciudad, t.contacto.telefono].join(' ')).includes(q)) : todos

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-background">
      <div className="relative flex flex-wrap items-center gap-x-4 gap-y-2 bg-surface px-4 py-3 sm:px-5">
        <Raya lado="abajo" />
        <Field className="w-full sm:w-auto">
          <FieldLabel className="sr-only">Filtrar contactos</FieldLabel>
          <GlassInput
            size="md"
            value={filtro}
            onValueChange={(v) => setFiltro(v)}
            placeholder="Nombre, empresa o correo"
            clearLabel="Borrar"
            start={<Ico icon={Search01Icon} />}
            className="w-full sm:w-80"
          />
        </Field>
        <p className="text-caption text-muted-foreground tabular-nums" aria-live="polite">
          {q ? `${filas.length} de ${todos.length} contactos` : `${todos.length} contactos`}
        </p>
      </div>

      {filas.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-16 text-center">
          <Ico icon={UserSearch01Icon} size={28} className="text-faint" />
          <p className="text-body-sm font-semibold text-foreground">Nadie coincide con «{filtro.trim()}»</p>
          <p className="text-caption text-muted-foreground">Prueba con el nombre de la empresa o parte del correo.</p>
        </div>
      ) : (
        <div className="crm-scroll min-h-0 flex-1 overflow-auto">
          {/* Escritorio: tabla. Las rayas entre filas son el fondo asomando por 1 px (color plano). */}
          <table className="hidden w-full min-w-[820px] border-separate border-spacing-x-0 border-spacing-y-px bg-border text-left md:table">
            <thead className="text-micro font-semibold tracking-[0.06em] text-muted-foreground uppercase">
              <tr>
                {['Contacto', 'Empresa', 'Teléfono', 'Correo', 'Etapa', 'Responsable', 'Monto'].map((h, i) => (
                  <th key={h} scope="col" className={cx('bg-surface px-4 py-2.5 font-semibold', i === 0 && 'pl-5', i === 6 && 'pr-5 text-right')}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="text-ui">
              {filas.map((t) => (
                <tr key={t.id} onClick={() => onAbrir(t.id)} className="group cursor-pointer">
                  <td className="bg-surface py-2.5 pr-4 pl-5 group-hover:bg-muted">
                    <div className="flex items-center gap-3">
                      <Avatar nombre={t.contacto.nombre} size={30} />
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            onAbrir(t.id)
                          }}
                          className="cursor-pointer text-left font-semibold text-foreground outline-none hover:underline focus-visible:rounded focus-visible:outline-2 focus-visible:outline-ring"
                        >
                          {t.contacto.nombre}
                        </button>
                        <p className="truncate text-caption text-muted-foreground">{t.contacto.puesto}</p>
                      </div>
                    </div>
                  </td>
                  <td className="bg-surface px-4 py-2.5 group-hover:bg-muted">
                    <p className="font-medium text-foreground">{t.empresa}</p>
                    <p className="text-caption text-muted-foreground">{t.ciudad}</p>
                  </td>
                  <td className="bg-surface px-4 py-2.5 whitespace-nowrap text-muted-foreground tabular-nums group-hover:bg-muted">{t.contacto.telefono}</td>
                  <td className="max-w-[220px] truncate bg-surface px-4 py-2.5 text-muted-foreground group-hover:bg-muted">{t.contacto.correo}</td>
                  <td className="bg-surface px-4 py-2.5 group-hover:bg-muted">
                    <EtapaDe t={t} />
                  </td>
                  <td className="bg-surface px-4 py-2.5 group-hover:bg-muted">
                    <span className="flex items-center gap-2 whitespace-nowrap text-muted-foreground">
                      <Avatar vendedor={t.vendedor} size={22} />
                      {VENDEDORES[t.vendedor].nombre.split(' ')[0]}
                    </span>
                  </td>
                  <td className="bg-surface py-2.5 pr-5 pl-4 text-right font-semibold whitespace-nowrap text-foreground tabular-nums group-hover:bg-muted">{pesos.format(t.monto)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Celular: lista. */}
          <ul className="flex flex-col gap-px bg-border md:hidden">
            {filas.map((t) => (
              <li key={t.id} className="bg-surface">
                <button type="button" onClick={() => onAbrir(t.id)} className="flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left outline-none focus-visible:bg-muted active:bg-muted">
                  <Avatar nombre={t.contacto.nombre} size={36} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-ui font-semibold text-foreground">{t.contacto.nombre}</span>
                    <span className="block truncate text-caption text-muted-foreground">
                      {t.contacto.puesto} · {t.empresa}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className="text-caption font-semibold text-foreground tabular-nums">{pesos.format(t.monto)}</span>
                    <EtapaDe t={t} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
