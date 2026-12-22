import type { PageBody } from '../catalog'

// Texto de Liquid Glass UI (src/docs/content.ts del repositorio original), traducido al español.
const page: PageBody = {
  "description": "Un campo de búsqueda que busca en varias capas a la vez. Vacío, deja que sus capas broten de su extremo como gotas; al escribir, se funden de regreso y el campo crece hacia abajo hasta abarcar sus resultados.",
  "blocks": [
    {
      "type": "when",
      "use": [
        "Encontrar una cosa entre varios tipos de cosas desde un solo campo: aplicaciones, archivos, personas, acciones.",
        "Una paleta de comandos que vive en la página en lugar de en un diálogo.",
        "Fuentes que responden a distintas velocidades: cada capa se suma a la lista cuando está lista."
      ],
      "avoid": [
        "Elegir un valor para un formulario: usa Select.",
        "Unas cuantas acciones conocidas: usa Menu o Dropdown Menu.",
        "Filtrar una lista de un solo tipo de cosa: un campo de texto simple lo hace. Aquí, lo importante son las capas."
      ]
    },
    {
      "type": "install",
      "item": "search"
    },
    {
      "type": "note",
      "text": "El comportamiento (la lista, el resaltado y las flechas, Enter, los anuncios, ARIA) viene del Command de UI SDK, así que Search necesita `@ui-sdk/core` y `@ui-sdk/react`. El comando de instalación los agrega en la versión exacta con la que se construyó: UI SDK está en beta y su API todavía puede cambiar."
    },
    {
      "type": "h",
      "text": "Uso"
    },
    {
      "type": "code",
      "title": "app.tsx",
      "code": "import { GlassSearch } from '@/components/liquid-glass/glass-search'\n\n<GlassSearch\n  label=\"Buscar\"\n  placeholder=\"Buscar\"\n  className=\"w-full max-w-md\"\n  onAction={(item, layer) => open(layer.value, item.value)}\n  layers={[\n    {\n      value: 'apps',\n      label: 'Aplicaciones',\n      icon: <LayoutGrid />,\n      items: [\n        { value: 'notes', label: 'Notas' },\n        { value: 'calendar', label: 'Calendario' },\n      ],\n    },\n    {\n      value: 'people',\n      label: 'Personas',\n      icon: <Users />,\n      items: [{ value: 'leona', label: 'Leona Vicario', description: 'Benemérita Madre de la Patria' }],\n    },\n  ]}\n/>"
    },
    {
      "type": "p",
      "text": "Si se queda vacío dos segundos con el foco o el puntero encima, el campo recoge su extremo y sus capas salen de él como una sola hilera de gotas: pequeñas al principio, creciendo a medida que se separan; la más cercana se desprende en su lugar y luego cada una de las demás se suelta de la siguiente. Sus íconos viajan con ellas y, en orden, aparecen, crecen desde su centro y se aclaran desde un desenfoque al aterrizar. Escribe, y las gotas se funden de regreso en un solo movimiento rápido, la mejor coincidencia completa lo que escribiste y el campo crece hacia abajo hasta abarcar sus resultados; vacíalo y el vidrio se cierra sobre ellos desde abajo, con suavidad, con un resorte que tiene algo de peso. Es un solo cuerpo de vidrio de principio a fin, sombreado para la altura que tiene en reposo, con una línea finísima oscura justo en su orilla. Su superficie es esmerilada y toma sólo un poco de la luz del kit; su borde conserva la luz, que se inclina hacia el puntero conforme éste se mueve alrededor del campo, y su sombra es la de Card. El vidrio es transparente, así que necesita algo detrás que doblar."
    },
    {
      "type": "h",
      "text": "Capas"
    },
    {
      "type": "p",
      "text": "Una capa es un tipo de cosa en la cual buscar. Dale `items` cuando los tienes de antemano: al escribir se ordenan (primero el inicio de la etiqueta, luego el inicio de una palabra, luego cualquier parte, luego `keywords`), sin importar mayúsculas ni acentos. Dale `search` cuando la respuesta tarda: se llama con lo que se escribió y se aborta cuando eso cambia, y lo que devuelve se suma a la lista cuando llega. Las capas que respondieron se alinean como chips encima de los resultados. Presiona una gota o un chip y el campo busca sólo en esa capa; la capa se muestra en el campo, y Retroceso en el campo vacío la suelta. Hasta cuatro capas brotan como gotas, tantas como le dejen al campo al menos 120 px para escribir; las demás sólo aparecen como chips."
    },
    {
      "type": "code",
      "title": "layers.tsx",
      "code": "const layers: GlassSearchLayer[] = [\n  // Conocidos de antemano: se ordenan conforme escribes.\n  { value: 'apps', label: 'Aplicaciones', icon: <LayoutGrid />, items: apps },\n  // Tarda un poco: se suma a la lista cuando se resuelve.\n  {\n    value: 'files',\n    label: 'Archivos',\n    icon: <Folder />,\n    search: async (query, signal) => {\n      const response = await fetch(`/api/files?q=${encodeURIComponent(query)}`, { signal })\n      return response.json()\n    },\n  },\n]"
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
          "description": "En `GlassSearch`, con `quick` se abre en 250 ms y se cierra en 200 (los tiempos de Emil Kowalski): el mismo movimiento, más rápido. Si se omite: el tempo de la página (`setGlassTempo`) o, si no hay, `default`, la velocidad con la que se hizo."
        },
        {
          "name": "layers",
          "type": "GlassSearchLayer[]",
          "description": "Dónde busca el campo, en orden: `{ value, label, icon, items?, search? }`."
        },
        {
          "name": "layers[].items",
          "type": "{ value: string; label: string; description?: string; icon?: ReactNode; keywords?: string[]; disabled?: boolean }[]",
          "description": "Resultados conocidos de antemano. Al escribir se ordenan."
        },
        {
          "name": "layers[].search",
          "type": "(query: string, signal: AbortSignal) => Promise<GlassSearchItem[]>",
          "description": "Resultados que tardan. Se aborta cuando cambia el texto; lo que devuelve se ordena, pero no se vuelve a filtrar."
        },
        {
          "name": "label",
          "type": "string",
          "description": "El nombre accesible del campo."
        },
        {
          "name": "placeholder",
          "type": "string",
          "description": "Se muestra mientras el campo está vacío. Uno demasiado largo para el campo lo recorre sin fin, como una marquesina."
        },
        {
          "name": "onAction",
          "type": "(item, layer) => unknown",
          "description": "Se llama cuando se elige un resultado (con Enter o al presionarlo). Devuelve una promesa y el resultado queda pendiente hasta que termine; luego el campo se vacía."
        },
        {
          "name": "onQueryChange",
          "type": "(query: string) => void",
          "description": "Se llama con el texto conforme cambia."
        },
        {
          "name": "defaultLayer",
          "type": "string | null",
          "default": "null",
          "description": "La única capa en la que busca el campo al principio. `null` = todas las capas."
        },
        {
          "name": "onLayerChange",
          "type": "(layer: string | null) => void",
          "description": "Se llama cuando se elige o se suelta una capa."
        },
        {
          "name": "layersAfter",
          "type": "number",
          "default": "2000",
          "description": "Cuánto espera el campo vacío, con el foco o el puntero encima, antes de que broten sus capas (ms)."
        },
        {
          "name": "arrive",
          "type": "boolean",
          "default": "false",
          "description": "Reproduce la llegada del campo al montarse: entra un poco grande, saliendo de un desenfoque. Para un campo que se invoca, en un diálogo o con un atajo."
        },
        {
          "name": "empty",
          "type": "ReactNode",
          "default": "'No results'",
          "description": "Se muestra cuando nada coincide. Escríbelo en el idioma de la página."
        },
        {
          "name": "limit",
          "type": "number",
          "default": "50",
          "description": "El máximo de resultados listados a la vez."
        },
        {
          "name": "material",
          "type": "'clear' | 'tinted'",
          "default": "'clear'",
          "description": "El vidrio transparente esmerila y dobla lo que tiene detrás; el teñido toma el color de tu propia clase `bg-*`."
        },
        {
          "name": "tint",
          "type": "number",
          "default": "0.74",
          "description": "Vidrio transparente: cuánto tinte cubre el fondo (0–1)."
        },
        {
          "name": "blur",
          "type": "number",
          "default": "3.5",
          "description": "Vidrio transparente: cuánto se esmerila el fondo, en px."
        },
        {
          "name": "className",
          "type": "string",
          "description": "Da tamaño al campo; por defecto mide 20rem de ancho y siempre 48 px de alto en reposo."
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
        "Un campo de texto `combobox` que controla un `listbox` (el Command de UI SDK): el foco se queda en el campo mientras las flechas mueven el resaltado, y la cantidad de resultados se anuncia cuando haces una pausa al escribir.",
        "Enter ejecuta el resultado resaltado. Tab o la flecha derecha al final del texto aceptan lo que se completó. Esc vacía el campo y luego suelta la capa elegida; Retroceso en el campo vacío hace lo mismo.",
        "Las gotas y los chips son botones nombrados por el `label` de su capa. Las gotas salen del orden de tabulación mientras están fundidas.",
        "Con movimiento reducido, las gotas y los resultados aparecen al instante, sin brotar ni crecer.",
        "Sin WebGL2 es un campo esmerilado simple con botones redondos al final."
      ]
    }
  ]
}

export default page
