import { HugeiconsIcon } from '@hugeicons/react'
import { CropIcon, Cursor01Icon, Layers01Icon, TextIcon } from '@hugeicons/core-free-icons'
import { useState } from 'react'

import { GlassTabs } from '@/components/liquid-glass'

const tools = {
  select: { title: 'Mover', hint: 'Mueve, alinea y cambia el tamaño de las capas' },
  crop: { title: 'Recortar', hint: 'Recorta el marco a 16:9 o a 4:5' },
  text: { title: 'Texto', hint: 'Agrega un título o un pie de foto' },
  layers: { title: 'Capas', hint: 'Agrupa, enmascara y reordena' },
}

// `orientation="vertical"` apila las opciones y la lente se arrastra de arriba abajo (también con
// las flechas ↑ y ↓). En un celular angosto, la tarjeta de al lado se encoge para que todo quepa.
export default function Demo() {
  const [tool, setTool] = useState<keyof typeof tools>('select')
  const { title, hint } = tools[tool]
  return (
    <div className="flex w-full max-w-sm items-center justify-center gap-5 sm:gap-8">
      <GlassTabs
        aria-label="Herramientas"
        orientation="vertical"
        size="lg"
        value={tool}
        onValueChange={setTool}
        options={[
          { value: 'select', label: tools.select.title, icon: <HugeiconsIcon icon={Cursor01Icon} /> },
          { value: 'crop', label: tools.crop.title, icon: <HugeiconsIcon icon={CropIcon} /> },
          { value: 'text', label: tools.text.title, icon: <HugeiconsIcon icon={TextIcon} /> },
          { value: 'layers', label: tools.layers.title, icon: <HugeiconsIcon icon={Layers01Icon} /> },
        ]}
      />
      <div className="min-w-0 flex-1 rounded-2xl bg-black/[0.04] p-4 sm:w-44 sm:flex-none dark:bg-white/[0.06]">
        <p className="text-sm font-semibold text-neutral-900 dark:text-white">{title}</p>
        <p className="mt-1 text-xs leading-relaxed text-pretty text-neutral-500 dark:text-neutral-400">{hint}</p>
      </div>
    </div>
  )
}
