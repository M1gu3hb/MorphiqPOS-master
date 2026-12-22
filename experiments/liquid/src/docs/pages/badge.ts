import type { PageBody } from '../catalog'

// Texto de Liquid Glass UI (src/docs/content.ts del repositorio original), traducido al español.
const page: PageBody = {
  "description": "Una insignia pequeña de vidrio cuyo texto fluye a través de la lente.",
  "blocks": [
    {
      "type": "when",
      "use": [
        "Una palabra corta sobre una tarjeta o una pestaña: Nuevo, Beta, En vivo."
      ],
      "avoid": [
        "Cifras o estados que se deben leer de un vistazo: el texto está en movimiento.",
        "Varias en una misma pantalla: el movimiento compite."
      ]
    },
    {
      "type": "install",
      "item": "badge"
    },
    {
      "type": "h",
      "text": "Uso"
    },
    {
      "type": "code",
      "title": "app.tsx",
      "code": "import { GlassBadge } from '@/components/liquid-glass'\n\n<div className=\"relative\">\n  <Card />\n  <GlassBadge className=\"absolute -top-2 -right-2\">Nuevo</GlassBadge>\n</div>"
    },
    {
      "type": "h",
      "text": "Comportamiento"
    },
    {
      "type": "p",
      "text": "El texto se dibuja bajo el vidrio, así que el borde dobla las letras a su paso. Lo que haya detrás de la insignia se ve a través de ella, ligeramente desenfocado. Al pasar el puntero sobre el padre posicionado de la insignia, el texto fluye más rápido. Coloréala con `bg-*` y `text-*`. Con `tint` en 0.6 o menos, el vidrio cuenta como transparente y su borde refleja los colores de alrededor."
    },
    {
      "type": "h",
      "text": "Ejemplos"
    },
    {
      "type": "demo",
      "id": "glass-badge-colors",
      "title": "Tus colores"
    },
    {
      "type": "p",
      "text": "La insignia toma su color de sus propias clases: `bg-*` es el vidrio, `text-*` el texto que fluye a través de él y `dotColor` el cuadrito entre repeticiones. Pasar el puntero sólo acelera la insignia cuyo padre posicionado está bajo el puntero."
    },
    {
      "type": "demo",
      "id": "glass-badge-palette",
      "title": "Una paleta"
    },
    {
      "type": "p",
      "text": "Cualquier `bg-*` sirve como vidrio. Combínalo con un `text-*` que se lea encima (texto oscuro sobre ámbar, blanco sobre los demás) y con un `dotColor` de un tono distinto al del texto. Aquí están juntas sólo para compararlas: en un producto, usa una sola insignia por vista."
    },
    {
      "type": "demo",
      "id": "glass-badge-product",
      "title": "En un producto en oferta"
    },
    {
      "type": "p",
      "text": "Una insignia rosa cuelga de la esquina de la portada. La mitad queda sobre el amarillo y la otra mitad sobre la página, así que el vidrio muestra ambos."
    },
    {
      "type": "demo",
      "id": "glass-badge-dock",
      "title": "En un elemento del Dock"
    },
    {
      "type": "p",
      "text": "Pon la insignia dentro del botón y dale `relative` al botón: así la insignia naranja se acelera cuando pasas el puntero sobre ese elemento, no sobre todo el Dock."
    },
    {
      "type": "demo",
      "id": "glass-badge-tint",
      "title": "Vidrio más transparente sobre color"
    },
    {
      "type": "p",
      "text": "`tint` es cuánto del color de la insignia cubre lo que tiene detrás. Con el valor por defecto, `0.82`, la insignia se ve como un color sólido; bájalo sobre un fondo colorido y el fondo se ve en el vidrio, ligeramente desenfocado. `speed` es el ritmo en reposo, en vueltas por segundo. La insignia mide 64 px de ancho por defecto: ensánchala con una clase `w-*` para una palabra más larga."
    },
    {
      "type": "demo",
      "id": "glass-badge-inline",
      "title": "En línea, junto a una etiqueta"
    },
    {
      "type": "p",
      "text": "Sin una clase de posición, la insignia se acomoda en la línea como cualquier elemento en línea. Dale `relative` a la fila para que el texto se acelere al pasar el puntero sobre esa fila."
    },
    {
      "type": "h",
      "text": "Referencia de la API"
    },
    {
      "type": "props",
      "rows": [
        {
          "name": "children",
          "type": "string",
          "description": "El texto: una palabra corta."
        },
        {
          "name": "dotColor",
          "type": "string",
          "default": "currentColor",
          "description": "Color del separador entre repeticiones."
        },
        {
          "name": "speed",
          "type": "number",
          "default": "0.4",
          "description": "Vueltas por segundo en reposo."
        },
        {
          "name": "tint",
          "type": "number",
          "default": "0.82",
          "description": "Opacidad del color de la insignia sobre el fondo."
        },
        {
          "name": "className",
          "type": "string",
          "description": "Posición y color (`bg-*`, `text-*`)."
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
        "El texto se anuncia una sola vez, no en bucle.",
        "Con movimiento reducido, el texto se queda quieto y centrado."
      ]
    }
  ]
}

export default page
