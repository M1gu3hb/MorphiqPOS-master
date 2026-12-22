import type { PageBody } from '../catalog'

// Texto de Liquid Glass UI (src/docs/content.ts del repositorio original), traducido al español.
const page: PageBody = {
  "description": "Un menú en el que crece su botón: el propio vidrio del botón fluye hacia donde queda el menú, abajo, arriba o a un lado, y regresa por el mismo camino. Con submenús, elementos de casilla y de opción, grupos y atajos.",
  "blocks": [
    {
      "type": "when",
      "use": [
        "Un menú con estructura: opciones que quedan marcadas, una elección entre pocas, grupos con una etiqueta, un submenú.",
        "Un menú que debe abrirse hacia un lado: arriba de una barra inferior, junto a una fila de una barra lateral.",
        "Los tres puntos de una tarjeta o de una fila: un botón redondo pequeño que se convierte en su menú."
      ],
      "avoid": [
        "Unas cuantas acciones simples que salen de un botón o de un Button Group: usa Dropdown Menu.",
        "Elegir un valor que queda a la vista en el control: usa Select.",
        "Un formulario corto o una nota sobre un control: usa Popover."
      ]
    },
    {
      "type": "install",
      "item": "menu"
    },
    {
      "type": "note",
      "text": "El comportamiento (teclado, búsqueda al escribir, foco, submenús, posición, ARIA) viene de UI SDK, así que Menu necesita `@ui-sdk/core` y `@ui-sdk/react`. El comando de instalación los agrega en la versión exacta con la que se construyó: UI SDK está en beta y su API todavía puede cambiar."
    },
    {
      "type": "h",
      "text": "Uso"
    },
    {
      "type": "code",
      "title": "app.tsx",
      "code": "import {\n  GlassMenu,\n  GlassMenuContent,\n  GlassMenuItem,\n  GlassMenuSeparator,\n  GlassMenuTrigger,\n} from '@/components/liquid-glass/glass-menu'\n\n<GlassMenu>\n  <GlassMenuTrigger aria-label=\"Más\" className=\"w-12 px-0\"><Ellipsis /></GlassMenuTrigger>\n  <GlassMenuContent align=\"end\">\n    <GlassMenuItem onSelect={save}>Guardar en la biblioteca</GlassMenuItem>\n    <GlassMenuItem onSelect={share}>Compartir</GlassMenuItem>\n    <GlassMenuSeparator />\n    <GlassMenuItem destructive onSelect={remove}>Eliminar</GlassMenuItem>\n  </GlassMenuContent>\n</GlassMenu>"
    },
    {
      "type": "p",
      "text": "El vidrio del botón es el menú. Al presionarlo, su contorno crece hasta el del menú con un solo resorte: el borde que mira hacia el menú se adelanta y el resto lo sigue, así que el vidrio fluye hacia su lugar en vez de agrandarse. La etiqueta del botón se difumina y se va conforme el vidrio la deja, y los elementos se quedan donde están mientras el vidrio se abre sobre ellos. Mientras el menú está fuera, el botón no está: se convirtió en el menú. El cierre recorre el mismo camino de regreso, y si un cierre se revierte a medio camino, sigue desde donde está, a la velocidad que lleva. El disparador lleva el vidrio transparente de Button, así que necesita algo detrás que doblar."
    },
    {
      "type": "h",
      "text": "Hacia cualquier lado"
    },
    {
      "type": "p",
      "text": "`side` en `GlassMenuContent` indica dónde queda el menú (`bottom`, `top`, `left`, `right`) y `align`, cómo se alinea con el botón (`start`, `center`, `end`). El vidrio encuentra por sí mismo su camino hasta ahí, y el menú cambia al otro lado cuando no hay espacio."
    },
    {
      "type": "demo",
      "id": "glass-menu-sides",
      "title": "Cuatro botones, cuatro lados"
    },
    {
      "type": "h",
      "text": "Opciones, grupos y atajos"
    },
    {
      "type": "p",
      "text": "`GlassMenuCheckboxItem` es una opción que queda encendida o apagada, y los `GlassMenuRadioItem` dentro de un `GlassMenuRadioGroup` comparten un solo valor. Los dos mantienen el menú abierto, así que se pueden ajustar varias en una sola visita. `GlassMenuGroup` con un `GlassMenuLabel` nombra un conjunto de elementos. Un elemento con `shortcut` muestra sus teclas mediante `GlassMenuShortcut`."
    },
    {
      "type": "demo",
      "id": "glass-menu-options",
      "title": "Un menú de vista"
    },
    {
      "type": "h",
      "text": "Submenús"
    },
    {
      "type": "p",
      "text": "Pon un `GlassMenuSub` entre los elementos, con un `GlassMenuSubTrigger` y un `GlassMenuSubContent` adentro. La fila abre su submenú al pasar el puntero, al presionarla y con la flecha; el submenú es una tarjeta del mismo vidrio que aparece poco a poco junto a su fila. El menú del principio de la página tiene uno."
    },
    {
      "type": "code",
      "title": "submenu.tsx",
      "code": "<GlassMenuContent>\n  <GlassMenuItem>Compartir</GlassMenuItem>\n  <GlassMenuSub>\n    <GlassMenuSubTrigger>Mover a</GlassMenuSubTrigger>\n    <GlassMenuSubContent>\n      <GlassMenuItem>Favoritos</GlassMenuItem>\n      <GlassMenuItem>Archivo</GlassMenuItem>\n    </GlassMenuSubContent>\n  </GlassMenuSub>\n</GlassMenuContent>"
    },
    {
      "type": "h",
      "text": "Desde un grupo de botones"
    },
    {
      "type": "p",
      "text": "Envuelve un GlassButtonGroup y el contenido en el menú, y pon el disparador en uno de los elementos del grupo con `asChild`. Entonces el que crece hasta ser el menú es el vidrio de todo el grupo, y el menú toma su color."
    },
    {
      "type": "code",
      "title": "toolbar.tsx",
      "code": "<GlassMenu>\n  <GlassButtonGroup>\n    <GlassMenuTrigger asChild>\n      <GlassButtonGroupItem aria-label=\"Más\" className=\"px-0\"><Ellipsis /></GlassButtonGroupItem>\n    </GlassMenuTrigger>\n  </GlassButtonGroup>\n  <GlassMenuContent align=\"end\">\n    <GlassMenuItem>Marcar como leído</GlassMenuItem>\n    <GlassMenuItem destructive>Eliminar</GlassMenuItem>\n  </GlassMenuContent>\n</GlassMenu>"
    },
    {
      "type": "demo",
      "id": "glass-button-group-basic",
      "title": "Los tres puntos de una barra de herramientas"
    },
    {
      "type": "h",
      "text": "El movimiento en un elemento emergente propio"
    },
    {
      "type": "p",
      "text": "Menu está construido sobre `GlassPopup`: `useGlassPopup({ opening: 'grow' })` le da el mismo movimiento a cualquier control que abre una superficie, con `GlassPopupAnchor` como primer hijo del control y `GlassPopupSurface` como primer hijo del contenido. Envuelve los hijos del contenido en un elemento con `data-glass-list`. Los valores (el resorte, qué lado se adelanta, cuándo se va la etiqueta y cuándo aparece el contenido) están en `MENU`, en `engine.ts`."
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
          "description": "En `GlassMenu`, con `quick` se abre en 250 ms y se cierra en 200 (los tiempos de Emil Kowalski): el mismo movimiento, más rápido. Si se omite: el tempo de la página (`setGlassTempo`) o, si no hay, `default`, la velocidad con la que se hizo."
        },
        {
          "name": "open / defaultOpen / onOpenChange",
          "type": "boolean / boolean / (open: boolean) => void",
          "description": "En `GlassMenu`: controla tú el menú o deja que maneje su propio estado."
        },
        {
          "name": "GlassMenuTrigger className",
          "type": "string",
          "description": "El botón es una píldora de 48 px de alto. `w-12 px-0` lo vuelve redondo para un solo ícono (dale un `aria-label`)."
        },
        {
          "name": "GlassMenuTrigger asChild",
          "type": "boolean",
          "default": "false",
          "description": "Pone el disparador sobre su único hijo (un `GlassButtonGroupItem`) en lugar de un botón de vidrio propio: el vidrio del grupo crece hasta ser el menú."
        },
        {
          "name": "GlassMenuContent side",
          "type": "'bottom' | 'top' | 'left' | 'right'",
          "default": "'bottom'",
          "description": "Dónde queda el menú respecto a su botón. Cambia de lado cuando no hay espacio."
        },
        {
          "name": "GlassMenuContent align",
          "type": "'start' | 'center' | 'end'",
          "default": "'start'",
          "description": "Cómo se alinea el menú con el botón a lo largo de ese lado."
        },
        {
          "name": "GlassMenuContent sideOffset",
          "type": "number",
          "default": "8",
          "description": "El espacio entre el botón y el menú, en px."
        },
        {
          "name": "GlassMenuItem onSelect",
          "type": "() => void",
          "description": "Se ejecuta al presionar el elemento; luego el menú se cierra (`closeOnSelect={false}` lo mantiene abierto)."
        },
        {
          "name": "GlassMenuItem destructive / disabled",
          "type": "boolean",
          "default": "false",
          "description": "`destructive` pinta el elemento de rojo, para Eliminar. `disabled` lo atenúa y el teclado se lo salta."
        },
        {
          "name": "GlassMenuItem shortcut",
          "type": "string",
          "description": "Las teclas del elemento, como `Mod+R`. Pon un `GlassMenuShortcut` dentro del elemento para mostrarlas."
        },
        {
          "name": "GlassMenuCheckboxItem value",
          "type": "string",
          "description": "Nombra la opción (obligatorio)."
        },
        {
          "name": "GlassMenuCheckboxItem checked / defaultChecked / onCheckedChange",
          "type": "boolean / boolean / (checked: boolean) => void",
          "description": "El estado de la opción, controlado por ti o por ella misma. Mientras está encendida, muestra una palomita al final."
        },
        {
          "name": "GlassMenuRadioGroup value / defaultValue / onValueChange",
          "type": "string / string / (value: string) => void",
          "description": "El único valor que comparten sus `GlassMenuRadioItem`; cada elemento lleva su propio `value`."
        },
        {
          "name": "GlassMenuGroup / GlassMenuLabel",
          "type": "children",
          "description": "Un conjunto de elementos y su encabezado discreto."
        },
        {
          "name": "GlassMenuSeparator",
          "type": "className",
          "description": "Una línea finísima entre elementos."
        },
        {
          "name": "GlassMenuSub / GlassMenuSubTrigger / GlassMenuSubContent",
          "type": "children",
          "description": "Un submenú, la fila que lo abre y su tarjeta. `GlassMenuSubContent` también acepta `side`, `align` y `sideOffset`."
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
        "Un botón con `aria-haspopup` que abre un `menu` de filas `menuitem`, `menuitemcheckbox` y `menuitemradio` (el patrón de botón de menú de WAI-ARIA).",
        "Las flechas, Inicio y Fin recorren los elementos, escribir una letra salta a una coincidencia, y Enter o Espacio ejecutan el elemento. La flecha derecha abre un submenú y la izquierda lo cierra. Esc cierra el menú y devuelve el foco al botón.",
        "El botón se oculta mientras el menú está fuera, pero sigue ahí para el teclado y para los lectores de pantalla: el foco regresa a él al cerrar.",
        "Un botón que sólo tiene ícono necesita un `aria-label`.",
        "Con movimiento reducido, el menú se abre y se cierra al instante. Sin WebGL2 es una lista esmerilada simple."
      ]
    }
  ]
}

export default page
