import type { PageBody } from '../catalog'

// Texto de Liquid Glass UI (src/docs/content.ts del repositorio original), traducido al español.
const page: PageBody = {
  "description": "Un campo de texto de vidrio esmerilado. Escribe en él y su botón de borrar se desprende de su extremo como una gota; vacíalo y la gota se vuelve a fundir. Si un valor no pasa su validación, el campo se sacude y su mensaje aparece debajo, subiendo.",
  "blocks": [
    {
      "type": "when",
      "use": [
        "Texto corto en un formulario: un nombre, un correo electrónico, un sitio web, un código.",
        "Un valor que se escribe una sola vez y tiene que quedar bien: un nombre de usuario, un cupón, un número de referencia.",
        "Texto con palabras fijas alrededor (`https://`, `.com`, una unidad) que no forman parte del valor."
      ],
      "avoid": [
        "Buscar en varios tipos de cosas a la vez, con resultados: usa Search.",
        "Elegir de una lista conocida: usa Select.",
        "Texto largo en varias líneas: un textarea."
      ]
    },
    {
      "type": "install",
      "item": "input"
    },
    {
      "type": "note",
      "text": "El comportamiento (el campo nativo, el formulario en el que está, el Field de UI SDK con su etiqueta y sus errores, y el motivo de cada cambio) viene del Input de UI SDK, así que Input necesita `@ui-sdk/core` y `@ui-sdk/react`. El comando de instalación los agrega en la versión exacta con la que se construyó: UI SDK está en beta y su API todavía puede cambiar."
    },
    {
      "type": "h",
      "text": "Uso"
    },
    {
      "type": "code",
      "title": "app.tsx",
      "code": "import { Field, FieldLabel } from '@ui-sdk/react/field'\nimport { GlassInput, GlassInputError } from '@/components/liquid-glass/glass-input'\n\n<form onSubmit={subscribe}>\n  <Field name=\"email\">\n    <FieldLabel>Correo electrónico</FieldLabel>\n    <GlassInput type=\"email\" required autoComplete=\"email\" placeholder=\"tu@ejemplo.com\" clearLabel=\"Borrar correo\" />\n    <GlassInputError match=\"valueMissing\">Ingresa tu correo electrónico.</GlassInputError>\n    <GlassInputError match=\"typeMismatch\">Ingresa un correo electrónico válido.</GlassInputError>\n  </Field>\n  <GlassButton type=\"submit\">Suscribirse</GlassButton>\n</form>"
    },
    {
      "type": "p",
      "text": "Vacío, el campo es un solo cuerpo de vidrio. Escribe, y su botón de borrar se desprende del extremo del campo como una gota mientras el cuerpo se repliega para hacerle espacio, y su cruz aparece y se aclara desde un desenfoque en cuanto la gota está fuera. Presiónala y el texto se va, el cursor se queda en el campo y la gota se vuelve a fundir. El campo es una superficie: se queda quieto bajo el puntero, se ilumina donde lo presionas, y colocar el cursor no funde nada. Su vidrio es el del campo de Search: esmerilado, con una línea finísima oscura justo en su orilla y la sombra de Card, así que un campo y un campo de búsqueda, uno junto al otro, son un mismo material. Es transparente, así que necesita algo detrás que doblar."
    },
    {
      "type": "h",
      "text": "Validación"
    },
    {
      "type": "p",
      "text": "Envía un formulario con un valor que no pasa su validación (`required`, `type=\"email\"`, `pattern`…) y el campo se sacude de lado a lado, dos píxeles hacia cada lado en 200 ms (dentro de un Field se sacude todo el Field, con su etiqueta), mientras su mensaje aparece debajo como una píldora: llega desde un poco más abajo, un poco más pequeña y desenfocada, con un resorte que apenas se pasa de su lugar. Dos segundos después, la píldora sube, crece y se desvanece en un desenfoque; envía otra vez y llega una nueva mientras la anterior se va. El campo también se sacude cuando tu código lo marca como inválido (el `invalid` del Field). `GlassInputError` es el FieldError de UI SDK: ponlo justo después del GlassInput, dentro del Field, uno por mensaje, con el mismo `match`. No ocupa espacio propio (la píldora flota sobre lo que está debajo), y el mensaje se queda para los lectores de pantalla después de que la píldora se va; `hideAfter={0}` conserva también la píldora. La sacudida y la píldora son las del formulario de contacto de Lué Studio (lue.studio/contact), tomadas de su código y comparadas cuadro por cuadro con una grabación."
    },
    {
      "type": "h",
      "text": "Referencia de la API"
    },
    {
      "type": "props",
      "rows": [
        {
          "name": "size",
          "type": "'sm' | 'md' | 'lg'",
          "default": "'md'",
          "description": "32, 40 o 48 px de alto."
        },
        {
          "name": "start",
          "type": "ReactNode",
          "description": "Dentro del vidrio, antes del texto: un ícono, o un texto como `https://`. No forma parte del valor."
        },
        {
          "name": "end",
          "type": "ReactNode",
          "description": "Dentro del vidrio, después del texto y antes de la gota."
        },
        {
          "name": "clearable",
          "type": "boolean",
          "default": "true",
          "description": "Un botón de borrar que se desprende del extremo del campo como una gota mientras hay texto."
        },
        {
          "name": "clearLabel",
          "type": "string",
          "default": "'Clear'",
          "description": "El nombre accesible del botón de borrar. Escríbelo en el idioma de la página."
        },
        {
          "name": "shake",
          "type": "boolean",
          "default": "true",
          "description": "Se sacude de lado a lado cuando el valor no pasa su validación: al enviar el formulario y cuando el Field lo marca como inválido. Dentro de un Field se sacude todo el Field, también su etiqueta y su mensaje."
        },
        {
          "name": "value / defaultValue / onValueChange",
          "type": "UI SDK Input",
          "description": "Como en el Input de UI SDK: el valor, para un campo controlado, o el valor con el que empieza; y el cambio, con su motivo (`input-change`, `clear-press`, `reset`, `imperative`). `details.cancel()` deja el texto como estaba."
        },
        {
          "name": "controller",
          "type": "InputController",
          "description": "De `createInputController()` de `@ui-sdk/react/input`: lee, escribe y borra el campo, y le da el foco, desde cualquier parte."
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
          "description": "En el vidrio: su ancho (18rem por defecto) y, en vidrio teñido, su `bg-*`."
        },
        {
          "name": "inputClassName",
          "type": "string",
          "description": "En el input nativo que lleva dentro."
        },
        {
          "name": "GlassInputError match",
          "type": "ValidityKey | boolean",
          "description": "Cuándo se muestra el mensaje, como en el FieldError de UI SDK: un indicador de validez (`'valueMissing'`, `'typeMismatch'`…), `true` para un error propio, o se omite para cualquier problema."
        },
        {
          "name": "GlassInputError hideAfter",
          "type": "number",
          "default": "2000",
          "description": "Cuánto tiempo se queda la píldora antes de subir y salir (ms); `0` la conserva mientras el valor sea incorrecto. En cualquier caso, el mensaje se queda para los lectores de pantalla."
        },
        {
          "name": "GlassInputError onShownChange",
          "type": "(shown: boolean) => void",
          "default": "—",
          "description": "Se llama con `true` cuando entra la píldora y con `false` cuando empieza a irse, en el mismo cuadro. La píldora no ocupa espacio; con esto, lo que está debajo le hace lugar: el ejemplo baja su botón en un celular."
        },
        {
          "name": "…",
          "type": "props de <input>",
          "description": "Todas las props nativas de un input van al input: `type`, `name`, `placeholder`, `autoComplete`, `required`, `pattern`, `disabled`, `readOnly`…"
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
        "Un `<input>` nativo: la edición de texto, la selección, el autocompletado y el formulario funcionan como siempre. Ponle nombre con la etiqueta de un Field o con `aria-label`.",
        "El botón de borrar es un botón nombrado por `clearLabel`. Sólo está en el orden de tabulación mientras hay texto; presionarlo vacía el campo, reporta `clear-press` y devuelve el cursor al campo.",
        "Dentro de un Field, un valor inválido marca el input con `aria-invalid` y los errores del Field lo describen.",
        "Una validación fallida marca el input con `aria-invalid`, lo describe con el mensaje (el FieldError de UI SDK) y le pasa el foco. La píldora es una imagen de ese mensaje, oculta para los lectores de pantalla, y el mensaje se queda después de que la píldora se va.",
        "Con movimiento reducido, la cruz y la píldora sólo aparecen y desaparecen con un fundido, y el campo no se sacude; el movimiento de la gota es el del motor, que el movimiento reducido detiene.",
        "Sin WebGL2 es un campo esmerilado simple con un botón de borrar al final."
      ]
    }
  ]
}

export default page
