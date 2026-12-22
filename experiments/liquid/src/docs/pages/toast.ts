import type { PageBody } from '../catalog'

// Texto de Liquid Glass UI (src/docs/content.ts del repositorio original), traducido al español.
const page: PageBody = {
  "description": "Noticias que llegan a la página: la página se inclina hacia el lugar donde está por aparecer un aviso, el aviso surge de ahí y una onda se expande cuando la página se suelta. Los avisos se apilan detrás del más reciente; presiona la pila y se abre en una lista bajo un encabezado con botones de vidrio para mostrar menos o borrarla. Cada aviso se descarta deslizándolo.",
  "blocks": [
    {
      "type": "when",
      "use": [
        "Noticias que no le piden nada al visitante, o que le ofrecen una forma de dar marcha atrás: guardado, enviado, copiado, archivado con un «Deshacer».",
        "El resultado de algo que tardó un momento: una subida de archivos, un guardado con una conexión lenta. Un mismo aviso muestra la carga y luego se convierte en el resultado.",
        "Algo que nadie presionó: un mensaje de otra persona, un pago que llegó."
      ],
      "avoid": [
        "Una pregunta que hay que responder: usa Dialog con `alert`. Un aviso se va solo.",
        "Lo que está mal en un campo de un formulario: dilo junto al campo, donde se queda.",
        "Cada fila marcada o cada tecla escrita: la página que se inclina marca un momento, y un momento que se repite es ruido. Que esos avisos sean raros, o dale `gather={false}` al contenedor de avisos."
      ]
    },
    {
      "type": "install",
      "item": "toast"
    },
    {
      "type": "note",
      "text": "El comportamiento (la cola y sus temporizadores, la capa superior, las medidas de la pila, el deslizamiento, F6 y Esc, los anuncios para lectores de pantalla) viene de UI SDK, así que Toast necesita `@ui-sdk/core` y `@ui-sdk/react`. El comando de instalación los agrega en la versión exacta con la que se construyó: UI SDK está en beta y su API todavía puede cambiar."
    },
    {
      "type": "h",
      "text": "Uso"
    },
    {
      "type": "code",
      "title": "app.tsx",
      "code": "import { GlassToaster, toast } from '@/components/liquid-glass/glass-toast'\n\n// Una vez, cerca de la raíz de tu app.\n<GlassToaster />\n\n// Desde cualquier parte: un componente, la respuesta de una acción del servidor, código simple.\ntoast('Evento creado')\ntoast.success('Cambios guardados', { description: 'Viernes a las 10:00' })\ntoast('Mensaje archivado', { action: { label: 'Deshacer', onAction: restore } })"
    },
    {
      "type": "p",
      "text": "Coloca `GlassToaster` una sola vez y llama a `toast()` desde cualquier parte; devuelve el id del aviso. Cuando llega un aviso, la página alrededor del lugar donde va a quedar se recoge hacia ese punto durante un tercio de segundo, y se difumina en un anillo a su alrededor. A la mitad, el aviso surge de ahí: aparece mientras crece desde el 80%, se pasa un poco de su tamaño y se asienta, con el mismo resorte con el que se eleva el panel de Dialog. Luego la página se suelta y una sola cresta corre hacia afuera, dejándola plana. El aviso lleva el vidrio de toda superficie que se abre sobre la página (el panel de Dialog, un Popover, un Menu): un tinte del 60%, un esmerilado de 10 px y un borde que dobla la página que cubre, y su texto sigue el tono del vidrio."
    },
    {
      "type": "p",
      "text": "La pila queda en la esquina superior derecha de la pantalla, a menos que la coloques en otro lugar (`side`, `align`). Los avisos nuevos llegan al frente: los de atrás son igual de altos que el más reciente, cada uno un poco más pequeño, y asoman 10 px por debajo de él. Se ve igual dondequiera que esté, el más reciente arriba y los demás debajo: en la parte inferior de la pantalla, la pila se apoya en su lugar, así que los de abajo levantan al más reciente. Presiona la pila, o mueve el foco del teclado hacia ella, y se abre en una lista, como un centro de notificaciones: cada aviso debajo del anterior, bajo un encabezado con el nombre de la lista (`title`) y dos pequeños botones de vidrio. La fila del encabezado sólo esmerila la página que tiene detrás, con el mismo desenfoque de los avisos: sin tinte, sin línea, sin doblez y sin borde. El esmerilado no tiene un punto donde empiece: crece desde nada, bastante más allá de la fila, hasta el doble del desenfoque de los avisos bajo el nombre, para que el nombre se lea sobre lo que sea que cubra la lista y no haya ninguna tarjeta detrás. «Mostrar menos» vuelve a plegar la lista en la pila. El otro botón es una cruz que se abre en «Borrar» mientras el puntero está encima, igual que «Mostrar menos» se pliega en una flecha, y descarta todos los avisos. Las palabras las traduces tú (`labels`); `expanded` mantiene la pila como lista, y una lista que se queda con un solo aviso se cierra sola. Los temporizadores esperan mientras el puntero o el foco están en la pila. Un aviso se va después de cinco segundos (`duration`, en ms, en un aviso o en un contenedor de avisos creado con `createToaster`; `Infinity` lo conserva). Se puede deslizar hacia el borde donde está o hacia el extremo al que está alineado, con el vidrio siguiendo al dedo sobre una foto de la página que ya tiene, y el botón de cerrar de su esquina aparece mientras el puntero está encima. Como sea que se cierre, un aviso se va sin moverse de su lugar, como una notificación: en un séptimo de segundo lo que dice se desenfoca y el vidrio se desvanece mientras crece un poco, así que la página se ve nítida a través de él antes de que desaparezca. Uno que se desliza se va igual, de camino hacia un lado."
    },
    {
      "type": "h",
      "text": "Tipos y promesas"
    },
    {
      "type": "p",
      "text": "`toast.success`, `.info`, `.warning`, `.error` y `.loading` definen el tipo del aviso: el tipo trae su propio ícono y decide cómo se anuncia el aviso (un error interrumpe; los demás esperan una pausa). `toast.promise()` muestra un aviso de carga y convierte ese mismo aviso en el resultado cuando la promesa termina; cada mensaje es una cadena de texto, u opciones con una descripción y una acción. Un aviso de carga se queda hasta que se actualiza o se descarta."
    },
    {
      "type": "demo",
      "id": "glass-toast-types",
      "title": "Todos los tipos, y una promesa"
    },
    {
      "type": "h",
      "text": "Acciones"
    },
    {
      "type": "p",
      "text": "Una `action` es una píldora suave al final del aviso, como «Deshacer»; con un `href` es un enlace. Presionarla ejecuta `onAction` y cierra el aviso, y una promesa devuelta por `onAction` mantiene abierto el aviso y el botón en curso hasta que termine. Un `cancel` es un segundo botón, texto simple junto a la acción, que sólo descarta (`GlassToastClose` en un aviso que dibujas tú). `onDismiss` te dice por qué se está cerrando un aviso (`timeout`, `swipe`, `close-press`, `escape-key`, `action`), y `dismissible: false` quita el deslizamiento, Esc y el botón de la esquina en un aviso que hay que responder con su propio botón."
    },
    {
      "type": "code",
      "title": "archive.tsx",
      "code": "const id = toast('Mensaje archivado', {\n  action: { label: 'Deshacer', onAction: async () => { await restore() } },\n  onDismiss: ({ reason }) => console.log(reason),\n})\n\ntoast.update(id, { title: 'Mensaje restaurado', type: 'success' })\ntoast.dismiss(id) // o toast.dismiss() para todos los avisos"
    },
    {
      "type": "h",
      "text": "Un aviso propio"
    },
    {
      "type": "p",
      "text": "Los hijos del contenedor de avisos dibujan cada aviso. `GlassToast` es el panel de vidrio; pon dentro `GlassToastTitle`, `GlassToastDescription`, `GlassToastAction` y `GlassToastClose`, y lo que quieras junto a ellos. Vacía, cada parte muestra el texto del aviso en el que está. `icon` sustituye el ícono del tipo por un avatar o el logotipo de una app, y todo lo demás que necesite un aviso viaja en `data`. `side` y `align` colocan la pila: `top` o `bottom`, y `start`, `center` o `end`; la página se inclina dondequiera que esté."
    },
    {
      "type": "demo",
      "id": "glass-toast-custom",
      "title": "Mensajes, en la parte inferior de la pantalla"
    },
    {
      "type": "h",
      "text": "La página que se inclina"
    },
    {
      "type": "p",
      "text": "La inclinación es `gatherPage()`, en `glass-gather.ts`, y está portada del efecto de página de glimm (glimm.dev, MIT): la forma en que la página se recoge hacia un punto leyéndola desde más afuera, el anillo de desenfoque a su alrededor y la cresta y el valle de la onda son suyos, con sus valores, salvo el anillo, que es más ancho para un aviso: 40 px de desenfoque donde glimm tiene 16 (la inclinación de Sweep conserva 16). glimm mueve la página misma, lo que requiere HTML-in-Canvas (Chrome 157 o posterior). Esto mueve una foto de la página, pintada por el propio `dom-snapshot` del kit, así que funciona dondequiera que funcione WebGL2. La foto es sólo del área alrededor del aviso y se toma una vez (de nuevo cada 120 ms sólo mientras algo en ella se mueve solo), y sólo se muestra donde mueve la página: en todas las demás partes, y antes y después, lo que hay debajo es la página real. Un desplazamiento o un cambio de tamaño la sueltan de inmediato. No lleva una banda de color propia."
    },
    {
      "type": "code",
      "title": "quiet.tsx",
      "code": "// La página se queda quieta: los avisos sólo aparecen.\n<GlassToaster gather={false} />\n\n// La inclinación por sí sola, para algo tuyo que llega (un punto del área visible, en px de CSS).\nimport { gatherPage } from '@/components/liquid-glass/glass-gather'\n\ngatherPage({ x: 640, y: 80 })\n\n// Sólo la inclinación, para una página que espera algo que se le pidió: tú dices qué tan\n// inclinada está (de 0 a 1 es la inclinación propia de un aviso; hasta 2 es más) y cuándo termina.\n// `keep` se queda tal cual mientras la página se inclina a su alrededor. La onda también la\n// controlas tú: dónde está su cresta, como fracción del área (de 0 a 1), y con qué fuerza.\nimport { leanPage } from '@/components/liquid-glass/glass-gather'\n\nconst page = leanPage({ x: 640, y: 400 }, { keep: button })\npage?.lean(1)\npage?.ripple(0.4, 1)\npage?.end()"
    },
    {
      "type": "h",
      "text": "Referencia de la API"
    },
    {
      "type": "props",
      "rows": [
        {
          "name": "toast(message, options) / toast(options)",
          "type": "(…) => string",
          "description": "Muestra un aviso y devuelve su id. `toast.success`, `.info`, `.warning`, `.error` y `.loading` definen el tipo; `toast.promise(promise, { loading, success, error })` sigue una promesa; `toast.update(id, options)` cambia uno y `toast.dismiss(id?)` cierra uno, o todos."
        },
        {
          "name": "title / description",
          "type": "ReactNode",
          "description": "En un aviso: el mensaje principal, y más detalle debajo."
        },
        {
          "name": "duration",
          "type": "number",
          "default": "5000",
          "description": "En un aviso, o en `createToaster({ duration })`: cuánto tiempo se muestra, en ms. `Infinity` lo conserva hasta que se descarta. Los temporizadores esperan mientras el puntero o el foco están en la pila, y mientras la página está oculta."
        },
        {
          "name": "action",
          "type": "{ label, onAction?, href?, dismiss? }",
          "description": "En un aviso: un botón que hace algo, como «Deshacer». Una promesa devuelta por `onAction` mantiene abierto el aviso hasta que termine; `href` lo convierte en enlace."
        },
        {
          "name": "cancel / dismissible / onDismiss",
          "type": "{ label, onCancel? } / boolean / (details) => void",
          "description": "En un aviso: un botón que sólo lo descarta, si el visitante puede descartarlo (por defecto `true`) y una función que recibe el motivo por el que se cierra; `details.cancel()` lo conserva."
        },
        {
          "name": "id / type / priority / data",
          "type": "string / ToastType / 'polite' | 'assertive' / unknown",
          "description": "En un aviso: un id propio (si ya se muestra un aviso con ese id, se actualiza en su lugar), su tipo, cómo se anuncia y cualquier otra cosa que necesites para dibujarlo tú."
        },
        {
          "name": "GlassToaster side / align",
          "type": "'top' | 'bottom' / 'start' | 'center' | 'end'",
          "default": "'top' / 'end'",
          "description": "Dónde queda la pila: en la esquina superior derecha por defecto. En cualquiera de los dos lados, el más reciente queda arriba y los demás asoman debajo. Deslizar hacia el lado descarta un aviso y, salvo que la pila esté centrada, también deslizar hacia el extremo al que está alineada."
        },
        {
          "name": "GlassToaster gather",
          "type": "boolean",
          "default": "true",
          "description": "La página se inclina hacia un aviso cuando llega, y forma una onda al soltarse. `false` deja la página quieta."
        },
        {
          "name": "GlassToaster maxVisible / expanded",
          "type": "number / boolean",
          "default": "3 / false",
          "description": "Cuántos avisos se muestran a la vez (los demás esperan, con sus temporizadores detenidos), y si la pila siempre es una lista (entonces su encabezado no tiene «Mostrar menos»)."
        },
        {
          "name": "GlassToaster title / labels",
          "type": "ReactNode / { less?: string; clear?: string }",
          "default": "— / { less: 'Show less', clear: 'Clear' }",
          "description": "El nombre de la lista abierta, al inicio de su encabezado (si lo omites: sólo los dos botones), y las palabras de esos botones, en el idioma de la página."
        },
        {
          "name": "GlassToaster offset",
          "type": "number",
          "default": "16",
          "description": "Qué tan lejos se mantiene la pila de los bordes de la pantalla, en px."
        },
        {
          "name": "GlassToaster toaster",
          "type": "Toaster",
          "description": "De `createToaster()`: una segunda cola, para un segundo contenedor de avisos con sus propios avisos."
        },
        {
          "name": "GlassToaster shortcut / aria-label",
          "type": "string | null / string",
          "default": "'F6' / 'Notifications'",
          "description": "La tecla que mueve el foco a la pila y de regreso (`null` la desactiva), y el nombre de la región: ponlo en el idioma de la página."
        },
        {
          "name": "GlassToaster tint / blur / optics",
          "type": "number / number / GlassOptics",
          "default": "0.6 / 10.25",
          "description": "El vidrio de los avisos, como en Card: cuánto tinte cubre la página, cuánto se esmerila (px) y el ajuste fino."
        },
        {
          "name": "GlassToaster children",
          "type": "(toast, item) => ReactNode",
          "description": "Dibuja cada aviso, con `GlassToast` y sus partes. Si lo omites, un aviso muestra su ícono, su título, su descripción, su botón de cancelar y su acción."
        },
        {
          "name": "GlassToast icon",
          "type": "ReactNode",
          "description": "Lo que va antes del texto, en lugar del ícono del tipo. `null`: nada."
        },
        {
          "name": "GlassToast className",
          "type": "string",
          "description": "Clases para el panel: `rounded-[22px]` por defecto."
        },
        {
          "name": "GlassToastTitle / GlassToastDescription",
          "type": "children, className",
          "description": "El título y la descripción del aviso; el texto propio del aviso cuando no tienen hijos."
        },
        {
          "name": "GlassToastAction onAction / dismiss",
          "type": "(event, details) => unknown / boolean",
          "description": "El botón de la acción. `onAction` corre en lugar del que trae el aviso; `dismiss={false}` mantiene abierto el aviso después."
        },
        {
          "name": "GlassToastClose action",
          "type": "() => unknown",
          "description": "Un botón de texto que cierra el aviso. Su `action` corre primero; una promesa devuelta por ella mantiene abierto el aviso hasta que termine."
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
        "Cada aviso se anuncia una vez a través de una región en vivo, sin tomar el foco: de forma cortés, y un error de inmediato. Que los mensajes sean cortos, y dale `duration: Infinity` al que tenga que quedarse.",
        "Mientras tiene avisos, la pila es una región de referencia llamada `Notifications`: pon `aria-label` en el idioma de la página.",
        "F6 mueve el foco al aviso más reciente y de regreso, y la pila se abre en una lista cuando entra el foco del teclado; Tab recorre los botones del encabezado, los avisos y sus botones, y Esc descarta el aviso que tiene el foco. La pila sigue siendo accesible sobre un diálogo modal.",
        "Los temporizadores esperan mientras el puntero o el foco están en la pila, mientras la página está oculta y mientras su ventana está inactiva.",
        "Con movimiento reducido, la página se queda quieta y un aviso sólo se desvanece. Sin WebGL2 es un panel esmerilado simple, y la página también se queda quieta."
      ]
    }
  ]
}

export default page
