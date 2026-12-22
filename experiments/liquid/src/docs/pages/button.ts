import type { PageBody } from '../catalog'

// Texto de Liquid Glass UI (src/docs/content.ts del repositorio original), traducido al español.
const page: PageBody = {
  "description": "Un botón hecho de vidrio. El vidrio transparente dobla la página que tiene detrás; el vidrio teñido toma tu color de fondo.",
  "blocks": [
    {
      "type": "when",
      "use": [
        "Una sola acción: un llamado a la acción, un botón de una barra de herramientas, un enlace que parece botón.",
        "Vidrio transparente sobre imágenes o color, donde se nota cómo dobla lo que tiene detrás."
      ],
      "avoid": [
        "Una acción asíncrona cuyo resultado debe verse en el botón: usa GlassActionButton.",
        "Elegir entre opciones: usa GlassTabs.",
        "Todos los botones de un formulario denso: guarda el vidrio para la acción que importa."
      ]
    },
    {
      "type": "install",
      "item": "button"
    },
    {
      "type": "note",
      "text": "Por dentro, el botón es el de UI SDK, así que Button necesita `@ui-sdk/core` y `@ui-sdk/react`. Si `onClick` devuelve una promesa, el botón queda pendiente hasta que termine: ignora que lo vuelvan a presionar y se lo hace saber a los lectores de pantalla. El comando de instalación agrega los dos paquetes en la versión exacta con la que se construyó: UI SDK está en beta y su API todavía puede cambiar."
    },
    {
      "type": "h",
      "text": "Uso"
    },
    {
      "type": "code",
      "title": "app.tsx",
      "code": "import { GlassButton } from '@/components/liquid-glass'\n\n<GlassButton>Comenzar</GlassButton>\n<GlassButton material=\"tinted\" className=\"bg-sky-500 text-white\">Guardar</GlassButton>\n<GlassButton asChild>\n  <Link href=\"/docs\">Lee la documentación</Link>\n</GlassButton>"
    },
    {
      "type": "h",
      "text": "Ejemplos"
    },
    {
      "type": "demo",
      "id": "glass-button-props",
      "title": "Todas las props, lado a lado"
    },
    {
      "type": "p",
      "text": "Una fila por prop, con sus valores uno junto a otro: `material` (vidrio transparente y tres colores de vidrio teñido), `tint` en cinco pasos de 0 a 1 sobre un color plano, los cuatro valores de `size`, `icon` con `iconPosition`, y `pull`. Los botones de una fila están a 10 px: mantén presionado uno y arrástralo hacia su vecino, y los dos se funden en un solo cuerpo."
    },
    {
      "type": "demo",
      "id": "glass-button-tinted",
      "title": "Colores y tamaños del vidrio teñido"
    },
    {
      "type": "p",
      "text": "Colorea el vidrio teñido con una clase normal, como `bg-sky-500`; el vidrio se pinta de ese color y le agrega luz y sombra. Una clase `border-*` se convierte en el borde del vidrio."
    },
    {
      "type": "demo",
      "id": "glass-button-link",
      "title": "Como enlace (asChild)"
    },
    {
      "type": "p",
      "text": "Con `asChild`, el vidrio va en tu único elemento hijo en lugar de en un `<button>`: un `<a>`, un `<Link>` de Next.js, un `<Link>` de TanStack Router. Tu elemento conserva sus propias props y su navegación."
    },
    {
      "type": "demo",
      "id": "glass-button-scrim",
      "title": "Sobre color, con un velo"
    },
    {
      "type": "p",
      "text": "El vidrio transparente vuelve a pintar lo que tiene detrás: colores de fondo, degradados e imágenes, `<img>` y `<video>` tal como los recorta la página (`object-fit`), texto, íconos SVG en línea y el desenfoque de fondo, en su orden de apilamiento. No se pintan las sombras, `::before`/`::after` ni los degradados cónicos."
    },
    {
      "type": "note",
      "text": "Una imagen de otro origen tiene que servirse con cabeceras CORS (los CDN de imágenes suelen enviarlas): el vidrio la vuelve a pedir con CORS y la deja fuera si el servidor se niega."
    },
    {
      "type": "demo",
      "id": "glass-button-corners",
      "title": "Esquinas cuadradas"
    },
    {
      "type": "p",
      "text": "El vidrio toma las esquinas del elemento sobre el que está. Agrega una clase `rounded-*` y la lente, su borde y su sombra la siguen; la curvatura queda igual de profunda que en una píldora."
    },
    {
      "type": "demo",
      "id": "glass-button-pull",
      "title": "Presiona y arrastra (pull)"
    },
    {
      "type": "p",
      "text": "Si el puntero mantiene presionado el botón y se aleja, se lo lleva consigo. El botón lo sigue un poco, como sujeto por una liga (10 px como máximo en un botón ancho), se estira a lo largo del arrastre, se adelgaza a lo ancho y regresa como un gel cuando lo sueltas. Un botón de hasta 72 px lo sigue desde el punto donde se presionó; uno más ancho sólo se mueve cuando el puntero ya rebasó su borde. Viene activado por defecto (`pull={false}` deja el botón en su lugar); con movimiento reducido, el botón también se queda en su lugar. Si lo sueltas fuera del botón, no se hace clic, como en cualquier botón."
    },
    {
      "type": "p",
      "text": "Dos botones que se acercan se funden en un solo cuerpo, como dos gotas de líquido: arrastra el botón redondo hacia el ancho, en la demo de arriba. Cuando están al alcance, los lados que se dan la cara se inclinan uno hacia el otro; más cerca aún se forma un puente, que se adelgaza y se rompe al separarse. Empiezan a fundirse cuando el espacio entre ellos baja de 6 px y se unen por debajo de la mitad (`COHESION` en `engine.ts`). Ya unidos, mantén presionado uno y parte de su luz pasa al otro. Todos los botones del kit lo hacen, incluidos Action Button y Button Group; una tarjeta, un menú o una lente nunca se funden."
    },
    {
      "type": "note",
      "text": "Velocidad: el kit tiene dos, Normal y Rápido. Rápido usa los tiempos de Emil Kowalski; Normal es la velocidad con la que se hizo el vidrio. Ponla en un solo componente con `tempo`, o para toda la página de una vez con `setGlassTempo('quick')`; la prop manda sobre la página. No hay nada extra que instalar."
    },
    {
      "type": "h",
      "text": "Referencia de la API"
    },
    {
      "type": "props",
      "rows": [
        {
          "name": "tempo",
          "type": "'default' | 'quick'",
          "default": "'default'",
          "description": "En `GlassButton`, con `quick` la etiqueta cambia en 250 ms en lugar de unos 400 (los tiempos de Emil Kowalski). Si se omite: el tempo de la página (`setGlassTempo`) o, si no hay, `default`, la velocidad con la que se hizo."
        },
        {
          "name": "material",
          "type": "'clear' | 'tinted'",
          "default": "'clear'",
          "description": "El vidrio transparente dobla la página; el teñido usa el color de fondo."
        },
        {
          "name": "size",
          "type": "'sm' | 'md' | 'lg' | 'xl'",
          "default": "'md'",
          "description": "Altura de 32, 40, 48 o 64 px."
        },
        {
          "name": "icon",
          "type": "ReactNode",
          "description": "Un elemento de ícono (por ejemplo, un ícono de Hugeicons)."
        },
        {
          "name": "iconPosition",
          "type": "'start' | 'end'",
          "default": "'end'",
          "description": "De qué lado va el ícono."
        },
        {
          "name": "tint",
          "type": "number",
          "default": "0.6",
          "description": "Sólo vidrio transparente: cuánto tinte cubre el fondo (0–1)."
        },
        {
          "name": "asChild",
          "type": "boolean",
          "default": "false",
          "description": "Pone el vidrio en el único elemento hijo en lugar de un `<button>`."
        },
        {
          "name": "pull",
          "type": "boolean",
          "default": "true",
          "description": "Presiona y arrastra: el botón sigue un poco al puntero, se estira a lo largo del arrastre y regresa al soltarlo."
        },
        {
          "name": "…rest",
          "type": "atributos de <button>",
          "description": "Se pasan al botón: `onClick`, `disabled`, `type`, y `pendingAnnouncement` y `focusableWhenDisabled` de UI SDK."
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
        "Un `<button>` de verdad (o tu propio elemento con `asChild`): el foco, Enter y Espacio funcionan como siempre.",
        "El canvas del vidrio es `aria-hidden`; sólo se anuncia tu etiqueta.",
        "Los botones de sólo ícono necesitan un `aria-label`."
      ]
    }
  ]
}

export default page
