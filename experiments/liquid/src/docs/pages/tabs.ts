import type { PageBody } from '../catalog'

// Texto de Liquid Glass UI (src/docs/content.ts del repositorio original), traducido al español.
const page: PageBody = {
  "description": "Un control segmentado cuya selección viaja como una lente de vidrio.",
  "blocks": [
    {
      "type": "when",
      "use": [
        "Cambiar de vista o de periodo en el mismo lugar: Día / Semana / Mes, Lista / Cuadrícula.",
        "De dos a cinco opciones cortas."
      ],
      "avoid": [
        "Navegar entre páginas: usa enlaces.",
        "Listas largas de opciones: usa un selector (Select)."
      ]
    },
    {
      "type": "install",
      "item": "tabs"
    },
    {
      "type": "note",
      "text": "El comportamiento (un solo lugar en el orden de tabulación, las flechas del teclado y un botón de radio oculto por opción para los formularios) viene del control segmentado de UI SDK, así que Tabs necesita `@ui-sdk/core` y `@ui-sdk/react`. El comando de instalación los agrega en la versión exacta con la que se construyó: UI SDK está en beta y su API todavía puede cambiar."
    },
    {
      "type": "h",
      "text": "Uso"
    },
    {
      "type": "code",
      "title": "app.tsx",
      "code": "import { GlassTabs } from '@/components/liquid-glass'\n\nconst [view, setView] = useState('week')\n\n<GlassTabs\n  aria-label=\"Periodo\"\n  value={view}\n  onValueChange={setView}\n  options={[\n    { value: 'day', label: 'Día' },\n    { value: 'week', label: 'Semana' },\n  ]}\n/>"
    },
    {
      "type": "h",
      "text": "Ejemplos"
    },
    {
      "type": "demo",
      "id": "glass-tabs-icons",
      "title": "Con íconos"
    },
    {
      "type": "demo",
      "id": "glass-tabs-vertical",
      "title": "Vertical"
    },
    {
      "type": "p",
      "text": "`orientation=\"vertical\"` apila los segmentos y gira la lente para que se arrastre de arriba abajo (`ArrowUp` / `ArrowDown` pasan de uno a otro). `GlassLens` también sigue por su cuenta `aria-orientation=\"vertical\"` o una columna de opciones."
    },
    {
      "type": "p",
      "text": "Cuando cambia la selección, el resaltado deja su opción, se vuelve vidrio transparente que dobla las etiquetas por las que pasa y se asienta otra vez como una píldora plana. Mantén presionado y el vidrio se abre justo donde presionas: sobre la opción seleccionada, la lente se abre en su lugar; sobre otra, el vidrio crece desde el punto presionado mientras el resaltado se desvanece, y se asienta ahí cuando sueltas. Arrástralo y suéltalo para elegir."
    },
    {
      "type": "h",
      "text": "Tu propio marcado"
    },
    {
      "type": "p",
      "text": "¿Ya tienes pestañas (Radix Tabs, tu propio grupo de botones de radio)? Ponles la lente con `GlassLens`, que viene con GlassTabs:"
    },
    {
      "type": "list",
      "items": [
        "El contenedor lleva `relative isolate` y `<GlassLens value={value} />` es su primer hijo.",
        "Las opciones llevan `role=\"radio\"` o `role=\"tab\"` (Radix Tabs funciona tal cual).",
        "La opción seleccionada contiene el resaltado en reposo, marcado con `data-glass-highlight`. Su color de fondo es el color de la lente y sus esquinas son las de la lente: con `rounded-full` viaja como una píldora; con `rounded-lg`, como un rectángulo redondeado.",
        "Oculta el resaltado mientras la lente se mueve: `[[data-glass-moving]_&]:opacity-0`.",
        "Bajo la lente, una etiqueta se ve en el color de la selección, recortada con la forma del vidrio; mientras la lente está lejos de la etiqueta seleccionada, dale su color de no seleccionada con `[[data-glass-traveling]_&]:…`, y no pongas transiciones de color en las etiquetas."
      ]
    },
    {
      "type": "h",
      "text": "Referencia de la API"
    },
    {
      "type": "props",
      "rows": [
        {
          "name": "options",
          "type": "{ value, label, icon?, aria-label? }[]",
          "description": "Los segmentos."
        },
        {
          "name": "value",
          "type": "string | null",
          "description": "El valor seleccionado (controlado)."
        },
        {
          "name": "onValueChange",
          "type": "(value) => void",
          "description": "Se llama con el valor nuevo."
        },
        {
          "name": "aria-label",
          "type": "string",
          "description": "Obligatorio: nombra el grupo para los lectores de pantalla."
        },
        {
          "name": "name",
          "type": "string",
          "description": "Envía el valor seleccionado con este nombre junto con el formulario que lo contiene."
        },
        {
          "name": "size",
          "type": "'sm' | 'md' | 'lg'",
          "default": "'md'",
          "description": "Altura del segmento: 28, 32 o 40 px."
        },
        {
          "name": "orientation",
          "type": "'horizontal' | 'vertical'",
          "default": "'horizontal'",
          "description": "Uno al lado del otro o apilados."
        },
        {
          "name": "highlightClassName",
          "type": "string",
          "default": "'bg-white dark:bg-neutral-700'",
          "description": "Clases de la píldora en reposo; su fondo es el color de la lente."
        },
        {
          "name": "GlassLens value",
          "type": "string | number | null",
          "description": "Con tu propio marcado: el valor seleccionado; cualquier cambio mueve la lente."
        },
        {
          "name": "GlassLens orientation",
          "type": "'horizontal' | 'vertical'",
          "description": "El eje del arrastre. Si no lo das, sigue `aria-orientation` o la forma en que están acomodadas las opciones."
        },
        {
          "name": "GlassLens disabled",
          "type": "boolean",
          "default": "false",
          "description": "Sin lente: el resaltado simplemente salta."
        }
      ]
    },
    {
      "type": "h",
      "text": "Accesibilidad"
    },
    {
      "type": "list",
      "items": [
        "Patrón radiogroup: un solo lugar en el orden de tabulación, y las flechas mueven la selección.",
        "Las opciones de sólo ícono llevan cada una un `aria-label`.",
        "Con movimiento reducido, la píldora simplemente salta."
      ]
    }
  ]
}

export default page
