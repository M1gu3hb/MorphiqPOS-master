import type { PageBody } from '../catalog'

// Texto de Liquid Glass UI (src/docs/content.ts del repositorio original), traducido al español.
const page: PageBody = {
  "description": "Un panel de vidrio que se eleva sobre toda la página: la página se oscurece y espera, y el panel sube en el centro de la pantalla con el vidrio esmerilado de Card, un poco más allá de su tamaño y luego asentado, y conserva el foco hasta que se cierra.",
  "blocks": [
    {
      "type": "when",
      "use": [
        "Una tarea por la que el resto de la página debe esperar: cambiarle el nombre a algo, un formulario corto, una decisión que necesita una frase de contexto.",
        "Algo que se puede abrir desde cualquier parte: un elemento de menú, un atajo de teclado, tu propio código. Pertenece a la página, no a un solo botón."
      ],
      "avoid": [
        "Un poco más sobre un solo control: usa Popover, que sale de su botón y deja la página utilizable.",
        "Una lista de acciones: usa Menu o Dropdown Menu. Para elegir un valor: usa Select.",
        "Un aviso que no le pide nada al visitante (guardado, copiado): no le quites la página por eso.",
        "Preguntar antes de algo común que se puede deshacer (mover un archivo a la papelera), o cualquier cosa mientras carga la página: pregunta sólo antes de lo que no tiene vuelta atrás."
      ]
    },
    {
      "type": "install",
      "item": "dialog"
    },
    {
      "type": "note",
      "text": "El comportamiento (la capa superior, la página inerte, la trampa de foco, Esc, presionar afuera, los formularios, ARIA) viene de UI SDK, así que Dialog necesita `@ui-sdk/core` y `@ui-sdk/react`. El comando de instalación los agrega en la versión exacta con la que se construyó: UI SDK está en beta y su API todavía puede cambiar."
    },
    {
      "type": "h",
      "text": "Uso"
    },
    {
      "type": "code",
      "title": "app.tsx",
      "code": "import {\n  GlassDialog,\n  GlassDialogClose,\n  GlassDialogContent,\n  GlassDialogDescription,\n  GlassDialogFooter,\n  GlassDialogTitle,\n  GlassDialogTrigger,\n} from '@/components/liquid-glass/glass-dialog'\n\n<GlassDialog>\n  <GlassDialogTrigger>Archivar</GlassDialogTrigger>\n  <GlassDialogContent>\n    <GlassDialogTitle>¿Archivar este tablero?</GlassDialogTitle>\n    <GlassDialogDescription>Saldrá de la barra lateral. Puedes recuperarlo desde Configuración.</GlassDialogDescription>\n    <GlassDialogFooter>\n      <GlassDialogClose>Cancelar</GlassDialogClose>\n      <GlassDialogClose variant=\"solid\" onClick={archive}>Archivar</GlassDialogClose>\n    </GlassDialogFooter>\n  </GlassDialogContent>\n</GlassDialog>"
    },
    {
      "type": "p",
      "text": "La página se oscurece y deja de responder, y el panel sube en el centro de la pantalla: aparece mientras crece desde un poco menos de su tamaño, llega un poco más allá y se asienta. Lleva el vidrio de toda superficie que se abre sobre la página (un Popover, un Menu, la lista de un Select), ajustado para que lo que hay en el panel se lea sobre una página llena de texto: un tinte del 60% (blanco, o negro en una página oscura), un esmerilado de 10 px en lugar de los 3 de Card, y un borde que dobla la página que cubre, cerca de la orilla. Acepta los mismos `tint`, `blur` y `optics` que Card, y su texto sigue el tono del vidrio. Sólo aparece y crece alrededor de su propio centro y nunca se desliza, así que la página que muestra el vidrio es, en todo momento, la que tiene detrás. Cerrar es más rápido que abrir: el panel se hunde un poco y se va, y el oscurecimiento se retira con él. Presionar una parte Close ilumina el panel en ese punto. El disparador es un GlassButton y acepta sus props (`material`, `size`, `icon`); `asChild` lo pone en un elemento tuyo."
    },
    {
      "type": "h",
      "text": "Dentro del panel"
    },
    {
      "type": "p",
      "text": "El panel se organiza como Apple organiza una alerta en sus Human Interface Guidelines. El título y el mensaje van al inicio, a 22 px de la orilla; los botones quedan más cerca de ella, a 14 px, como cápsulas que un dedo puede encontrar (48 px). Uno o dos botones comparten la fila con el mismo ancho, con la acción principal al final; tres, o dos cuyas palabras no caben lado a lado, se apilan, con la acción principal arriba y Cancelar hasta abajo. Escríbelos en el orden de una fila, Cancelar primero: el pie invierte su orden al apilarlos (`stack` los apila siempre). Las esquinas del panel son las de los botones agrandadas por el espacio que los rodea (14 + 24 = 38 px), así que las dos curvas corren juntas. Una alerta es más angosta que un diálogo: 20rem, el ancho de una alerta en un celular, mientras que un diálogo conserva 28rem para un formulario. `GlassDialogIcon` pone un ícono sobre el título, como una Mac muestra el ícono de la app en una alerta. La acción principal va en el azul de Apple y una respuesta destructiva en el rojo de Apple, cada uno con su valor para el modo oscuro. Comando + punto cierra el panel, igual que Esc."
    },
    {
      "type": "list",
      "items": [
        "El título dice qué pasó, en dos líneas como máximo, nunca sólo «Error». Una oración completa lleva sus signos («¿Vaciar la papelera?»); un fragmento va sin signo y con mayúscula sólo en la primera palabra («Cambiar nombre del tablero»; en inglés, cada palabra lleva mayúscula: «Rename Board»).",
        "El mensaje sólo aparece cuando agrega algo: corto, en oraciones completas. No explica los botones; eso deben hacerlo sus palabras.",
        "Tres respuestas como máximo, cada una con un verbo, en una o dos palabras, que diga lo que hace («Vaciar papelera», «Guardar»); nunca «Sí» o «No», y «Aceptar» sólo cuando el panel únicamente informa. La salida siempre se llama «Cancelar», y nunca es la acción principal.",
        "`variant=\"destructive\"` es para una respuesta que destruye lo que el visitante no se proponía destruir («No guardar» cuando sólo cerró un borrador). Si eso es lo que eligió (Vaciar papelera), la respuesta que lo confirma es la acción principal, `solid`; y junto a una respuesta destructiva siempre está Cancelar.",
        "Una alerta que aparece cada vez puede ofrecer dejar de preguntar: una casilla («No volver a preguntar») arriba de los botones."
      ]
    },
    {
      "type": "demo",
      "id": "glass-dialog-stack",
      "title": "Tres respuestas, apiladas"
    },
    {
      "type": "h",
      "text": "Formularios"
    },
    {
      "type": "p",
      "text": "Pon un `<form method=\"dialog\">` en el panel y dale `type=\"submit\"` a la acción principal: el formulario cierra el diálogo cuando se envía, y sólo si es válido, así que Enter en un campo guarda. El `value` del botón de enviar regresa como `details.returnValue` en `onOpenChange`. El foco empieza en el primer campo, con su texto seleccionado; `initialFocus` en el contenido elige otro lugar. El ejemplo del principio de la página es un formulario así."
    },
    {
      "type": "code",
      "title": "rename.tsx",
      "code": "<GlassDialogContent>\n  <GlassDialogTitle>Cambiar nombre del tablero</GlassDialogTitle>\n  <form method=\"dialog\" onSubmit={(event) => rename(new FormData(event.currentTarget))}>\n    <input name=\"name\" required defaultValue={name} />\n    <GlassDialogFooter>\n      <GlassDialogClose>Cancelar</GlassDialogClose>\n      <GlassDialogClose type=\"submit\" variant=\"solid\">Guardar</GlassDialogClose>\n    </GlassDialogFooter>\n  </form>\n</GlassDialogContent>"
    },
    {
      "type": "h",
      "text": "Abrirlo por tu cuenta"
    },
    {
      "type": "p",
      "text": "Un diálogo no necesita disparador. Contrólalo con `open` y `onOpenChange`, o crea un controlador y ábrelo desde cualquier parte: un elemento de menú, una fila de una tabla, tu propio código. `controller.open()` devuelve una promesa que se resuelve cuando el diálogo se cierra, con el motivo y el `returnValue`. El foco regresa a donde estaba antes de que se abriera el diálogo."
    },
    {
      "type": "code",
      "title": "from-a-menu.tsx",
      "code": "import { createDialogController, GlassDialog, GlassDialogContent } from '@/components/liquid-glass/glass-dialog'\n\nconst [rename] = useState(() => createDialogController())\n\n<GlassMenu>\n  <GlassMenuTrigger aria-label=\"Más\" className=\"w-12 px-0\"><Ellipsis /></GlassMenuTrigger>\n  <GlassMenuContent>\n    <GlassMenuItem onSelect={() => rename.open()}>Cambiar nombre…</GlassMenuItem>\n  </GlassMenuContent>\n</GlassMenu>\n\n<GlassDialog controller={rename}>\n  <GlassDialogContent>…</GlassDialogContent>\n</GlassDialog>"
    },
    {
      "type": "h",
      "text": "Una pregunta que hay que responder"
    },
    {
      "type": "p",
      "text": "`alert` en `GlassDialog` lo convierte en un diálogo de alerta, para una pregunta que el visitante tiene que responder antes de que pase cualquier cosa: borrar algo, irse sin guardar su trabajo. Es el mismo panel con el mismo vidrio. Lo que cambia es cómo se sale de él: presionar afuera no lo cierra, el foco empieza en la primera parte Close (así que pon primero la respuesta que no pierde nada), y los lectores de pantalla lo anuncian como un `alertdialog`. Esc lo sigue cerrando, como lo haría esa primera respuesta. `variant=\"destructive\"` escribe en rojo la parte Close que destruye algo."
    },
    {
      "type": "demo",
      "id": "glass-dialog-alert",
      "title": "¿Vaciar la papelera?"
    },
    {
      "type": "p",
      "text": "Para preguntar desde el código, crea la pregunta una sola vez con `createConfirm()`, dale su `controller` al diálogo y `value=\"confirm\"` a la parte Close que acepta. Llamarla abre el diálogo y devuelve una promesa con la respuesta: `true` para esa parte, `false` para cualquier otra salida. Las preguntas que se hacen mientras hay una abierta esperan su turno."
    },
    {
      "type": "code",
      "title": "delete.tsx",
      "code": "import { createConfirm, GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogFooter, GlassDialogTitle } from '@/components/liquid-glass/glass-dialog'\n\nconst [ask] = useState(() => createConfirm())\n\nasync function remove() {\n  if (await ask()) await deleteBoard()\n}\n\n<GlassDialog alert controller={ask.controller}>\n  <GlassDialogContent>\n    <GlassDialogTitle>¿Eliminar este tablero?</GlassDialogTitle>\n    <GlassDialogFooter>\n      <GlassDialogClose>Cancelar</GlassDialogClose>\n      <GlassDialogClose variant=\"destructive\" value=\"confirm\">Eliminar</GlassDialogClose>\n    </GlassDialogFooter>\n  </GlassDialogContent>\n</GlassDialog>"
    },
    {
      "type": "h",
      "text": "Dentro de un marco"
    },
    {
      "type": "p",
      "text": "`inline` en `GlassDialogContent` mantiene el panel y su oscurecimiento dentro de la caja posicionada que rodea al diálogo, en lugar de sobre la página: la vista previa de una app, un panel, una tarjeta. Combínalo con `modal=\"trap-focus\"`, que mantiene Tab dentro del panel y deja utilizable la página alrededor del marco."
    },
    {
      "type": "demo",
      "id": "glass-dialog-inline",
      "title": "Un álbum en su propio marco"
    },
    {
      "type": "h",
      "text": "Contenido largo"
    },
    {
      "type": "p",
      "text": "El panel nunca es, él mismo, una caja con desplazamiento: el vidrio se dibuja un poco más allá de su orilla, y una caja con desplazamiento lo recortaría. Es una columna que no pasa del alto de la pantalla, así que dale `min-h-0 overflow-y-auto` a la parte que debe desplazarse y deja el título y las acciones fuera de ella."
    },
    {
      "type": "h",
      "text": "Referencia de la API"
    },
    {
      "type": "props",
      "rows": [
        {
          "name": "open / defaultOpen / onOpenChange",
          "type": "boolean / boolean / (open: boolean, details) => void",
          "description": "En `GlassDialog`: controla tú el diálogo o deja que maneje su propio estado. `details.reason` dice por qué cambió y `details.returnValue`, qué lo cerró."
        },
        {
          "name": "alert",
          "type": "boolean",
          "default": "false",
          "description": "Un diálogo de alerta: siempre modal, presionar afuera no lo cierra, el foco empieza en la primera parte Close y su rol es `alertdialog`. Su controlador viene de `createAlertDialogController()` o de `createConfirm()`."
        },
        {
          "name": "modal",
          "type": "boolean | 'trap-focus'",
          "default": "true",
          "description": "`true`: la página queda inerte y no se desplaza. `trap-focus`: Tab se queda en el panel, y la página sigue desplazándose y recibiendo presiones. `false`: un panel junto a la página, sin oscurecimiento."
        },
        {
          "name": "dismissible",
          "type": "boolean",
          "default": "true",
          "description": "Si Esc y presionar afuera lo cierran. `false` mientras un formulario tiene cambios sin guardar; entonces `onDismissAttempt` te avisa que alguien lo intentó."
        },
        {
          "name": "controller",
          "type": "DialogController",
          "description": "De `createDialogController()`: abre y cierra el diálogo desde cualquier parte, y conecta disparadores que están fuera de él."
        },
        {
          "name": "GlassDialogTrigger material / size / icon / iconPosition / tint / pull",
          "type": "props de GlassButton",
          "description": "El disparador es un GlassButton: vidrio transparente y `md`, por defecto."
        },
        {
          "name": "GlassDialogTrigger asChild",
          "type": "boolean",
          "default": "false",
          "description": "Pone el disparador en su único hijo (tu propio botón, un `GlassButtonGroupItem`) en lugar de un GlassButton."
        },
        {
          "name": "GlassDialogTrigger shortcut",
          "type": "string",
          "description": "Las teclas que lo abren, como `mod+k` (Comando en plataformas de Apple, Control en las demás)."
        },
        {
          "name": "GlassDialogContent dim",
          "type": "number",
          "default": "0.3",
          "description": "Cuánto se oscurece la página detrás del panel, 0–1. `0` la deja como está."
        },
        {
          "name": "GlassDialogContent tint / blur / optics",
          "type": "number / number / GlassOptics",
          "default": "0.6 / 10.25",
          "description": "El vidrio del panel, como en Card: cuánto tinte cubre la página, cuánto se esmerila (px) y el ajuste fino."
        },
        {
          "name": "GlassDialogContent inline",
          "type": "boolean",
          "default": "false",
          "description": "Mantiene el panel y su oscurecimiento dentro de la caja posicionada que rodea al diálogo, en lugar de sobre la página."
        },
        {
          "name": "GlassDialogContent initialFocus / finalFocus",
          "type": "string | Element | () => Element",
          "description": "A dónde va el foco al abrirse (por defecto: el primer elemento enfocable) y después de cerrarse (por defecto: a donde estaba)."
        },
        {
          "name": "GlassDialogContent className",
          "type": "string",
          "description": "Clases para el panel: por defecto, `w-[min(28rem,calc(100%-2rem))]` (`20rem` en una alerta), `rounded-[38px]`, `px-[22px] pt-[23px] pb-3.5` y `gap-4`."
        },
        {
          "name": "GlassDialogIcon",
          "type": "className",
          "description": "Un ícono sobre el título, alineado a su inicio: el logotipo de tu app o un símbolo de lo que trata el panel."
        },
        {
          "name": "GlassDialogTitle / GlassDialogDescription",
          "type": "className",
          "description": "Nombran el diálogo y dicen para qué sirve."
        },
        {
          "name": "GlassDialogFooter stack",
          "type": "boolean",
          "description": "Las respuestas, escritas con Cancelar primero. Una o dos comparten la fila con el mismo ancho; tres, o dos que no caben, se apilan con la acción principal arriba. `true` las apila siempre; `false` mantiene tres en una fila."
        },
        {
          "name": "GlassDialogClose variant",
          "type": "'quiet' | 'solid' | 'destructive'",
          "default": "'quiet'",
          "description": "Un botón suave en el tono del propio panel (Cancelar y cualquier otra respuesta), la acción principal en el azul de Apple (systemBlue), o letras en el rojo de Apple (systemRed) sobre el botón suave, para una respuesta que destruye lo que el visitante no se proponía destruir. Cierra el diálogo; `onClick` se ejecuta al mismo tiempo."
        },
        {
          "name": "GlassDialogClose type / value / action",
          "type": "'submit' / string / () => unknown",
          "description": "`type=\"submit\"` envía el `<form method=\"dialog\">` que lo rodea. `value` se reporta como el `returnValue`. Una `action` que devuelve una promesa mantiene abierto el diálogo, y el botón pendiente, hasta que termina."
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
        "Un `dialog` modal (un `alertdialog` con `alert`) nombrado por su título y descrito por su descripción: siempre dale un `GlassDialogTitle`.",
        "El foco entra al panel cuando se abre y Tab se queda dentro; el resto de la página queda inerte y no se desplaza.",
        "Esc, presionar afuera y cualquier parte Close lo cierran, y el foco regresa al disparador, o a donde estaba. Un diálogo de alerta no se cierra al presionar afuera.",
        "Un disparador o una parte Close que sólo tienen ícono necesitan un `aria-label`.",
        "Con movimiento reducido, el panel sólo se desvanece. Sin WebGL2 es un panel esmerilado simple."
      ]
    }
  ]
}

export default page
