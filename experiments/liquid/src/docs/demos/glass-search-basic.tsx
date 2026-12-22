import { HugeiconsIcon } from '@hugeicons/react'
import { Folder01Icon, LayoutGridIcon, UsersIcon, ZapIcon } from '@hugeicons/core-free-icons'
import { useState } from 'react'

import { GlassSearch, type GlassSearchLayer } from '@/components/liquid-glass/glass-search'

const files = ['Aguinaldo y gastos.xlsx', 'Junta del viernes.md', 'Libros por leer.md', 'Plan de posadas.md', 'Recetas de la abuela.pdf', 'Viaje a Oaxaca.pdf']

const layers: GlassSearchLayer[] = [
  {
    value: 'apps',
    label: 'Aplicaciones',
    icon: <HugeiconsIcon icon={LayoutGridIcon} />,
    items: [
      { value: 'seismic-alert', label: 'Alerta sísmica', keywords: ['sismo', 'temblor'] },
      { value: 'calendar', label: 'Calendario', keywords: ['agenda'] },
      { value: 'weather', label: 'Clima', keywords: ['lluvia', 'pronóstico'] },
      { value: 'maps', label: 'Mapas' },
      { value: 'metro', label: 'Metro CDMX', keywords: ['transporte', 'metrobús'] },
      { value: 'notes', label: 'Notas' },
    ],
  },
  {
    value: 'files',
    label: 'Archivos',
    icon: <HugeiconsIcon icon={Folder01Icon} />,
    // Una capa que tarda: responde medio segundo después, y entonces sus resultados se suman a la lista.
    search: (query, signal) =>
      new Promise((resolve) => {
        const id = setTimeout(() => resolve(files.filter((name) => name.toLowerCase().includes(query.toLowerCase())).map((name) => ({ value: name, label: name, description: 'Documentos' }))), 500)
        signal.addEventListener('abort', () => clearTimeout(id))
      }),
  },
  {
    value: 'people',
    label: 'Personas',
    icon: <HugeiconsIcon icon={UsersIcon} />,
    items: [
      { value: 'benito', label: 'Benito Juárez', description: 'Benemérito de las Américas' },
      { value: 'leona', label: 'Leona Vicario', description: 'Benemérita Madre de la Patria' },
      { value: 'hidalgo', label: 'Miguel Hidalgo', description: 'Padre de la Patria' },
      { value: 'sor-juana', label: 'Sor Juana Inés de la Cruz', description: 'La Décima Musa' },
    ],
  },
  {
    value: 'actions',
    label: 'Acciones',
    icon: <HugeiconsIcon icon={ZapIcon} />,
    items: [
      { value: 'new-note', label: 'Nueva nota', keywords: ['crear', 'escribir'] },
      { value: 'donate', label: 'Donar $100 MXN', keywords: ['donativo', 'caridad', 'ayuda'] },
      { value: 'mute', label: 'Silenciar en juntas', keywords: ['silencio', 'no molestar'] },
      { value: 'night', label: 'Modo nocturno', keywords: ['oscuro'] },
    ],
  },
]

const COLS = 13
const ROWS = 7

/** 1 alrededor del centro de la cuadrícula, bajando hasta 0 en su borde. */
const fade = (col: number, row: number) => {
  const distance = Math.hypot((col - (COLS - 1) / 2) / (COLS / 2), (row - (ROWS - 1) / 2) / (ROWS / 2))
  return Math.min(1, Math.max(0, (1 - distance) / 0.45))
}

// Haz clic en el campo y espera: sus capas brotan del extremo como gotas. Escribe «n» y se funden
// de regreso, la mejor coincidencia completa el texto y el campo crece hacia abajo hasta abarcar
// los resultados; la capa Archivos responde un momento después y los chips se alinean. Presiona
// una gota o un chip para buscar sólo en esa capa; elige un resultado y el campo se vacía.
// `empty` es lo que se muestra cuando nada coincide: el kit lo trae en inglés, así que aquí va en
// el idioma de la página.
// Detrás, sólo la cuadrícula fina de la demo de Button sobre el color de la propia página,
// centrada en el campo: DOM simple, cada celda dibuja su propia línea superior e izquierda, más
// tenue hacia el borde.
export default function Demo() {
  const [opened, setOpened] = useState<string | null>(null)
  return (
    <div className="relative isolate flex h-[30rem] w-full max-w-xl items-center justify-center">
      <div aria-hidden className="absolute top-1/2 left-1/2 -z-10 grid -translate-x-1/2 -translate-y-1/2 grid-cols-[repeat(13,40px)]">
        {Array.from({ length: COLS * ROWS }, (_, i) => (
          <span key={i} className="relative size-10" style={{ opacity: fade(i % COLS, Math.floor(i / COLS)) }}>
            <span className="absolute inset-x-0 top-0 h-px bg-black/10 dark:bg-white/10" />
            <span className="absolute inset-y-0 left-0 w-px bg-black/10 dark:bg-white/10" />
          </span>
        ))}
      </div>
      {/* Tres resultados a la vez: la lista no se sale del ejemplo. */}
      <GlassSearch label="Buscar" placeholder={opened ? `Abriste ${opened}. Busca de nuevo` : 'Buscar'} layers={layers} limit={3} empty="Sin resultados" className="w-full max-w-md" onAction={(item) => setOpened(item.label)} />
    </div>
  )
}
