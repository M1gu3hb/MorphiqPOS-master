import type { PageBody } from '../catalog'

// Texto de Liquid Glass UI (src/docs/content.ts del repositorio original), traducido al español.
const page: PageBody = {
  "description": "Una tarjeta de vidrio esmerilado. Tu contenido va encima; su superficie desenfoca y tiñe lo que tiene detrás para que el texto se siga leyendo, y su borde lo atrae hacia el centro.",
  "blocks": [
    {
      "type": "when",
      "use": [
        "Una superficie pequeña de contenido sobre color, imágenes o movimiento: un widget, una tarjeta de «Reproduciendo», un resumen.",
        "Una o dos tarjetas, cuando lo que tienen detrás forma parte del diseño."
      ],
      "avoid": [
        "Textos largos y formularios: el fondo se transparenta. Usa una tarjeta simple.",
        "Una tarjeta sobre un fondo plano: no hay nada que doblar.",
        "Una sola acción en la que se hace clic: usa GlassButton."
      ]
    },
    {
      "type": "install",
      "item": "card"
    },
    {
      "type": "h",
      "text": "Uso"
    },
    {
      "type": "code",
      "title": "app.tsx",
      "code": "import { GlassCard } from '@/components/liquid-glass'\n\n<GlassCard className=\"w-64 p-5\">\n  <p className=\"font-semibold\">Miércoles</p>\n  <p className=\"text-sm opacity-60\">Revisión de diseño · 10:00</p>\n</GlassCard>\n\n// Algo se mueve detrás: vuelve a pintar lo que dobla en cada cuadro.\n<GlassCard live className=\"size-44 p-4\">…</GlassCard>\n\n// Vidrio más transparente: sin esmerilado y con menos tinte.\n<GlassCard blur={0} tint={0.3} className=\"w-64 p-5\">…</GlassCard>"
    },
    {
      "type": "h",
      "text": "Ejemplos"
    },
    {
      "type": "demo",
      "id": "glass-card-widgets",
      "title": "Widgets sobre un fondo de pantalla"
    },
    {
      "type": "p",
      "text": "Sobre un fondo quieto, como este fondo de pantalla, la tarjeta no necesita `live`. Como todo el vidrio del kit, sólo se vuelve a pintar cuando algo cambia, y en reposo no dibuja nada. Activa `live` sólo cuando hay contenido que se mueve detrás de la tarjeta, como las filas de color de arriba: entonces la tarjeta dibuja cada cuadro mientras está en pantalla."
    },
    {
      "type": "p",
      "text": "El borde atrae lo que hay detrás hacia el centro de la tarjeta, un 6.5% del área visible, y el efecto se desvanece rápido, cerca de la orilla, así que el texto y el color se estiran a lo largo del borde. Después, la superficie esmerila esa imagen doblada con un desenfoque de 3 px (`blur`), hace sus colores 1.5 veces más vivos y la cubre con un tinte (`tint`): 85% de blanco en una página clara y 62% de un gris oscuro en una página oscura. En una página clara, el vidrio no dibuja ninguna línea en su orilla; en una oscura, lleva una línea blanca muy fina a lo largo del borde. No hay dispersión de color ni brillo, sólo una sombra suave. A diferencia de un botón, la tarjeta se queda quieta bajo el puntero: sostiene contenido, no se hincha. El tamaño y el relleno salen de tus clases, y el vidrio toma las esquinas de la tarjeta: `rounded-[28px]` por defecto, o cualquier clase `rounded-*` para cambiarlas. El texto sobre vidrio transparente sigue el tono que termina teniendo el vidrio (`data-glass-tone`), así que se lee sobre fondos claros y oscuros. Para una tarjeta de color, usa `material=\"tinted\"` con una clase `bg-*`."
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
          "type": "ReactNode",
          "description": "El contenido de la tarjeta."
        },
        {
          "name": "material",
          "type": "'clear' | 'tinted'",
          "default": "'clear'",
          "description": "El vidrio transparente dobla lo que hay detrás; el teñido usa el color de fondo."
        },
        {
          "name": "tint",
          "type": "number",
          "default": "0.85 / 0.62",
          "description": "Sólo vidrio transparente: cuánto tinte cubre el fondo (0–1): blanco en una página clara (0.85) y un gris oscuro en una oscura (0.62). El valor que pongas se aplica a las dos."
        },
        {
          "name": "blur",
          "type": "number",
          "default": "3",
          "description": "Sólo vidrio transparente: cuánto se esmerila el fondo, en px como `blur()` de CSS. Con `0` se ve nítido."
        },
        {
          "name": "live",
          "type": "boolean",
          "default": "false",
          "description": "Vuelve a pintar el fondo en cada cuadro, para contenido que se mueve detrás de la tarjeta."
        },
        {
          "name": "className",
          "type": "string",
          "description": "Tamaño, relleno, esquinas (`rounded-*`) y, en vidrio teñido, color (`bg-*`)."
        },
        {
          "name": "…rest",
          "type": "atributos de <div>",
          "description": "Se pasan al `<div>` (`role`, `aria-label`, `onClick`…)."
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
        "Es un `<div>` simple: cuando la tarjeta representa una sola cosa, ponle nombre (`role=\"group\"` con un `aria-label`).",
        "El canvas del vidrio es `aria-hidden`; sólo se lee tu contenido.",
        "El contenido que se mueve detrás debe respetar el movimiento reducido: las filas de arriba se detienen."
      ]
    }
  ]
}

export default page
