import type { PageBody } from '../catalog'

// Texto de Liquid Glass UI (src/docs/content.ts del repositorio original), traducido al español.
const page: PageBody = {
  "description": "Una superficie pequeña en la que se despliega su botón, justo donde está: el botón suelta su etiqueta, su vidrio crece sobre él hasta ser el popover y se asienta, y al cerrarse se vuelve a plegar.",
  "blocks": [
    {
      "type": "when",
      "use": [
        "Un poco más sobre un control, o unas cuantas opciones para él, sin salir de la página: la hora de un recordatorio, un color, un campo corto.",
        "Contenido que pertenece al botón y que debe salir de él y volver a entrar."
      ],
      "avoid": [
        "Una lista simple de acciones: usa Dropdown Menu. Elegir un valor para un formulario: usa Select.",
        "Una pista que aparece al pasar el puntero: el botón se oculta mientras el popover está fuera, así que hay que presionarlo."
      ]
    },
    {
      "type": "install",
      "item": "popover"
    },
    {
      "type": "note",
      "text": "El comportamiento (la capa superior, la posición, el foco, Esc, presionar afuera, ARIA) viene de UI SDK, así que Popover necesita `@ui-sdk/core` y `@ui-sdk/react`. El comando de instalación los agrega en la versión exacta con la que se construyó: UI SDK está en beta y su API todavía puede cambiar."
    },
    {
      "type": "h",
      "text": "Uso"
    },
    {
      "type": "code",
      "title": "app.tsx",
      "code": "import {\n  GlassPopover,\n  GlassPopoverClose,\n  GlassPopoverContent,\n  GlassPopoverTitle,\n  GlassPopoverTrigger,\n} from '@/components/liquid-glass/glass-popover'\n\n<GlassPopover>\n  <GlassPopoverTrigger>Recordarme</GlassPopoverTrigger>\n  <GlassPopoverContent>\n    <GlassPopoverTitle>Recordarme</GlassPopoverTitle>\n    <GlassPopoverClose onClick={() => remind('hour')}>En una hora</GlassPopoverClose>\n    <GlassPopoverClose onClick={() => remind('tomorrow')}>Mañana en la mañana</GlassPopoverClose>\n  </GlassPopoverContent>\n</GlassPopover>"
    },
    {
      "type": "p",
      "text": "El popover se asienta alrededor del botón, con el botón en medio (`over=\"edge\"`, en cambio, lo hace crecer desde el borde del propio botón, hacia abajo a menos que `side` diga otra cosa). Alrededor del botón se queda donde está en lugar de cambiar de lado, así que mantén el botón lejos de la parte superior e inferior de la pantalla. Al abrirse, la etiqueta se va y una superficie sale del botón, con su propio vidrio esmerilado desde el primer cuadro; su propio peso la lanza un poco y sube a su lugar desde abajo (`from=\"top\"` en `GlassPopover`: baja desde arriba), llega un poco más allá de su tamaño y se asienta, y sus esquinas son lo último en llegar. El contenido está adentro desde el principio, se mueve con el vidrio en ambos sentidos, y aparece y se vuelve nítido conforme llega el vidrio. La luz que se enciende al presionar crece con la superficie y alcanza el contenido, y la sombra la acompaña. El cierre es un movimiento propio, más tranquilo: primero se desvanece el contenido, la superficie se desliza de regreso al botón y frena al llegar, y el botón se hincha un poco al recibirla mientras su etiqueta vuelve letra por letra. Presionar una parte Close ilumina la superficie en ese punto, y esa luz entra al botón con ella y ahí se apaga. Mientras está fuera, el botón se oculta, así que se cierra al presionar afuera, con Esc o con una parte Close."
    },
    {
      "type": "h",
      "text": "Una superficie propia"
    },
    {
      "type": "p",
      "text": "El movimiento es la segunda forma de salir de `GlassPopup`, y no está atado a un popover. Para una superficie propia, `useGlassPopup({ opening: 'morph' })` convierte cualquier control en lo que abre (un menú, por ejemplo); la superficie debe quedar sobre su control, así que dale a su contenido un `sideOffset` negativo, igual a la altura del control:"
    },
    {
      "type": "code",
      "title": "menu.tsx",
      "code": "import { GlassPopupAnchor, GlassPopupSurface, useGlassPopup } from '@/components/liquid-glass'\n\nconst popup = useGlassPopup({ opening: 'morph' })\n\n<MenuTrigger data-glass-host className=\"rounded-full px-5 h-12 bg-white/60 dark:bg-white/10\">\n  <GlassPopupAnchor popup={popup} />\n  <span>Acciones</span>\n</MenuTrigger>\n<MenuContent data-glass-popup data-glass-skip sideOffset={-48} className=\"rounded-3xl p-1.5\">\n  <GlassPopupSurface popup={popup} />\n  <div data-glass-list>\n    <MenuItem>Cambiar nombre</MenuItem>\n    <MenuItem>Duplicar</MenuItem>\n  </div>\n</MenuContent>"
    },
    {
      "type": "list",
      "items": [
        "Lo que viaja con el vidrio es el elemento marcado con `data-glass-list` (o `role=\"menu\"` / `role=\"listbox\"`) dentro del contenido: envuelve tu contenido en uno.",
        "El control conserva su lugar mientras la superficie está fuera, con su etiqueta oculta: ahora es la superficie.",
        "La superficie toma sus esquinas de la propia clase `rounded-*` del contenido."
      ]
    },
    {
      "type": "note",
      "text": "Velocidad: la vista previa de arriba tiene un interruptor Normal / Rápido. Rápido usa los tiempos de Emil Kowalski; Normal es la velocidad con la que se hizo el vidrio. Ponla en un solo componente con `tempo`, o para toda la página de una vez con `setGlassTempo('quick')`; la prop manda sobre la página. No hay nada extra que instalar."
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
          "description": "En `GlassPopover`, con `quick` se abre en 250 ms y se cierra en 200 (los tiempos de Emil Kowalski): el mismo movimiento, más rápido. Si se omite: el tempo de la página (`setGlassTempo`) o, si no hay, `default`, la velocidad con la que se hizo."
        },
        {
          "name": "open / defaultOpen / onOpenChange",
          "type": "boolean / boolean / (open: boolean) => void",
          "description": "En `GlassPopover`: controla tú el popover o deja que maneje su propio estado."
        },
        {
          "name": "modal",
          "type": "boolean | 'trap-focus'",
          "default": "false",
          "description": "`false` deja la página utilizable, y el popover se cierra si el foco sale de él; `true` vuelve inerte la página."
        },
        {
          "name": "GlassPopoverTrigger className",
          "type": "string",
          "description": "Clases para el botón: por defecto mide 3rem de alto y lleva el vidrio de Button. Cualquier altura funciona: el popover la sigue."
        },
        {
          "name": "from",
          "type": "'bottom' | 'top'",
          "default": "'bottom'",
          "description": "En `GlassPopover`: por dónde llega el popover a su lugar. `bottom`: el botón sale lanzado hacia arriba y el popover sube desde abajo. `top`: el botón sale lanzado hacia abajo y el popover baja desde arriba."
        },
        {
          "name": "GlassPopoverContent over",
          "type": "'center' | 'edge'",
          "default": "'center'",
          "description": "Dónde queda sobre el botón: a su alrededor, con el botón en medio, o desde el borde del propio botón."
        },
        {
          "name": "GlassPopoverContent side / align",
          "type": "'top' | 'bottom' / 'start' | 'center' | 'end'",
          "default": "'bottom' / 'center'",
          "description": "`side`, con `over=\"edge\"`: hacia dónde crece desde el botón (abajo o arriba); cambia de lado cuando no hay espacio. `align`: cómo se alinea con el botón."
        },
        {
          "name": "GlassPopoverContent sideOffset",
          "type": "number",
          "description": "Colócalo tú. Si se omite, el popover queda sobre el botón como indique `over`."
        },
        {
          "name": "GlassPopoverContent className",
          "type": "string",
          "description": "Clases para el popover: por defecto, `w-72`, `rounded-[26px]` y `p-4`."
        },
        {
          "name": "GlassPopoverTitle / GlassPopoverDescription",
          "type": "className",
          "description": "Nombran el popover y dicen para qué sirve."
        },
        {
          "name": "GlassPopoverClose variant",
          "type": "'quiet' | 'solid'",
          "default": "'quiet'",
          "description": "Un botón suave en el tono del propio popover, o la acción principal. Cierra el popover; `onClick` se ejecuta al mismo tiempo."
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
        "Un botón con `aria-expanded` que abre un `dialog` nombrado por su título.",
        "El foco entra al popover cuando se abre. Esc, presionar afuera, que el foco salga y cualquier parte Close lo cierran, y el foco regresa al botón.",
        "Un botón que sólo tiene ícono necesita un `aria-label`.",
        "Con movimiento reducido, el popover se abre y se cierra al instante. Sin WebGL2 es un panel esmerilado simple."
      ]
    }
  ]
}

export default page
