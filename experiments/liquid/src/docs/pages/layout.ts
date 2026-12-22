import type { PageBody } from '../catalog'

// Texto de Liquid Glass UI (src/docs/content.ts del repositorio original), traducido al español.
const page: PageBody = {
  "description": "Las reglas para una pantalla entera de vidrio: dónde va, una sola altura por fila, íconos, espacios y una lista que revisar antes de terminar.",
  "blocks": [
    {
      "type": "p",
      "text": "Cada página de componente muestra un solo vidrio, aislado. Una pantalla real (un editor, un tablero, una página de configuración) tiene muchos a la vez, y la distribución es tuya: los paneles, la cuadrícula y los espacios son tu propio marcado de siempre. Las alturas y los 8 px entre botones de vidrio son del kit y se cumplen siempre. Los espacios son un punto de partida: si tu proyecto tiene una escala de espaciado, usa sus tokens."
    },
    {
      "type": "h",
      "text": "Vidrio en los controles, paneles simples"
    },
    {
      "type": "p",
      "text": "Los botones, una barra de herramientas, las pestañas, un control deslizante y un menú son de vidrio. Los paneles que los contienen (una barra lateral, un inspector, una línea de tiempo) son elementos simples con tu propio fondo y tu propio borde. `GlassCard` es una tarjeta pequeña de contenido sobre color o movimiento, nunca una caja para estructurar la pantalla. Usa un solo `GlassActionButton` por pantalla, para la acción que es la razón de ser de esa pantalla."
    },
    {
      "type": "h",
      "text": "Dale al vidrio transparente algo que doblar"
    },
    {
      "type": "p",
      "text": "El vidrio transparente muestra lo que tiene detrás: color, una imagen, texto, formas. Sobre un panel plano y vacío se ve como una píldora gris; ahí usa `material=\"tinted\"` con una clase `bg-*`. El fondo se pinta a partir de tu DOM: colores de fondo, degradados lineales y radiales, imágenes, texto y SVG en línea. El vidrio no ve sombras, `::before`/`::after`, degradados cónicos, máscaras, rotaciones ni filtros de CSS."
    },
    {
      "type": "h",
      "text": "Una sola altura por fila"
    },
    {
      "type": "p",
      "text": "Una fila de controles mide 40 o 48 px de alto, y todo lo que hay en ella usa el `size` que da esa altura. Ajusta la densidad con `size`, nunca escalando ni sobrescribiendo la altura."
    },
    {
      "type": "list",
      "items": [
        "Una fila de 40 px: `GlassButton`, `GlassActionButton`, `GlassButtonGroup` y `GlassTabs` en `md` (su valor por defecto), `GlassSlideToConfirm` en `sm`.",
        "Una fila de 48 px: esos mismos cuatro en `lg`, `GlassSlideToConfirm` en `md`, y `GlassSelect` y `GlassSearch`, que miden 48 px y no aceptan `size`. Una fila que tiene un selector o un buscador es una fila de 48 px.",
        "Una fila compacta de 32 px: `GlassButton`, `GlassActionButton` y `GlassButtonGroup` en `sm`. `GlassTabs` en `sm` mide 36 px.",
        "`Switch` (22, 28, 36 px) y `Checkbox` (18, 22, 28 px) van centrados en la fila. `RangeSlider` y `GlassSlideToConfirm` llenan el ancho de su contenedor; `GlassSelect` mide 256 px de ancho salvo que `className` le dé otro (`w-full`), y `GlassSearch` toma su ancho de `className`."
      ]
    },
    {
      "type": "h",
      "text": "Íconos para acciones, palabras para opciones"
    },
    {
      "type": "p",
      "text": "El kit no incluye íconos: instala un paquete de íconos antes de armar una barra de herramientas. Los ejemplos usan Hugeicons (`@hugeicons/react` con `@hugeicons/core-free-icons`), que se escriben `<HugeiconsIcon icon={PlayIcon} />`; sirve cualquier conjunto de íconos SVG en línea. Las acciones de reproducción y de edición (reproducir, saltar, deshacer, rehacer, dividir, acercar) son íconos, cada uno con su `aria-label`. Lo que el usuario lee para elegir (pestañas, opciones, el llamado a la acción principal) se queda en palabras. `GlassButton` recibe su ícono en `icon`; un botón de sólo ícono lleva `className=\"w-10 !px-0\"` en `md`. El componente le da tamaño al ícono: nunca se lo pongas tú."
    },
    {
      "type": "code",
      "title": "toolbar.tsx",
      "code": "import { HugeiconsIcon } from '@hugeicons/react'\nimport { PlayIcon, Redo02Icon, ScissorsIcon, SkipBackIcon, SkipForwardIcon, Undo02Icon } from '@hugeicons/core-free-icons'\nimport { GlassButton, GlassButtonGroup, GlassButtonGroupItem, GlassButtonGroupSeparator } from '@/components/liquid-glass'\n\n// Bien: una sola fila de 40 px. Las acciones que van juntas comparten grupo, los íconos\n// representan las acciones, la que no se puede ejecutar está deshabilitada y un botón\n// teñido es la acción principal.\nexport function Toolbar() {\n  return (\n    <header className=\"flex h-14 items-center gap-2 px-4\">\n      <span className=\"text-sm font-semibold\">Proyecto sin título</span>\n      <GlassButtonGroup aria-label=\"Reproducción\" className=\"mx-auto\">\n        <GlassButtonGroupItem aria-label=\"Retroceder 2 segundos\"><HugeiconsIcon icon={SkipBackIcon} /></GlassButtonGroupItem>\n        <GlassButtonGroupItem aria-label=\"Reproducir\"><HugeiconsIcon icon={PlayIcon} /></GlassButtonGroupItem>\n        <GlassButtonGroupItem aria-label=\"Adelantar 2 segundos\"><HugeiconsIcon icon={SkipForwardIcon} /></GlassButtonGroupItem>\n      </GlassButtonGroup>\n      <GlassButtonGroup aria-label=\"Edición\">\n        <GlassButtonGroupItem aria-label=\"Deshacer\"><HugeiconsIcon icon={Undo02Icon} /></GlassButtonGroupItem>\n        <GlassButtonGroupItem aria-label=\"Rehacer\" disabled><HugeiconsIcon icon={Redo02Icon} /></GlassButtonGroupItem>\n        <GlassButtonGroupSeparator />\n        <GlassButtonGroupItem aria-label=\"Dividir\"><HugeiconsIcon icon={ScissorsIcon} /></GlassButtonGroupItem>\n      </GlassButtonGroup>\n      <GlassButton material=\"tinted\" className=\"bg-blue-600 text-white\">Exportar</GlassButton>\n    </header>\n  )\n}"
    },
    {
      "type": "code",
      "title": "toolbar.tsx",
      "code": "// Mal: palabras donde van íconos, tres alturas en una fila, botones a 4 px (se funden),\n// un botón atenuado a mano, un GlassBadge con una frase y una franja vacía en medio.\n<header className=\"flex items-center gap-1 px-2\">\n  <GlassBadge>borrador · guardado</GlassBadge>\n  <div className=\"flex-1\" />\n  <GlassButton size=\"sm\">Deshacer</GlassButton>\n  <GlassButton size=\"lg\">Rehacer</GlassButton>\n  <GlassButton className=\"opacity-40\">Dividir</GlassButton>\n</header>"
    },
    {
      "type": "h",
      "text": "Agrupa con espacio, en una sola escala"
    },
    {
      "type": "list",
      "items": [
        "Si no tienes una escala propia, empieza aquí: 8 px entre los controles de una fila, 12 px entre filas, 16 px de relleno dentro de un panel, 12 px entre paneles. El espacio entre dos grupos es al menos el doble del espacio dentro de uno.",
        "Dos botones de vidrio a menos de 6 px empiezan a fundirse en un solo cuerpo. Deja 8 px o más entre botones separados, diga lo que diga tu escala; las acciones que van juntas se ponen en un `GlassButtonGroup` en lugar de quedar lado a lado.",
        "Cada etiqueta, valor y control de un panel se apoya en uno de los dos lados del panel: la etiqueta en el lado inicial, el valor en el lado final. Un control que flota entre ambos se ve fuera de lugar."
      ]
    },
    {
      "type": "h",
      "text": "Llena la pantalla"
    },
    {
      "type": "p",
      "text": "Las columnas se estiran hasta abajo y cada una se desplaza por dentro; un panel que termina donde termina su contenido deja un hueco debajo. Una barra que cruza la parte de arriba va llena: el nombre en un extremo, las acciones en el otro y el control principal de la pantalla entre ambos."
    },
    {
      "type": "code",
      "title": "editor.tsx",
      "code": "// Bien: la página mide lo mismo que la ventana, la fila bajo la barra toma lo que queda\n// (minmax(0, 1fr), para que una lista larga se desplace en vez de empujar la página) y\n// cada panel se desplaza por dentro.\n<div className=\"grid h-dvh grid-rows-[auto_minmax(0,1fr)]\">\n  <Toolbar />\n  <main className=\"grid min-h-0 grid-cols-[280px_minmax(0,1fr)_320px] gap-3 p-3\">\n    <aside className=\"min-h-0 overflow-auto rounded-2xl border border-white/10 bg-white/5 p-4\">{/* medios */}</aside>\n    <section className=\"grid min-h-0 grid-rows-[minmax(0,1fr)_auto] gap-3\">{/* vista previa, línea de tiempo */}</section>\n    <aside className=\"min-h-0 overflow-auto rounded-2xl border border-white/10 bg-white/5 p-4\">{/* inspector */}</aside>\n  </main>\n</div>"
    },
    {
      "type": "h",
      "text": "Una sola palabra en un Badge"
    },
    {
      "type": "p",
      "text": "`GlassBadge` mide 22 por 64 px y su texto fluye por el vidrio una y otra vez. Está hecho para una sola palabra corta que quepa completa en el vidrio («Nuevo», «Beta»: unas seis letras). Algo más largo nunca se ve completo: un estado con más que decir («Borrador · guardado») va en un elemento simple tuyo."
    },
    {
      "type": "h",
      "text": "Elige lo que se abre según lo que contiene"
    },
    {
      "type": "list",
      "items": [
        "El valor de un campo de formulario, uno entre varios (un modo de fusión, un rol): `GlassSelect`.",
        "Unas cuantas acciones simples que salen de un botón, o de los tres puntos de un `GlassButtonGroup`: `GlassDropdownMenu`.",
        "Elementos con casilla o de opción única, grupos, atajos, submenús, o un menú que tiene que abrirse hacia un lado fijo: `GlassMenu`.",
        "Un poco más sobre un control, con la página todavía usable alrededor: `GlassPopover`.",
        "Una tarea por la que espera toda la página: `GlassDialog`."
      ]
    },
    {
      "type": "h",
      "text": "Antes de terminar"
    },
    {
      "type": "p",
      "text": "Busca cada uno de estos puntos en lo que construiste. Cada uno es un error típico del primer borrador de una pantalla, con su corrección."
    },
    {
      "type": "list",
      "items": [
        "Una palabra en una acción de reproducción o de edición (`>Deshacer<`, `>Reproducir<`, `>+2s<`) → un ícono con `aria-label`.",
        "Dos valores de `size` en una fila, o `h-*` y `scale-*` en un control de vidrio → un solo `size` para la fila: 40 o 48 px.",
        "`gap-1` o `gap-0.5` entre varios `GlassButton` → `gap-2` o más, o un solo `GlassButtonGroup`.",
        "`GlassBadge` con un espacio o con más de unas seis letras → un elemento simple.",
        "`opacity-*` en un botón que no se puede usar → `disabled`.",
        "`GlassCard` alrededor de una barra lateral, un inspector o la página entera → un panel simple.",
        "Vidrio transparente sobre un panel de un solo color plano → `material=\"tinted\"` y una clase `bg-*`.",
        "Un panel más corto que su columna, o `1fr` junto a una lista larga → `min-h-0` en el panel, `minmax(0, 1fr)` en la pista de la cuadrícula y el desplazamiento dentro del panel.",
        "Un espaciador `flex-1` vacío a lo ancho de la barra superior → ahí va el control principal de la pantalla, o la barra se compacta.",
        "Un `GlassSelect` y un botón `md` en la misma fila → la fila es de 48 px: el botón va en `lg`."
      ]
    }
  ]
}

export default page
