import { HugeiconsIcon } from '@hugeicons/react'
import { ArrowLeft02Icon, ArrowRight02Icon, PlusIcon } from '@hugeicons/core-free-icons'
import type { ReactNode } from 'react'

import { GlassButton } from '@/components/liquid-glass'

// Una fila por prop, con sus valores lado a lado. Los botones de una fila están a 10 px: mantén
// presionado uno y arrástralo hacia su vecino; a menos de 6 px, los dos se funden en un solo cuerpo.
function Row({ prop, children }: { prop: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">
      <code className="w-20 shrink-0 font-mono text-xs text-neutral-600 dark:text-neutral-400">{prop}</code>
      <div className="relative isolate flex flex-wrap items-center gap-2.5">{children}</div>
    </div>
  )
}

export default function Demo() {
  return (
    <div className="flex w-full max-w-xl flex-col gap-10">
      {/* El vidrio transparente dobla la página; el teñido toma la clase de fondo del propio botón. */}
      <Row prop="material">
        <GlassButton size="lg">Transparente</GlassButton>
        <GlassButton size="lg" material="tinted" className="bg-blue-600 text-white">
          Guardar
        </GlassButton>
        <GlassButton size="lg" material="tinted" className="bg-rose-600 text-white">
          Eliminar
        </GlassButton>
        <GlassButton size="lg" material="tinted" className="border border-black/15 bg-white text-neutral-900">
          Compartir
        </GlassButton>
      </Row>

      {/* Sólo vidrio transparente: 0 deja pasar lo que tiene detrás, 1 lo cubre y los pasos intermedios
          lo cubren en esa medida. Detrás de cada uno, un disco de color plano para verlo; en sus dos
          extremos, la página. */}
      <Row prop="tint">
        {[0, 0.25, 0.5, 0.75, 1].map((tint) => (
          <span key={tint} className="relative isolate">
            <span aria-hidden className="absolute top-1/2 left-1/2 -z-10 size-16 -translate-1/2 rounded-full bg-[#ff6b35]" />
            <GlassButton size="lg" tint={tint} className="w-20 px-0">
              {tint}
            </GlassButton>
          </span>
        ))}
      </Row>

      <Row prop="size">
        <GlassButton size="sm" material="tinted" className="bg-emerald-600 text-white">
          sm
        </GlassButton>
        <GlassButton size="md" material="tinted" className="bg-emerald-600 text-white">
          md
        </GlassButton>
        <GlassButton size="lg" material="tinted" className="bg-emerald-600 text-white">
          lg
        </GlassButton>
        <GlassButton size="xl" material="tinted" className="bg-emerald-600 text-white">
          xl
        </GlassButton>
      </Row>

      {/* `icon` con `iconPosition`; un ícono solo necesita un `aria-label`. */}
      <Row prop="icon">
        <GlassButton size="lg" icon={<HugeiconsIcon icon={ArrowLeft02Icon} />} iconPosition="start">
          Atrás
        </GlassButton>
        <GlassButton size="lg" material="tinted" className="bg-violet-600 text-white" icon={<HugeiconsIcon icon={ArrowRight02Icon} />}>
          Siguiente
        </GlassButton>
        <GlassButton size="lg" material="tinted" aria-label="Agregar" className="w-12 bg-amber-500 !px-0 text-neutral-950">
          <HugeiconsIcon icon={PlusIcon} />
        </GlassButton>
      </Row>

      {/* Un botón que mantienes presionado y arrastras sigue un poco al puntero;
          `pull={false}` lo deja en su lugar. */}
      <Row prop="pull">
        <GlassButton size="lg" material="tinted" className="bg-neutral-900 text-white dark:bg-white dark:text-neutral-900">
          Presiona y arrastra
        </GlassButton>
        <GlassButton size="lg" pull={false}>
          Se queda quieto
        </GlassButton>
      </Row>
    </div>
  )
}
