import type { PageBody } from '../catalog'

// Texto de Liquid Glass UI (src/docs/content.ts del repositorio original), traducido al español.
const page: PageBody = {
  "description": "Un menú de acciones que brota del control que lo abre como un solo cuerpo de vidrio: un botón propio o todo un Button Group.",
  "blocks": [
    {
      "type": "when",
      "use": [
        "Unas cuantas acciones sobre una misma cosa, que no estorban hasta que se piden: Cambiar nombre, Duplicar, Eliminar.",
        "Lo que no cabe en un Button Group: los tres puntos al final."
      ],
      "avoid": [
        "Elegir un valor que queda seleccionado: usa Select.",
        "Dos o tres acciones que caben en pantalla: muéstralas en un Button Group.",
        "Varios en una misma pantalla: una lista que se estira es un momento; muchas son ruido."
      ]
    },
    {
      "type": "install",
      "item": "dropdown-menu"
    },
    {
      "type": "note",
      "text": "El comportamiento (teclado, búsqueda al escribir, foco, posición, ARIA) viene de UI SDK, así que Dropdown Menu necesita `@ui-sdk/core` y `@ui-sdk/react`. El comando de instalación los agrega en la versión exacta con la que se construyó: UI SDK está en beta y su API todavía puede cambiar."
    },
    {
      "type": "h",
      "text": "Uso"
    },
    {
      "type": "code",
      "title": "app.tsx",
      "code": "import {\n  GlassDropdownMenu,\n  GlassDropdownMenuContent,\n  GlassDropdownMenuItem,\n  GlassDropdownMenuSeparator,\n  GlassDropdownMenuTrigger,\n} from '@/components/liquid-glass/glass-dropdown-menu'\n\n<GlassDropdownMenu over=\"center\">\n  <GlassDropdownMenuTrigger>Opciones</GlassDropdownMenuTrigger>\n  <GlassDropdownMenuContent>\n    <GlassDropdownMenuItem onSelect={rename}>Cambiar nombre</GlassDropdownMenuItem>\n    <GlassDropdownMenuItem onSelect={duplicate}>Duplicar</GlassDropdownMenuItem>\n    <GlassDropdownMenuSeparator />\n    <GlassDropdownMenuItem destructive onSelect={remove}>Eliminar</GlassDropdownMenuItem>\n  </GlassDropdownMenuContent>\n</GlassDropdownMenu>"
    },
    {
      "type": "p",
      "text": "Con `over=\"center\"` en `GlassDropdownMenu`, el propio botón se despliega en el menú, que se asienta a su alrededor con el botón en medio: la apertura de Popover. `over=\"edge\"`, en cambio, lo hace crecer desde el borde del propio botón, y `from=\"bottom\"` lo hace subir desde abajo, cuando por defecto baja desde arriba. Al cerrarse, se vuelve a plegar en el botón. El menú se queda donde está en lugar de cambiar de lado, así que mantén el botón lejos de la parte superior e inferior de la pantalla. El disparador lleva el vidrio transparente de Button, así que necesita algo detrás que doblar."
    },
    {
      "type": "h",
      "text": "Abrir con un cuello"
    },
    {
      "type": "p",
      "text": "Omite `over` para usar el movimiento de Select: la lista brota de todo el disparador, el cuello entre ambos se estira y se rompe, y los elementos llegan uno tras otro; al cerrarse, todo se reproduce al revés. Cambia de lado cuando no hay espacio."
    },
    {
      "type": "demo",
      "id": "glass-dropdown-menu-stretch",
      "title": "Una lista que se estira desde su botón"
    },
    {
      "type": "h",
      "text": "Desde un Button Group"
    },
    {
      "type": "p",
      "text": "Envuelve un grupo y el contenido en el menú, y pon el disparador en uno de los elementos del grupo con `asChild`. Entonces todo el grupo es el ancla: el menú sale de su cuerpo y toma su color, blanco incluido. Envuelve sólo el grupo que abre el menú."
    },
    {
      "type": "code",
      "title": "toolbar.tsx",
      "code": "<GlassDropdownMenu over=\"center\">\n  <GlassButtonGroup>\n    <GlassDropdownMenuTrigger asChild>\n      <GlassButtonGroupItem aria-label=\"Más\" className=\"px-0\"><Ellipsis /></GlassButtonGroupItem>\n    </GlassDropdownMenuTrigger>\n  </GlassButtonGroup>\n  <GlassDropdownMenuContent>\n    <GlassDropdownMenuItem>Marcar como leído</GlassDropdownMenuItem>\n    <GlassDropdownMenuItem destructive>Eliminar</GlassDropdownMenuItem>\n  </GlassDropdownMenuContent>\n</GlassDropdownMenu>"
    },
    {
      "type": "demo",
      "id": "glass-dropdown-menu-group",
      "title": "Los tres puntos de una barra de herramientas"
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
          "description": "En `GlassDropdownMenu`, con `quick` se abre en 250 ms y se cierra en 200 (los tiempos de Emil Kowalski): el mismo movimiento, más rápido. Si se omite: el tempo de la página (`setGlassTempo`) o, si no hay, `default`, la velocidad con la que se hizo."
        },
        {
          "name": "open / defaultOpen / onOpenChange",
          "type": "boolean / boolean / (open: boolean) => void",
          "description": "En `GlassDropdownMenu`: controla tú el menú o deja que maneje su propio estado."
        },
        {
          "name": "over",
          "type": "'center' | 'edge'",
          "description": "En `GlassDropdownMenu`: el botón se despliega en el menú. `center`: el menú se asienta a su alrededor. `edge`: crece desde el borde del propio botón, alejándose de él. Si se omite, la lista brota del control con un cuello."
        },
        {
          "name": "from",
          "type": "'top' | 'bottom'",
          "default": "'top'",
          "description": "En `GlassDropdownMenu`, con `over`: por dónde llega el menú a su lugar. `top`: el botón sale lanzado hacia abajo y el menú baja desde arriba. `bottom`: al revés, de abajo hacia arriba."
        },
        {
          "name": "GlassDropdownMenuTrigger asChild",
          "type": "boolean",
          "default": "false",
          "description": "Pone el disparador sobre su único hijo (un `GlassButtonGroupItem`) en lugar de un botón de vidrio propio."
        },
        {
          "name": "GlassDropdownMenuContent side / align",
          "type": "'top' | 'bottom' / 'start' | 'center' | 'end'",
          "default": "'bottom' / 'center'",
          "description": "Dónde se abre la lista respecto al disparador: por defecto, abajo y centrada. Cambia de lado cuando no hay espacio."
        },
        {
          "name": "GlassDropdownMenuContent sideOffset",
          "type": "number",
          "default": "12",
          "description": "El espacio entre el control y la lista, donde se estira el cuello. Con `over=\"center\"`, si lo pasas, colocas tú el menú."
        },
        {
          "name": "GlassDropdownMenuItem onSelect",
          "type": "() => void",
          "description": "Se ejecuta al presionar el elemento; luego el menú se cierra (`closeOnSelect={false}` lo mantiene abierto)."
        },
        {
          "name": "GlassDropdownMenuItem destructive",
          "type": "boolean",
          "default": "false",
          "description": "Pinta el elemento de rojo, para Eliminar."
        },
        {
          "name": "GlassDropdownMenuItem disabled",
          "type": "boolean",
          "default": "false",
          "description": "Atenuado, y el teclado se lo salta."
        },
        {
          "name": "GlassDropdownMenuSeparator",
          "type": "className",
          "description": "Una línea finísima entre elementos."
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
        "Un botón con `aria-haspopup` que abre un `menu` de `menuitem` (el patrón de botón de menú de WAI-ARIA).",
        "Las flechas, Inicio y Fin recorren los elementos, escribir una letra salta a una coincidencia, Enter ejecuta el elemento, y Esc cierra y devuelve el foco al disparador.",
        "Un disparador que sólo tiene ícono necesita un `aria-label`.",
        "Con movimiento reducido, la lista se abre y se cierra al instante. Sin WebGL2 es una lista esmerilada simple."
      ]
    }
  ]
}

export default page
