import { HugeiconsIcon } from '@hugeicons/react'
import { ChevronDownIcon, CopyIcon, GitBranchIcon } from '@hugeicons/core-free-icons'

import { GlassButtonGroup, GlassButtonGroupItem, GlassButtonGroupSeparator, GlassButtonGroupText } from '@/components/liquid-glass'

// El vidrio toma la propia clase de fondo del grupo. Arriba: un botón dividido, la acción
// principal y sus opciones en un solo cuerpo. Abajo: texto que no es un botón, y los tres tamaños.
export default function Demo() {
  return (
    <div className="flex flex-col items-center gap-10">
      <div className="flex flex-wrap items-center justify-center gap-4">
        <GlassButtonGroup size="lg" className="bg-blue-600 text-white">
          <GlassButtonGroupItem>Seguir</GlassButtonGroupItem>
          <GlassButtonGroupSeparator />
          <GlassButtonGroupItem aria-label="Opciones para seguir">
            <HugeiconsIcon icon={ChevronDownIcon} />
          </GlassButtonGroupItem>
        </GlassButtonGroup>
        <GlassButtonGroup size="lg" className="bg-neutral-900 text-white dark:bg-white dark:text-neutral-900">
          <GlassButtonGroupText>
            <HugeiconsIcon icon={GitBranchIcon} />
            main
          </GlassButtonGroupText>
          <GlassButtonGroupSeparator />
          <GlassButtonGroupItem>
            <HugeiconsIcon icon={CopyIcon} />
            Copiar
          </GlassButtonGroupItem>
        </GlassButtonGroup>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-4">
        {(['sm', 'md', 'lg'] as const).map((size) => (
          <GlassButtonGroup key={size} size={size} className="bg-emerald-600 text-white">
            <GlassButtonGroupItem>Cortar</GlassButtonGroupItem>
            <GlassButtonGroupItem>Copiar</GlassButtonGroupItem>
            <GlassButtonGroupItem>Pegar</GlassButtonGroupItem>
          </GlassButtonGroup>
        ))}
      </div>
    </div>
  )
}
