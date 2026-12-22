import type { PageBody } from '../catalog'

// Texto de Liquid Glass UI (src/docs/content.ts del repositorio original), traducido al español.
const page: PageBody = {
  "description": "Acciones relacionadas en un solo cuerpo de vidrio. Los botones comparten una sola lente: apunta a cualquiera de ellos y todo el cuerpo se hincha.",
  "blocks": [
    {
      "type": "when",
      "use": [
        "De dos a cinco acciones sobre una misma cosa: la barra de herramientas de un mensaje, los controles de un mapa, un botón dividido.",
        "Una acción principal con sus opciones al lado, divididas por un separador."
      ],
      "avoid": [
        "Elegir entre opciones, cuando una queda seleccionada: usa Tabs.",
        "Una sola acción: usa Button.",
        "Acciones sin relación entre sí: un solo cuerpo dice que van juntas."
      ]
    },
    {
      "type": "install",
      "item": "button-group"
    },
    {
      "type": "note",
      "text": "El grupo es una barra de herramientas, y su comportamiento (un solo lugar en el orden de tabulación, las flechas entre sus elementos, los elementos deshabilitados que siguen siendo alcanzables, ARIA) viene de UI SDK, así que Button Group necesita `@ui-sdk/core` y `@ui-sdk/react`. El comando de instalación los agrega en la versión exacta con la que se construyó: UI SDK está en beta y su API todavía puede cambiar."
    },
    {
      "type": "h",
      "text": "Uso"
    },
    {
      "type": "code",
      "title": "app.tsx",
      "code": "import {\n  GlassButtonGroup,\n  GlassButtonGroupItem,\n  GlassButtonGroupSeparator,\n  GlassButtonGroupText,\n} from '@/components/liquid-glass'\n\n<GlassButtonGroup aria-label=\"Mensaje\">\n  <GlassButtonGroupItem onClick={archive}>Archivar</GlassButtonGroupItem>\n  <GlassButtonGroupItem onClick={report}>Reportar</GlassButtonGroupItem>\n  <GlassButtonGroupSeparator />\n  <GlassButtonGroupItem aria-label=\"Más\"><Ellipsis /></GlassButtonGroupItem>\n</GlassButtonGroup>"
    },
    {
      "type": "p",
      "text": "El grupo es el vidrio, y el vidrio es el de Button, con su luz y su sombra. Está teñido de blanco, igual en páginas claras que oscuras, a menos que lo colorees. Sus elementos son botones simples que descansan en él, sin vidrio propio. No pongas un Button adentro: una lente dentro de otra lente no dobla nada. Los elementos no reciben un fondo propio bajo el puntero: el vidrio responde por todo el grupo."
    },
    {
      "type": "h",
      "text": "Juntos y separados"
    },
    {
      "type": "p",
      "text": "Anida grupos para mantener unas acciones en un solo cuerpo y otras por su cuenta. El grupo exterior no dibuja vidrio: sólo acomoda a los interiores con espacio entre ellos, y un grupo con un solo elemento es un botón aparte."
    },
    {
      "type": "code",
      "title": "toolbar.tsx",
      "code": "<GlassButtonGroup aria-label=\"Mensaje\">\n  <GlassButtonGroup>\n    <GlassButtonGroupItem aria-label=\"Atrás\" className=\"px-0\"><ArrowLeft /></GlassButtonGroupItem>\n  </GlassButtonGroup>\n  <GlassButtonGroup>\n    <GlassButtonGroupItem>Archivar</GlassButtonGroupItem>\n    <GlassButtonGroupItem>Reportar</GlassButtonGroupItem>\n  </GlassButtonGroup>\n</GlassButtonGroup>"
    },
    {
      "type": "h",
      "text": "Un ícono que muestra su palabra"
    },
    {
      "type": "p",
      "text": "Dale su palabra a un elemento que es un ícono con `reveal`: bajo el puntero, o con el foco del teclado sobre él, la palabra entra junto al ícono y vuelve a irse después. Bajo un dedo también entra, y se queda un momento después de que el dedo se levanta. El ícono se queda donde está; el cuerpo crece para hacerle lugar a la palabra, en 320 ms que empiezan tan suaves como terminan, y los cuerpos de al lado se recorren, con su vidrio. La palabra también es el `aria-label` del elemento, así que no necesita otro. En reposo, el elemento ya es cuadrado por sí solo: no le pongas `px-0`. `--glass-open: 1` en el elemento mantiene la palabra a la vista, así que una clase de punto de quiebre como `sm:[--glass-open:1]` da una etiqueta donde hay espacio y un ícono que muestra su palabra donde no lo hay. En el ejemplo de arriba, Atrás y Posponer siempre son íconos, y Archivar y Reportar lo son en un celular. El cambio es `GlassReveal` de `glass-layer.tsx` con `keep`; sin él, la palabra toma el lugar del ícono, como en el encabezado de la lista de Toast. Úsalo, con `GLASS_REVEAL` para los tiempos y `followGlass` para el vidrio de al lado, en un botón propio."
    },
    {
      "type": "code",
      "title": "toolbar.tsx",
      "code": "<GlassButtonGroup aria-label=\"Mensaje\">\n  <GlassButtonGroup>\n    <GlassButtonGroupItem reveal=\"Atrás\" onClick={back}><ArrowLeft /></GlassButtonGroupItem>\n  </GlassButtonGroup>\n  <GlassButtonGroup>\n    <GlassButtonGroupItem>Archivar</GlassButtonGroupItem>\n    <GlassButtonGroupItem>Reportar</GlassButtonGroupItem>\n  </GlassButtonGroup>\n</GlassButtonGroup>"
    },
    {
      "type": "h",
      "text": "Con un menú"
    },
    {
      "type": "p",
      "text": "Para las acciones que no caben, envuelve un grupo en un Menu y pon su disparador en los tres puntos con `asChild`: el vidrio del grupo crece hasta ser el menú y los puntos se van, y regresa por el mismo camino. El ejemplo de arriba lo hace. Un Dropdown Menu funciona igual. Consulta Menu y Dropdown Menu."
    },
    {
      "type": "h",
      "text": "Ejemplos"
    },
    {
      "type": "demo",
      "id": "glass-button-group-split",
      "title": "Teñido, dividido, texto y tamaños"
    },
    {
      "type": "p",
      "text": "Colorea el vidrio con una clase normal en el grupo, como `bg-blue-600 text-white`; `material=\"clear\"` lo vuelve vidrio transparente que dobla la página. Un separador entre una acción principal y un segundo elemento pequeño forma un botón dividido. `GlassButtonGroupText` es texto que no es un botón: una unidad, el nombre de una rama, un conteo."
    },
    {
      "type": "demo",
      "id": "glass-button-group-vertical",
      "title": "Vertical"
    },
    {
      "type": "p",
      "text": "`orientation=\"vertical\"` apila los elementos; los separadores giran con ellos y el cuerpo toma esquinas concéntricas con las de sus elementos. En elementos que sólo tienen ícono, agrega `px-0` para que sigan cuadrados y dale a cada uno un `aria-label`."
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
          "description": "En `GlassButtonGroup`, con `quick` la etiqueta cambia en 250 ms en lugar de unos 400 (los tiempos de Emil Kowalski). Si se omite: el tempo de la página (`setGlassTempo`) o, si no hay, `default`, la velocidad con la que se hizo."
        },
        {
          "name": "orientation",
          "type": "'horizontal' | 'vertical'",
          "default": "'horizontal'",
          "description": "Lado a lado o apilados."
        },
        {
          "name": "size",
          "type": "'sm' | 'md' | 'lg'",
          "default": "'md'",
          "description": "Altura de un grupo horizontal: 32, 40 o 48 px. Los elementos la siguen."
        },
        {
          "name": "material",
          "type": "'tinted' | 'clear'",
          "default": "'tinted'",
          "description": "El teñido es blanco, o del color de tu propia clase `bg-*`; el transparente dobla la página."
        },
        {
          "name": "tint",
          "type": "number",
          "default": "0.6",
          "description": "Sólo vidrio transparente: cuánto tinte cubre el fondo (0–1)."
        },
        {
          "name": "disabled",
          "type": "boolean",
          "default": "false",
          "description": "Impide usar todos los elementos. Siguen siendo alcanzables con las flechas, así que el grupo conserva su lugar en el orden de tabulación."
        },
        {
          "name": "loop",
          "type": "boolean",
          "default": "true",
          "description": "Si las flechas pasan del último elemento al primero. Defínelo en el grupo más externo."
        },
        {
          "name": "…rest",
          "type": "atributos de <div>",
          "description": "Se pasan al grupo (`aria-label`, `className`…)."
        },
        {
          "name": "GlassButtonGroupItem asChild",
          "type": "boolean",
          "default": "false",
          "description": "Dibuja el elemento sobre su único hijo (un `<Link>` del router, que sigue siendo un enlace) en lugar de un `<button>`. Si no, acepta atributos de botón (`onClick`, `disabled`…); un elemento deshabilitado sigue siendo alcanzable con las flechas y no hace nada al presionarlo."
        },
        {
          "name": "GlassButtonGroupItem reveal",
          "type": "string",
          "description": "La palabra de un elemento que es un ícono: bajo el puntero o el foco del teclado entra junto al ícono y vuelve a irse después; bajo un dedo se queda un momento. También es el `aria-label` del elemento, a menos que le des uno. `--glass-open: 1` en el elemento mantiene la palabra a la vista (`sm:[--glass-open:1]`). No funciona con `asChild`."
        },
        {
          "name": "GlassButtonGroupSeparator",
          "type": "className",
          "description": "Una línea finísima entre dos elementos. Gira con el grupo."
        },
        {
          "name": "GlassButtonGroupText",
          "type": "atributos de <span>",
          "description": "Texto que no es un botón."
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
        "El grupo tiene `role=\"toolbar\"`: nómbralo con `aria-label` o `aria-labelledby`. Un grupo anidado en él es un `group` de la misma barra de herramientas.",
        "Tab se detiene una sola vez en el grupo, en el último elemento que tuvo el foco. Las flechas se mueven entre los elementos (arriba y abajo en un grupo vertical), Inicio y Fin van al primero y al último, y Tab sale.",
        "Cada elemento es un `<button>` real: Enter y Espacio lo presionan. Un elemento deshabilitado conserva su lugar entre las flechas con `aria-disabled`, así que un lector de pantalla todavía lo encuentra.",
        "Los elementos que sólo tienen ícono necesitan un `aria-label`. Los separadores son `role=\"separator\"`.",
        "Sin WebGL2 conserva su color de CSS simple."
      ]
    }
  ]
}

export default page
